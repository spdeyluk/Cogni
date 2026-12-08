import SwiftUI
import Observation

// MARK: - Domain

enum Ability: String, CaseIterable, Identifiable, Hashable, Codable {
    case vci, fri, vsi, qri, wmi, psi

    var id: String { rawValue }

    var title: String {
        switch self {
        case .vci: "Verbal comprehension"
        case .fri: "Fluid reasoning"
        case .vsi: "Visual-spatial"
        case .qri: "Quantitative reasoning"
        case .wmi: "Working memory"
        case .psi: "Processing speed"
        }
    }

    var short: String { rawValue.uppercased() }

    var symbol: String {
        switch self {
        case .vci: "text.book.closed.fill"
        case .fri: "puzzlepiece.fill"
        case .vsi: "cube.fill"
        case .qri: "number"
        case .wmi: "brain.fill"
        case .psi: "bolt.fill"
        }
    }
}

// The two test batteries the site offers (measurement.js). Mini first, like the
// site's picker; the default choice is the Full test.
enum Battery: String, CaseIterable, Identifiable {
    case mini, full

    var id: String { rawValue }
    var name: String { self == .mini ? "Mini test" : "Full test" }
    var short: String { self == .mini ? "Mini" : "Full" }
    var subtests: Int { self == .mini ? 6 : 9 }
    var minutes: Int { self == .mini ? 14 : 47 }
    var blurb: String {
        self == .mini
            ? "One subtest per ability. The same report, with wider margins."
            : "Every subtest. The most precise score and the fullest report."
    }
}

struct Sitting: Identifiable, Hashable, Codable {
    let id: UUID
    var date: Date
    var battery: String
    var score: Int
    var percentile: Int
    var descriptor: String
    var indices: [Ability: Int]
    var report: SittingReport?

    init(date: Date, battery: String, score: Int, percentile: Int, descriptor: String, indices: [Ability: Int], report: SittingReport? = nil) {
        self.id = UUID()
        self.date = date
        self.battery = battery
        self.score = score
        self.percentile = percentile
        self.descriptor = descriptor
        self.indices = indices
        self.report = report
    }

    init(report: SittingReport) {
        self.init(date: report.completedAt, battery: report.batteryKind.short, score: report.score,
                  percentile: Int(report.percentile.rounded()), descriptor: report.descriptor,
                  indices: report.indices.mapValues(\.score), report: report)
    }
}

// Sittings live in a JSON file in Application Support until Supabase sync lands.
enum SittingStore {
    private static var url: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("sittings.json")
    }

    static func load() -> [Sitting] {
        guard let data = try? Data(contentsOf: url) else { return [] }
        return (try? JSONDecoder().decode([Sitting].self, from: data)) ?? []
    }

    static func save(_ sittings: [Sitting]) {
        guard let data = try? JSONEncoder().encode(sittings) else { return }
        try? data.write(to: url, options: .atomic)
    }
}

struct PlanStep: Identifiable, Hashable {
    enum Kind: Hashable { case iq, train, retest }

    let id: Int
    var week: Int
    var kind: Kind
    var title: String
    var minutes: Int
    var exercises: [String]
    var done: Bool
}

enum PlanRow: Identifiable, Hashable {
    case week(Int)
    case step(PlanStep)
    case recap(Int)

    var id: String {
        switch self {
        case .week(let w): "week-\(w)"
        case .step(let s): "step-\(s.id)"
        case .recap(let w): "recap-\(w)"
        }
    }
}

// Exercises are ordered by how well they transfer, not by what they look
// like: the drills with the best evidence for fluid reasoning come first.
enum ExerciseTier: String, CaseIterable, Identifiable {
    case strongest, solid, light

    var id: String { rawValue }

    var title: String {
        switch self {
        case .strongest: "Most effective"
        case .solid: "Good carry-over"
        case .light: "Light work"
        }
    }

    var blurb: String {
        switch self {
        case .strongest: "The best transfer to fluid reasoning. Do these first."
        case .solid: "Working memory and number work. Reliable gains in their own index."
        case .light: "Warm-ups and attention. Useful, not where the IQ points come from."
        }
    }
}

struct Exercise: Identifiable, Hashable {
    let id: String
    var name: String
    var domain: String
    var minutes: Int
    var symbol: String
    var free: Bool
    var tier: ExerciseTier
}

