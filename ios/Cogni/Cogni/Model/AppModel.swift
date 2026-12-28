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
    /// The lifestyle answers this measurement was taken with.
    var lifestyle: [String: [String]]?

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

    /// The site's four-bar meter on each card: 4 / 2 / 1 bars lit.
    var bars: Int {
        switch self {
        case .strongest: 4
        case .solid: 2
        case .light: 1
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

/// How hard an exercise feels, for its tile and sheet (owner, 2026-12-29, of
/// the four white bars: "i dont like this but still want something to
/// describe the difficulty ... maybe even coloured").
enum ExerciseDifficulty: String {
    case easy = "Easy", medium = "Medium", hard = "Hard"

    static func of(_ exerciseId: String) -> ExerciseDifficulty {
        switch exerciseId {
        case "nback", "rrt", "cct": .hard
        case "gridmemory", "verbal", "patience": .easy
        default: .medium
        }
    }
}

// One exercise card, as the site's Explore exercises grid shows it: the domain
// tags (which the category chips filter on) and the name. Tier and minutes
// stay in the model: the brief shows the tier.
struct Exercise: Identifiable, Hashable {
    let id: String
    var name: String
    var tags: [String]
    var blurb: String
    var minutes: Int
    var symbol: String
    var free: Bool
    var tier: ExerciseTier

    var domain: String { tags.first ?? "" }
}

// Three groups and All (owner, 2026-12-29: "instead of a billion categories
// ... 3-4 main categories"). Every exercise is in exactly one. The finer tags
// stay on the exercise for its sheet and My brain.
enum ExerciseCategory: String, CaseIterable, Identifiable {
    case all = "All", memory = "Memory", focus = "Focus", logic = "Logic"
    var id: String { rawValue }

    static func of(_ exerciseId: String) -> ExerciseCategory {
        switch exerciseId {
        case "cct", "ict", "patience": .focus
        case "rrt", "mentalmath", "fallacy": .logic
        default: .memory
        }
    }

    func includes(_ exercise: Exercise) -> Bool { self == .all || Self.of(exercise.id) == self }
}

// A routine is an ordered stack of exercise blocks, each with its minutes.
struct RoutineBlock: Identifiable, Hashable, Codable {
    let exerciseId: String
    var minutes: Int
    /// Set: the block runs for exactly this many trials, and `minutes` is
    /// only an estimate.
    var trials: Int?
    var id: String { exerciseId }

    var length: String { trials.map { "\($0) trials" } ?? "\(minutes) min" }
}

struct Routine: Identifiable, Hashable, Codable {
    let id: String
    var name: String
    var blurb: String
    var symbol: String
    var blocks: [RoutineBlock]
    var free: Bool

    var minutes: Int { blocks.reduce(0) { $0 + $1.minutes } }

    init(id: String, name: String, blurb: String, symbol: String, free: Bool, blocks: [(String, Int, Int?)]) {
        self.id = id
        self.name = name
        self.blurb = blurb
        self.symbol = symbol
        self.free = free
        self.blocks = blocks.map { RoutineBlock(exerciseId: $0.0, minutes: $0.1, trials: $0.2) }
    }
}

enum RoutineStore {
    private static let key = "myRoutines.v1"

    static func load() -> [Routine] {
        guard let data = UserDefaults.standard.data(forKey: key) else { return [] }
        return (try? JSONDecoder().decode([Routine].self, from: data)) ?? []
    }

    static func save(_ routines: [Routine]) {
        UserDefaults.standard.set(try? JSONEncoder().encode(routines), forKey: key)
    }
}

// MARK: - App state (sample data until Supabase is wired in)

@Observable
final class AppModel {
    // Everything is free for now (2026-12-09). The Pass plumbing stays for later.
    var hasPass = true
    var displayName: String { didSet { UserDefaults.standard.set(displayName, forKey: "profileName") } }
    var handle: String { didSet { UserDefaults.standard.set(handle, forKey: "profileHandle") } }
    var sittings: [Sitting]
    /// Every exercise run, newest last (Application Support until accounts sync it).
    var exerciseSessions: [ExerciseRecord]
    /// The person's own playlists, saved on this iPhone.
    var myRoutines: [Routine] { didSet { RoutineStore.save(myRoutines) } }
    /// The exercise or playlist on screen; RootView presents the player for it.
    var activePlay: ExercisePlay?
    // The Pass offer. Presented app-wide from RootView; a sheet asks for it
    // after it dismisses, so the cover can take the screen.
    var paywallPresented = false
    /// Set by onboarding or "Take the test" elsewhere: My brain opens Measure.
    var openMeasure = false
    /// Set from Studies inside Settings: the root switches to Exercises.
    var openExercises = false
    /// The measurement in progress, saved between launches.
    var attempt: MeasurementAttempt? { didSet { AttemptStore.save(attempt) } }
    /// About you (once) and the latest lifestyle answers.
    var answers: ProfileAnswers { didSet { answers.save() } }

    init() {
        // Launch arguments for screenshots and previews: `-sample 1` (one sample
        // sitting), `-noSitting 1` (none, even if some are stored), `-paywall 1`,
        // `-attempt 1` (a measurement under way with two subtests done).
        let defaults = UserDefaults.standard
        let stored = SittingStore.load()
        sittings = defaults.bool(forKey: "noSitting") ? [] : !stored.isEmpty ? stored : defaults.bool(forKey: "sample") ? [AppModel.sampleSitting()] : []
        paywallPresented = defaults.bool(forKey: "paywall")
        displayName = defaults.string(forKey: "profileName") ?? "Guest"
        handle = defaults.string(forKey: "profileHandle") ?? "guest"
        // `-ageBand 25-34`: answer the age question (screenshots; not saved, since
        // observers don't run in init).
        var loadedAnswers = ProfileAnswers.load()
        if let band = defaults.string(forKey: "ageBand") { loadedAnswers.about["age"] = band }
        answers = loadedAnswers
        // `-attempt 1`: a sample attempt; `-attempt 0`: none (screenshots).
        attempt = defaults.object(forKey: "attempt") == nil ? AttemptStore.load()
            : defaults.bool(forKey: "attempt") ? AppModel.sampleAttempt() : nil
        openMeasure = defaults.string(forKey: "test") != nil
        // `-noSessions 1`: an empty training record (screenshots).
        myRoutines = RoutineStore.load()
        // `-sampleSessions 1`: three weeks of sample runs (screenshots only, never saved).
        exerciseSessions = defaults.bool(forKey: "noSessions") ? []
            : defaults.bool(forKey: "sampleSessions") ? AppModel.sampleSessions() : ExerciseStore.load()
        // `-goalDone 1`: add a full day of trials today and owe Home the ring
        // celebration (screenshots; not saved).
        if defaults.bool(forKey: "goalDone"), var run = AppModel.sampleSessions().first {
            run.id = UUID()
            run.date = .now
            run.exerciseId = "nback"
            run.completedTrials = 270
            exerciseSessions.append(run)
            celebrateGoal = true
        }
        // `-play <id>`: open that exercise's player at launch (screenshots).
        // `-play daily-detox -block 3`: the detox from its third exercise.
        if let id = defaults.string(forKey: "play") {
            if ExerciseRegistry.game(id) != nil {
                activePlay = .single(id)
            } else if let routine = AppModel.routines.first(where: { $0.id == id }) {
                var play = ExercisePlay.playlist(routine)
                let skip = min(play.queue.count - 1, max(0, defaults.integer(forKey: "block") - 1))
                play.queue.removeFirst(skip)
                play.minutes.removeFirst(skip)
                play.trials.removeFirst(skip)
                activePlay = play
            }
        }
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

    var aboutDone: Bool { answers.aboutAt != nil }

    var brainAge: BrainAge.Estimate? { BrainAge.estimate(latest: latest, band: answers.about["age"]) }

    /// Items served by the last sitting, avoided next time while the bank allows.
    var avoidIds: Set<String> {
        Set(latest?.report?.responses.map(\.itemId) ?? [])
    }

    // MARK: Exercises

    @discardableResult
    func recordExercise(_ exerciseId: String, outcome: ExerciseOutcome, durationMs: Int, persist: Bool = true) -> ExerciseRecord {
        let record = ExerciseRecord(exerciseId: exerciseId, outcome: outcome, durationMs: durationMs)
        guard persist else { return record }
        let before = trainedTokensToday
        exerciseSessions.append(record)
        ExerciseStore.save(exerciseSessions)
        if before < Self.dailyGoalTokens, trainedTokensToday >= Self.dailyGoalTokens {
            goalClosedRecordId = record.id
            celebrateGoal = true
        }
        return record
    }

    func records(for exerciseId: String) -> [ExerciseRecord] {
        exerciseSessions.filter { $0.exerciseId == exerciseId }
    }

    /// The best finished run (lowest time where lower is better).
    func bestRecord(for exerciseId: String) -> ExerciseRecord? {
        let scored = records(for: exerciseId).filter { !$0.endedEarly && $0.score != nil }
        return scored.max { a, b in
            a.higherIsBetter ? a.score! < b.score! : a.score! > b.score!
        }
    }

    func sessionsThisWeek(for exerciseId: String? = nil) -> Int {
        let start = Calendar.current.dateInterval(of: .weekOfYear, for: .now)?.start ?? .now
        return exerciseSessions.filter { $0.date >= start && (exerciseId == nil || $0.exerciseId == exerciseId) }.count
    }

    // The daily goal, counted in tokens earned by trials: one Daily detox, or
    // anything else that comes to the same. Reaching it pays bonus tokens
    // (owner, 2026-12-19: "Full ring pays a bonus"), once per day, derived
    // from the training record so it never needs its own storage.
    static let dailyGoalTokens = 800
    static let dailyGoalBonusTokens = 400

    /// Tokens earned by today's trials, without the bonus.
    var trainedTokensToday: Int {
        exerciseSessions.filter { Calendar.current.isDateInToday($0.date) }.reduce(0) { $0 + $1.earnedTokens }
    }

    /// Today's training as a share of the goal, 0...1.
    var trainedShareToday: Double { min(1, Double(trainedTokensToday) / Double(Self.dailyGoalTokens)) }

    var trainedMinutesTotal: Double { exerciseSessions.reduce(0) { $0 + $1.minutes } }

    /// Days whose training reached the goal, each paying the bonus once.
    var goalBonusTokens: Int {
        var perDay: [Date: Int] = [:]
        for r in exerciseSessions { perDay[Calendar.current.startOfDay(for: r.date), default: 0] += r.earnedTokens }
        return perDay.values.filter { $0 >= Self.dailyGoalTokens }.count * Self.dailyGoalBonusTokens
    }

    /// Every token ever earned: finished exercises plus daily goals reached.
    var tokensEarned: Int { exerciseSessions.reduce(0) { $0 + $1.earnedTokens } + goalBonusTokens }

    /// The run that reached today's goal (its result screen shows the bonus),
    /// and whether the Shop's arc still owes the celebration.
    var goalClosedRecordId: UUID?
    var celebrateGoal = false

    /// Tokens earned by training, less what has been spent (the Shop).
    let screenTime = ScreenTimeModel()
    var tokensBalance: Int { screenTime.balance(earned: tokensEarned) }

    /// Calendar days with at least one run.
    var activeDays: Set<Date> {
        Set(exerciseSessions.map { Calendar.current.startOfDay(for: $0.date) })
    }

    /// Consecutive days trained up to today (or up to yesterday, so a streak
    /// isn't lost before today's session).
    var dayStreak: Int {
        let days = activeDays
        let cal = Calendar.current
        var day = cal.startOfDay(for: .now)
        if !days.contains(day) { day = cal.date(byAdding: .day, value: -1, to: day) ?? day }
        var streak = 0
        while days.contains(day) {
            streak += 1
            day = cal.date(byAdding: .day, value: -1, to: day) ?? day
        }
        return streak
    }

    // MARK: The measurement

    func startAttempt() {
        if attempt == nil { attempt = MeasurementAttempt() }
    }

    /// One subtest finished (or stopped early). Closed before it began: nothing.
    func recordSubtest(from session: TestSession) {
        guard var current = attempt, let result = session.results.last else { return }
        current.results.removeAll { $0.subtestId == result.subtestId }
        current.results.append(result)
        current.responses += session.allResponses
        current.activeMs += Int(Date.now.timeIntervalSince(session.startedAt) * 1000)
        attempt = current
    }

    func saveLifestyle(_ lifestyle: [String: [String]]) {
        answers.lifestyle = lifestyle
        answers.lifestyleAt = .now
        attempt?.lifestyleAt = .now
    }

    func saveAbout(_ about: [String: String]) {
        answers.about = about
        answers.aboutAt = .now
    }

    var attemptComplete: Bool {
        guard let attempt else { return false }
        return Measurement.subtests.allSatisfy { attempt.result(for: $0.id) != nil }
    }

    /// "Get results": score every subtest of the attempt as one sitting.
    @discardableResult
    func finishAttempt() -> SittingReport? {
        guard let current = attempt else { return nil }
        let report = TestSession.report(battery: Measurement.battery, results: current.results,
                                        responses: current.responses, durationMs: current.activeMs)
        var sitting = Sitting(report: report)
        sitting.lifestyle = current.lifestyleAt != nil ? answers.lifestyle : nil
        sittings.append(sitting)
        SittingStore.save(sittings)
        attempt = nil
        return report
    }

    func discardAttempt() { attempt = nil }

    // MARK: Samples

    static func sampleSitting() -> Sitting {
        let lastMonth = Calendar.current.date(byAdding: .month, value: -1, to: .now) ?? .now
        return Sitting(
            date: lastMonth, battery: "Mini", score: 112, percentile: 79, descriptor: "High average",
            indices: [.vci: 118, .fri: 115, .vsi: 109, .qri: 104, .wmi: 97, .psi: 101]
        )
    }

    static func sampleSessions() -> [ExerciseRecord] {
        let plan: [(Int, String, Double, String, String, Double?)] = [
            (20, "nback", 2, "2-back", "level", 0.71), (19, "mentalmath", 7, "7 / 10", "correct", 0.7),
            (17, "nback", 2, "2-back", "level", 0.78), (16, "gridmemory", 6, "6", "tiles", 0.83),
            (14, "rrt", 3, "3", "premises", 0.68), (13, "nback", 3, "3-back", "level", 0.66),
            (11, "gridmemory", 7, "7", "tiles", 0.85), (10, "cct", 4, "Level 4", "level", 0.74),
            (8, "nback", 3, "3-back", "level", 0.73), (7, "verbal", 34, "34", "words", 0.88),
            (5, "rrt", 4, "4", "premises", 0.72), (4, "nback", 3, "3-back", "level", 0.8),
            (3, "mentalmath", 8, "8 / 10", "correct", 0.8), (2, "ict", 5, "Level 5", "level", 0.86),
            (1, "nback", 4, "4-back", "level", 0.69), (0, "gridmemory", 8, "8", "tiles", 0.9),
        ]
        return plan.map { daysAgo, id, score, value, label, accuracy in
            var outcome = ExerciseOutcome(metricValue: value, metricLabel: label, score: score,
                                          higherIsBetter: true, accuracy: accuracy, completedTrials: 20)
            outcome.correct = Int(Double(20) * (accuracy ?? 0.8))
            outcome.incorrect = 20 - outcome.correct
            let date = Calendar.current.date(byAdding: .day, value: -daysAgo, to: .now) ?? .now
            let ms = (id == "nback" || id == "rrt" || id == "cct" || id == "ict") ? 300_000 : 120_000
            return ExerciseRecord(exerciseId: id, outcome: outcome, durationMs: ms, date: date)
        }
    }

    static func sampleAttempt() -> MeasurementAttempt {
        var attempt = MeasurementAttempt()
        for (i, spec) in Measurement.subtests.prefix(2).enumerated() {
            attempt.results.append(SubtestResult(subtestId: spec.id, index: spec.index, theta: 0.4, se: 0.45,
                                                 score: Scoring.indexScore(theta: 0.4), answered: spec.questions ?? 4,
                                                 count: spec.questions, partial: i == 1, abandoned: false, detail: nil))
        }
        return attempt
    }

    // The site's catalog (public/index.html, Explore exercises), same order.
    static let exercises: [Exercise] = [
        Exercise(id: "nback", name: "N-Back", tags: ["Memory", "Focus"],
                 blurb: "Train position, color, shape, and audio matching with adaptive N-back sessions.",
                 minutes: 6, symbol: "arrow.uturn.backward.circle.fill", free: false, tier: .strongest),
        Exercise(id: "rrt", name: "Relational Reasoning (RRT)", tags: ["Reasoning", "Spatial"],
                 blurb: "Spatial premise training for abstract logic and mental model building.",
                 minutes: 6, symbol: "point.3.connected.trianglepath.dotted", free: false, tier: .strongest),
        Exercise(id: "cct", name: "Cognitive Control Training (CCT)", tags: ["Focus", "Math"],
                 blurb: "Adaptive serial addition for focus, inhibition, and mental endurance.",
                 minutes: 6, symbol: "arrow.left.arrow.right", free: false, tier: .strongest),
        Exercise(id: "ict", name: "Inhibitory Control (ICT)", tags: ["Focus", "Speed"],
                 blurb: "Respond quickly to go cues, then withhold your response when a stop signal appears.",
                 minutes: 6, symbol: "hand.raised.fill", free: false, tier: .strongest),
        Exercise(id: "mentalmath", name: "Mental Math", tags: ["Math"],
                 blurb: "Twenty quick questions — arithmetic, estimation, and odd-one-out. No calculator; it ramps up as you go.",
                 minutes: 5, symbol: "plus.forwardslash.minus", free: true, tier: .solid),
        Exercise(id: "seqrecall", name: "Sequence Memory", tags: ["Memory", "Spatial"],
                 blurb: "Numbers appear across the board, then vanish — tap the squares in order from memory.",
                 minutes: 5, symbol: "list.number", free: true, tier: .solid),
        Exercise(id: "gridmemory", name: "Grid Memory", tags: ["Memory", "Spatial"],
                 blurb: "A pattern of tiles flashes on the grid — reproduce it from memory. It grows each level.",
                 minutes: 5, symbol: "square.grid.3x3.fill", free: true, tier: .solid),
        Exercise(id: "numrecall", name: "Number Recall", tags: ["Memory"],
                 blurb: "A number flashes, then you type it back. One more digit is added every round.",
                 minutes: 4, symbol: "textformat.123", free: false, tier: .solid),
        Exercise(id: "verbal", name: "Word Memory", tags: ["Memory", "Verbal"],
                 blurb: "Words appear one by one — mark each as new or already seen. The list keeps growing.",
                 minutes: 5, symbol: "character.book.closed.fill", free: false, tier: .solid),
        Exercise(id: "fallacy", name: "Spot the Fallacy", tags: ["Verbal", "Reasoning"],
                 blurb: "Read a short everyday argument and name what's wrong with it — or spot when it's actually valid. Adapts as you sharpen.",
                 minutes: 6, symbol: "bubble.left.and.exclamationmark.bubble.right.fill", free: false, tier: .light),
        Exercise(id: "patience", name: "Patience", tags: ["Focus", "Attention"],
                 blurb: "Hold one word in mind while others drift slowly past. Press only when yours returns. A long, calm session that rewards the quiet hold.",
                 minutes: 4, symbol: "hourglass", free: false, tier: .light)
    ]



    static func exercise(_ id: String) -> Exercise? { exercises.first { $0.id == id } }

    // Playlist presets: the site ships one, the Daily detox. The person's own
    // playlists come with the builder.
    static let routines: [Routine] = [
        Routine(id: "daily-detox", name: "Daily detox", blurb: "Eight short exercises. Finish it and today's training is done.",
                symbol: "sun.max.fill", free: true,
                // Trials times TrialPay's rates: 180 + 150 + 100 + 100 + 70 +
                // 70 + 80 + 50 = 800, exactly `dailyGoalTokens` (owner,
                // 2026-12-29: "the daily detox exercise will amount to 100%").
                blocks: [("nback", 3, 60), ("rrt", 3, 10), ("cct", 2, 50), ("ict", 2, 50),
                         ("gridmemory", 1, 10), ("seqrecall", 1, 10), ("numrecall", 1, 8), ("verbal", 1, 25)])
    ]
}
