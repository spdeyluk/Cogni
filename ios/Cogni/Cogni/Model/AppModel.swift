import SwiftUI
import Observation

// MARK: - Domain

enum Ability: String, CaseIterable, Identifiable, Hashable {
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

struct Sitting: Identifiable, Hashable {
    let id: UUID
    var date: Date
    var battery: String
    var score: Int
    var percentile: Int
    var descriptor: String
    var indices: [Ability: Int]

    init(date: Date, battery: String, score: Int, percentile: Int, descriptor: String, indices: [Ability: Int]) {
        self.id = UUID()
        self.date = date
        self.battery = battery
        self.score = score
        self.percentile = percentile
        self.descriptor = descriptor
        self.indices = indices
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

struct Exercise: Identifiable, Hashable {
    let id: String
    var name: String
    var domain: String
    var minutes: Int
    var symbol: String
    var free: Bool
}

// MARK: - App state (sample data until Supabase is wired in)

@Observable
final class AppModel {
    var hasPass = false
    var displayName = "Guest"
    var handle = "guest"
    var sittings: [Sitting]
    var steps: [PlanStep]
    var daysTrained = 0

    static let planName = "Your plan to reverse brainrot"
    static let weekThemes: [(name: String, blurb: String)] = [
        ("Baseline", "Measure first, then easy sessions to learn each exercise."),
        ("Build", "Full sessions. The weak indices get the most time."),
        ("Push", "Longer blocks, default difficulty. This is where the number moves."),
        ("Retest", "Hold the gains for four days, then sit the test again.")
    ]

    init() {
        // Launch arguments for screenshots and previews: `-hasPass 1`, `-noSitting 1`.
        let defaults = UserDefaults.standard
        hasPass = defaults.bool(forKey: "hasPass")
        sittings = defaults.bool(forKey: "noSitting") ? [] : [AppModel.sampleSitting()]
        steps = AppModel.samplePlan()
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
        Exercise(id: "seqrecall", name: "Sequence Memory", domain: "Memory", minutes: 5, symbol: "list.number", free: true),
        Exercise(id: "gridmemory", name: "Grid Memory", domain: "Memory", minutes: 5, symbol: "square.grid.3x3.fill", free: true),
        Exercise(id: "numrecall", name: "Number Recall", domain: "Memory", minutes: 4, symbol: "textformat.123", free: false),
        Exercise(id: "nback", name: "N-Back", domain: "Memory", minutes: 6, symbol: "arrow.uturn.backward.circle.fill", free: false),
        Exercise(id: "verbal", name: "Word Memory", domain: "Verbal", minutes: 5, symbol: "character.book.closed.fill", free: false),
        Exercise(id: "fallacy", name: "Spot the Fallacy", domain: "Verbal", minutes: 6, symbol: "bubble.left.and.exclamationmark.bubble.right.fill", free: false),
        Exercise(id: "reaction", name: "Reaction Time", domain: "Speed", minutes: 3, symbol: "bolt.fill", free: true),
        Exercise(id: "cct", name: "Cognitive Control", domain: "Speed", minutes: 6, symbol: "arrow.left.arrow.right", free: false),
        Exercise(id: "ict", name: "Inhibitory Control", domain: "Speed", minutes: 6, symbol: "hand.raised.fill", free: false),
        Exercise(id: "mentalmath", name: "Mental Math", domain: "Math", minutes: 5, symbol: "plus.forwardslash.minus", free: true),
        Exercise(id: "rrt", name: "Relational Reasoning", domain: "Reasoning", minutes: 6, symbol: "point.3.connected.trianglepath.dotted", free: false),
        Exercise(id: "patience", name: "Patience", domain: "Attention", minutes: 4, symbol: "hourglass", free: false)
    ]
}