struct Friend: Identifiable, Hashable {
    let id: String
    var name: String
    var handle: String
}

struct FriendScore: Identifiable, Hashable {
    let friend: Friend
    var score: Int
    var id: String { friend.id }
}

// What a finished session hands to the result screen.
struct SessionResult: Hashable {
    var exerciseId: String
    var score: Int
    var level: String
    var best: Int
    var average: Int
    var accuracy: Int
    var trials: Int
    var minutes: Int
    var friends: [FriendScore]
}

// A routine is an ordered stack of exercise blocks, each with its minutes.
struct RoutineBlock: Identifiable, Hashable {
    let exerciseId: String
    var minutes: Int
    var id: String { exerciseId }
}

struct Routine: Identifiable, Hashable {
    let id: String
    var name: String
    var blurb: String
    var symbol: String
    var blocks: [RoutineBlock]
    var free: Bool

    var minutes: Int { blocks.reduce(0) { $0 + $1.minutes } }

    init(id: String, name: String, blurb: String, symbol: String, free: Bool, blocks: [(String, Int)]) {
        self.id = id
        self.name = name
        self.blurb = blurb
        self.symbol = symbol
        self.free = free
        self.blocks = blocks.map { RoutineBlock(exerciseId: $0.0, minutes: $0.1) }
    }
}

// MARK: - App state (sample data until Supabase is wired in)

@Observable
final class AppModel {
    // Everything is free for now (2026-12-09). The Pass plumbing stays for later.
    var hasPass = true
    var displayName = "Guest"
    var handle = "guest"
    var sittings: [Sitting]
    var steps: [PlanStep]
    var daysTrained = 0
    // The Pass offer. Presented app-wide from RootView; a sheet asks for it
    // after it dismisses, so the cover can take the screen.
    var paywallPresented = false
    // Set by onboarding or a plan step; the Measure tab presents the sitting.
    var pendingTest: Battery?

    static let planName = "Your plan to reverse brainrot"
    static let weekThemes: [(name: String, blurb: String)] = [
        ("Baseline", "Measure first, then easy sessions to learn each exercise."),
        ("Build", "Full sessions. The weak indices get the most time."),
        ("Push", "Longer blocks, default difficulty. This is where the number moves."),
        ("Retest", "Hold the gains for four days, then sit the test again.")
    ]

    init() {
        // Launch arguments for screenshots and previews: `-sample 1` (one sample
        // sitting), `-noSitting 1` (none, even if some are stored), `-paywall 1`.
        let defaults = UserDefaults.standard
        let stored = SittingStore.load()
        sittings = defaults.bool(forKey: "noSitting") ? [] : !stored.isEmpty ? stored : defaults.bool(forKey: "sample") ? [AppModel.sampleSitting()] : []
        steps = AppModel.samplePlan()
        paywallPresented = defaults.bool(forKey: "paywall")
        // `-test mini|full` opens straight into a sitting (screenshots).
        pendingTest = Battery(rawValue: defaults.string(forKey: "test") ?? "")
    }

