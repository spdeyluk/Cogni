import SwiftUI
import Observation

// The contract every exercise plays by, mirroring the site's mini-game host
// (runMiniGame / finishMiniExercise in src/app/main.js): the player shows the
// how-to-play, the game's own setup, a 3-2-1, then the game view. The game
// calls `context.finish(_:)` exactly once; the player saves the session and
// shows the result. Quitting mid-run asks `context.snapshot` for a partial
// result, so work done before the X still counts ("Ended early").

/// What one finished (or quit) run hands back.
struct ExerciseOutcome: Hashable {
    /// Big line on the result screen: "Level 7", "Session complete".
    var headline: String = "Session complete"
    /// The number the run is judged by, as shown: "7", "312 ms", "2-back".
    var metricValue: String
    /// What that number is: "tiles", "words", "level reached".
    var metricLabel: String
    /// The same number as a comparable value for "best" and progress charts.
    /// nil when a run has nothing to compare (a quit before the first trial).
    var score: Double?
    /// false for times, where lower is better.
    var higherIsBetter = true
    /// Shown as "Level" on the result: "2-back", "Tier 3". Optional.
    var level: String?
    var correct = 0
    var incorrect = 0
    /// 0...1. nil = the game has no notion of accuracy.
    var accuracy: Double?
    var avgSpeedMs: Double?
    var completedTrials = 0
    /// One quiet line under the metric.
    var sub: String?
    var endedEarly = false
}

/// The intro card: the site's miniIntros / exerciseIntros entries.
struct ExerciseIntro {
    var tag: String
    var title: String
    var steps: [String]
}

/// Every game view conforms. Files live in Exercises/Games/, one per game.
protocol ExerciseGame: View {
    init(context: ExerciseContext)
    static var intro: ExerciseIntro { get }
    /// Settings shown before each run (the site's settings sheet, difficulty
    /// or length picker). Call `begin()` to start the 3-2-1. nil = no setup.
    /// Persist choices in the game's own @AppStorage keys ("ex.<id>.<name>").
    static func setup(begin: @escaping () -> Void) -> AnyView?
}

extension ExerciseGame {
    static func setup(begin: @escaping () -> Void) -> AnyView? { nil }
}

/// Handed to the running game. Owned by the player; one per run.
@Observable
final class ExerciseContext {
    let exerciseId: String
    /// Session length when run from a playlist block; nil = the game's own
    /// setting. Timed games honour it; one-round games ignore it.
    let minutes: Int?
    /// Exact number of trials when run from a block that counts them (the
    /// Daily detox); wins over minutes, the game's own length and its lives.
    let trials: Int?
    /// `-autoplay 1`: the game plays itself (with a few mistakes) so the
    /// result screen can be screenshotted without tapping. Debug aid only.
    let autoplay: Bool
    /// Short text in the player's top bar: "Level 3 · 2 lives".
    var status = ""
    /// Fraction 0...1 for the thin progress line under the top bar; nil hides it.
    var progress: Double?
    /// Returns the result so far, for a quit mid-run. Set it once at start.
    @ObservationIgnored var snapshot: (() -> ExerciseOutcome?)?
    @ObservationIgnored fileprivate var onFinish: ((ExerciseOutcome) -> Void)?
    @ObservationIgnored private(set) var finished = false
    let startedAt = Date.now

    init(exerciseId: String, minutes: Int?, trials: Int? = nil, autoplay: Bool, onFinish: @escaping (ExerciseOutcome) -> Void) {
        self.exerciseId = exerciseId
        self.minutes = minutes
        self.trials = trials
        self.autoplay = autoplay
        self.onFinish = onFinish
    }

    /// Ends the run. Later calls are ignored.
    func finish(_ outcome: ExerciseOutcome) {
        guard !finished else { return }
        finished = true
        onFinish?(outcome)
    }

    /// The partial result for a quit, if the game has done any trials.
    func partial() -> ExerciseOutcome? {
        guard !finished, var outcome = snapshot?(), outcome.completedTrials > 0 else { return nil }
        outcome.headline = "Ended early"
        outcome.endedEarly = true
        return outcome
    }
}

// MARK: - Pay per trial

/// What one finished trial pays (owner, 2026-12-29: "it will be counted per
/// trial, and different exercise trials amount to different amounts"). Set by
/// how long and how hard a trial is, so every exercise comes to roughly 40 to
/// 60 tokens a minute. Change a rate and the Daily detox no longer adds up to
/// `AppModel.dailyGoalTokens`; fix its trial counts with it.
enum TrialPay {
    static let rates: [String: Int] = [
        "nback": 3,         // a cue, about 3 s
        "rrt": 15,          // a set of premises, about 15 s
        "cct": 2,           // a sum, about 2 s
        "ict": 2,           // a go or stop, about 2 s
        "gridmemory": 7,    // a pattern, about 6 s
        "seqrecall": 7,     // a sequence, about 7 s
        "numrecall": 10,    // a number, about 9 s
        "verbal": 2,        // a word, about 2.5 s
        "mentalmath": 5,    // a question, about 6 s
        "fallacy": 12,      // an argument, about 15 s
        "patience": 2,      // a drifting word, about 3.5 s
    ]
    static func rate(_ exerciseId: String) -> Int { rates[exerciseId] ?? 2 }
}

// MARK: - Saved sessions

/// One saved run. Lives in Application Support until accounts sync it.
struct ExerciseRecord: Codable, Identifiable, Hashable {
    var id = UUID()
    var exerciseId: String
    var date: Date
    var durationMs: Int
    var endedEarly: Bool
    var correct: Int
    var incorrect: Int
    var completedTrials: Int
    var accuracy: Double?
    var avgSpeedMs: Double?
    var score: Double?
    var higherIsBetter: Bool
    var metricValue: String
    var metricLabel: String
    var headline: String
    var level: String?
    var sub: String?

    init(exerciseId: String, outcome: ExerciseOutcome, durationMs: Int, date: Date = .now) {
        self.exerciseId = exerciseId
        self.date = date
        self.durationMs = durationMs
        endedEarly = outcome.endedEarly
        correct = outcome.correct
        incorrect = outcome.incorrect
        completedTrials = outcome.completedTrials
        accuracy = outcome.accuracy
        avgSpeedMs = outcome.avgSpeedMs
        score = outcome.score
        higherIsBetter = outcome.higherIsBetter
        metricValue = outcome.metricValue
        metricLabel = outcome.metricLabel
        headline = outcome.headline
        level = outcome.level
        sub = outcome.sub
    }

    var minutes: Double { Double(durationMs) / 60_000 }

    /// Tokens this run paid: its exercise's rate for every finished trial,
    /// also when it was ended early. Derived, so a rate change revalues old runs.
    var earnedTokens: Int { completedTrials * TrialPay.rate(exerciseId) }
}

enum ExerciseStore {
    private static var url: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("exercise-sessions.json")
    }

    static func load() -> [ExerciseRecord] {
        guard let data = try? Data(contentsOf: url) else { return [] }
        return (try? JSONDecoder().decode([ExerciseRecord].self, from: data)) ?? []
    }

    static func save(_ records: [ExerciseRecord]) {
        guard let data = try? JSONEncoder().encode(records) else { return }
        try? data.write(to: url, options: .atomic)
    }
}