    func requestPass(afterDismiss: Bool = false) {
        guard !hasPass else { return }
        if afterDismiss {
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(450))
                paywallPresented = true
            }
        } else {
            paywallPresented = true
        }
    }

    // MARK: Derived

    var latest: Sitting? { sittings.max { $0.date < $1.date } }

    var testDueThisMonth: Bool {
        guard let latest else { return true }
        return !Calendar.current.isDate(latest.date, equalTo: .now, toGranularity: .month)
    }

    var currentStepIndex: Int { steps.firstIndex { !$0.done } ?? steps.count - 1 }
    var currentStep: PlanStep { steps[currentStepIndex] }
    var finished: Bool { steps.allSatisfy(\.done) }
    var doneCount: Int { steps.filter(\.done).count }
    var progress: Double { Double(doneCount) / Double(max(steps.count, 1)) }

    func stepNeedsPass(_ step: PlanStep) -> Bool {
        step.kind != .iq && !hasPass && !step.done
    }

    var rows: [PlanRow] {
        var out: [PlanRow] = []
        for week in 1...4 {
            out.append(.week(week))
            for step in steps where step.week == week { out.append(.step(step)) }
            if week < 4 { out.append(.recap(week)) }
        }
        return out
    }

    func markCurrentDone() {
        guard !finished else { return }
        steps[currentStepIndex].done = true
        daysTrained += 1
    }

    /// The current step's primary action: a baseline or retest step starts a
    /// sitting; a training step is marked done until the games are built.
    func startCurrentStep(battery: Battery) {
        guard !finished else { return }
        switch currentStep.kind {
        case .iq, .retest: pendingTest = battery
        case .train: markCurrentDone()
        }
    }

    /// Items served by the last sitting, avoided next time while the bank allows.
    var avoidIds: Set<String> {
        Set(latest?.report?.responses.map(\.itemId) ?? [])
    }

    /// A finished sitting: stored, and it completes a baseline or retest step.
    func record(_ report: SittingReport) {
        sittings.append(Sitting(report: report))
        SittingStore.save(sittings)
        if !finished, currentStep.kind == .iq || currentStep.kind == .retest { markCurrentDone() }
    }

    func resetPlan() {
        steps = AppModel.samplePlan()
        daysTrained = 0
    }

    // MARK: Samples

    static func sampleSitting() -> Sitting {
        let lastMonth = Calendar.current.date(byAdding: .month, value: -1, to: .now) ?? .now
        return Sitting(
            date: lastMonth, battery: "Mini", score: 112, percentile: 79, descriptor: "High average",
            indices: [.vci: 118, .fri: 115, .vsi: 109, .qri: 104, .wmi: 97, .psi: 101]
        )
    }

    static func samplePlan() -> [PlanStep] {
        var steps: [PlanStep] = [
            PlanStep(id: 0, week: 1, kind: .iq, title: "Your baseline", minutes: 15, exercises: [], done: true)
        ]
        let cycle: [(String, [String])] = [
            ("Processing speed", ["Reaction Time", "Cognitive Control", "Mental Math"]),
            ("Verbal comprehension", ["Spot the Fallacy", "Word Memory", "Mental Math"]),
            ("Working memory", ["Sequence Memory", "Number Recall", "N-Back"]),
            ("Fluid reasoning", ["Relational Reasoning", "Grid Memory", "Patience"]),
            ("Quantitative reasoning", ["Mental Math", "Number Recall", "Reaction Time"]),
            ("Visual-spatial", ["Grid Memory", "Relational Reasoning", "Sequence Memory"])
        ]
        let perWeek = [4, 5, 5, 4]
        var id = 1
        var c = 0
        for (i, n) in perWeek.enumerated() {
            for _ in 0..<n {
                let (title, exercises) = cycle[c % cycle.count]
                c += 1
                steps.append(PlanStep(id: id, week: i + 1, kind: .train, title: title, minutes: i < 2 ? 11 : 14, exercises: exercises, done: false))
                id += 1
            }
        }
        steps.append(PlanStep(id: id, week: 4, kind: .retest, title: "Retake the IQ test", minutes: 15, exercises: [], done: false))
        return steps
    }

    static let exercises: [Exercise] = [
        Exercise(id: "nback", name: "N-Back", domain: "Memory", minutes: 6, symbol: "arrow.uturn.backward.circle.fill", free: false, tier: .strongest),
        Exercise(id: "rrt", name: "Relational Reasoning", domain: "Reasoning", minutes: 6, symbol: "point.3.connected.trianglepath.dotted", free: false, tier: .strongest),
        Exercise(id: "cct", name: "Cognitive Control", domain: "Speed", minutes: 6, symbol: "arrow.left.arrow.right", free: false, tier: .strongest),
        Exercise(id: "ict", name: "Inhibitory Control", domain: "Speed", minutes: 6, symbol: "hand.raised.fill", free: false, tier: .strongest),
        Exercise(id: "mentalmath", name: "Mental Math", domain: "Math", minutes: 5, symbol: "plus.forwardslash.minus", free: true, tier: .solid),
        Exercise(id: "seqrecall", name: "Sequence Memory", domain: "Memory", minutes: 5, symbol: "list.number", free: true, tier: .solid),
        Exercise(id: "gridmemory", name: "Grid Memory", domain: "Memory", minutes: 5, symbol: "square.grid.3x3.fill", free: true, tier: .solid),
        Exercise(id: "numrecall", name: "Number Recall", domain: "Memory", minutes: 4, symbol: "textformat.123", free: false, tier: .solid),
        Exercise(id: "verbal", name: "Word Memory", domain: "Verbal", minutes: 5, symbol: "character.book.closed.fill", free: false, tier: .solid),
        Exercise(id: "fallacy", name: "Spot the Fallacy", domain: "Verbal", minutes: 6, symbol: "bubble.left.and.exclamationmark.bubble.right.fill", free: false, tier: .light),
        Exercise(id: "reaction", name: "Reaction Time", domain: "Speed", minutes: 3, symbol: "bolt.fill", free: true, tier: .light),
        Exercise(id: "patience", name: "Patience", domain: "Attention", minutes: 4, symbol: "hourglass", free: false, tier: .light)
    ]

    static let friends: [Friend] = [
        Friend(id: "nora", name: "Nora", handle: "nora.k"),
        Friend(id: "tomasz", name: "Tomasz", handle: "tomasz"),
        Friend(id: "mina", name: "Mina", handle: "mina"),
        Friend(id: "elliot", name: "Elliot", handle: "elliot")
    ]

    // A deterministic stand-in for a real session, until the exercises run.
    static func sampleResult(for exercise: Exercise) -> SessionResult {
        var h: UInt32 = 2_166_136_261
        for b in exercise.id.utf8 { h = (h ^ UInt32(b)) &* 16_777_619 }
        func next() -> Int { h = h &* 1_103_515_245 &+ 12345; return Int((h >> 16) & 0x7fff) }
        let score = 62 + next() % 33
        let best = max(score, score - 3 + next() % 9)
        let level: String = switch exercise.id {
        case "nback": "2-back"
        case "rrt": "3 premises"
        case "cct", "ict": "Level \(3 + next() % 3)"
        default: "Round \(4 + next() % 5)"
        }
        return SessionResult(
            exerciseId: exercise.id, score: score, level: level, best: best,
            average: score - 3 - next() % 9, accuracy: 70 + next() % 28, trials: 24 + next() % 30,
            minutes: exercise.minutes,
            friends: []   // the ladder returns with accounts; no invented friends until then
        )
    }

    static func exercise(_ id: String) -> Exercise? { exercises.first { $0.id == id } }

    // The site ships the Daily detox; the rest are stacks built the same way,
    // each aimed at one thing. Minutes come from the catalog's block sizes.
    static let routines: [Routine] = [
        Routine(id: "daily-detox", name: "Daily detox", blurb: "Every exercise once, easiest settings. A short reset for the day.",
                symbol: "sun.max.fill", free: true,
                blocks: [("nback", 3), ("rrt", 3), ("cct", 2), ("ict", 2), ("gridmemory", 1), ("seqrecall", 1), ("numrecall", 1), ("verbal", 1), ("reaction", 1)]),
        Routine(id: "morning-primer", name: "Morning primer", blurb: "Processing speed first thing. Fast and light, before the phone.",
                symbol: "sunrise.fill", free: false,
                blocks: [("reaction", 2), ("cct", 3), ("mentalmath", 3)]),
        Routine(id: "working-memory", name: "Working memory block", blurb: "The four memory drills back to back. The index that moves fastest.",
                symbol: "brain.fill", free: false,
                blocks: [("nback", 4), ("seqrecall", 4), ("numrecall", 3), ("gridmemory", 3)]),
        Routine(id: "deep-focus", name: "Deep focus", blurb: "Attention and inhibition. The antidote to the scroll.",
                symbol: "scope", free: false,
                blocks: [("patience", 8), ("ict", 6), ("cct", 6)]),
        Routine(id: "reasoning-gym", name: "Reasoning gym", blurb: "Fluid and quantitative reasoning, with a verbal twist.",
                symbol: "puzzlepiece.fill", free: false,
                blocks: [("rrt", 6), ("fallacy", 6), ("mentalmath", 4)]),
        Routine(id: "wind-down", name: "Wind-down", blurb: "Slow and quiet. Ten minutes before bed instead of the feed.",
                symbol: "moon.stars.fill", free: false,
                blocks: [("patience", 6), ("verbal", 4)])
    ]
}
