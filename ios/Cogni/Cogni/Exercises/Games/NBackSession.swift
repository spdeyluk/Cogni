import SwiftUI
import AVFoundation

/// One haptic beat; the id makes repeats of the same kind fire again.
struct NBackHaptic: Equatable {
    enum Kind { case hit, falseAlarm, missed, tap }
    let id: Int
    let kind: Kind

    var feedback: SensoryFeedback {
        switch kind {
        case .hit: .success
        case .falseAlarm: .error
        case .missed: .warning
        case .tap: .impact(weight: .light)
        }
    }
}

// One N-Back run: the site's session object and its scheduler, as an async
// loop the view's .task owns, so leaving the screen stops everything.
@Observable
final class NBackSession {
    let settings: NBackSettings
    /// nil = No limit: cues keep coming until Finish.
    let plannedTrials: Int?

    private(set) var trials: [NBackTrial] = []
    private(set) var results: [NBackResult] = []
    /// The cue on the board; nil while the board is clear.
    private(set) var current: NBackTrial?
    private(set) var accepting = false
    private(set) var marks: [NBackModality: NBackMark] = [:]
    private(set) var flashing: Set<NBackModality> = []
    private(set) var haptic: NBackHaptic?

    private let context: ExerciseContext
    private let autoplay: Bool
    @ObservationIgnored private var responses: [NBackModality: Int] = [:]
    @ObservationIgnored private var cueShownAt: ContinuousClock.Instant?
    @ObservationIgnored private var hapticCount = 0
    @ObservationIgnored private var nextLevel: Int?
    @ObservationIgnored private var progressed = false
    @ObservationIgnored private var synthesizer: AVSpeechSynthesizer?
    @ObservationIgnored private var audioActive = false

    /// Autoplay plays a short round so the result can be screenshotted.
    private static let autoplayTrials = 24
    /// No-limit cues are generated in batches of this many.
    private static let batch = 100

    var isOpenEnded: Bool { plannedTrials == nil }
    /// The site's .response-grid order: Position, Color, Shape, Sound.
    var buttonOrder: [NBackModality] { NBackModality.allCases.filter(settings.modalities.contains) }

    // Kept light: the host rebuilds the game view (and so calls this) on
    // every status change; only the first instance is kept.
    init(context: ExerciseContext) {
        self.context = context
        autoplay = context.autoplay
        var settings = NBackSettings.load()
        if let minutes = context.minutes {
            // A playlist block: its minutes, the saved settings otherwise.
            settings.minutes = min(max(minutes, NBackSettings.minutesRange.lowerBound), NBackSettings.minutesRange.upperBound)
            settings.noLimit = false
        }
        self.settings = settings
        if let trials = context.trials {
            plannedTrials = trials
        } else if autoplay {
            plannedTrials = NBackSession.autoplayTrials
        } else {
            plannedTrials = settings.noLimit ? nil : settings.trialCount
        }
    }

    // MARK: Run loop

    func run() async {
        guard trials.isEmpty else { return }
        context.snapshot = { [weak self] in self?.outcome(final: false) }
        context.status = "\(settings.n)-back"
        context.progress = plannedTrials == nil ? nil : 0
        NBackGenerator.extend(&trials, by: plannedTrials ?? NBackSession.batch, config: settings.config)
        if settings.modalities.contains(.audio) { startAudio() }

        // The empty board for a beat before the first cue (the site waits
        // 1 s after its 3-2-1).
        guard await pause(.milliseconds(1000)) else { return }
        accepting = true

        while !context.finished {
            if let planned = plannedTrials, results.count >= planned { break }
            if results.count >= trials.count {
                NBackGenerator.extend(&trials, by: NBackSession.batch, config: settings.config)
            }
            guard await play(trials[results.count]) else { return }
        }
        complete()
    }

    /// showTrial → finishTrial: the cue stays up for the whole cue time, then
    /// the board clears and right/wrong shows for 360 ms (80 ms when hidden).
    private func play(_ trial: NBackTrial) async -> Bool {
        responses = [:]
        marks = [:]
        current = trial
        let shownAt = ContinuousClock.now
        cueShownAt = shownAt
        context.status = status(cue: trial.index + 1)
        if settings.modalities.contains(.audio) { speak(trial.cue(.audio)) }

        if autoplay {
            for (modality, ms) in robotPlan(trial) {
                guard await pause(until: shownAt + .milliseconds(ms)) else { return false }
                press(modality)
            }
        }
        guard await pause(until: shownAt + .milliseconds(settings.trialTimeMs)) else { return false }
        endTrial(trial)
        return await pause(.milliseconds(settings.feedback ? 360 : 80))
    }

    private func endTrial(_ trial: NBackTrial) {
        current = nil
        cueShownAt = nil
        results.append(NBackResult(trial: trial, reactionTimesMs: responses))
        if settings.feedback {
            // showFeedback: a match left untapped turns its button red.
            let missed = settings.modalities.filter { trial.targets.contains($0) && responses[$0] == nil }
            for modality in missed { marks[modality] = .wrong }
            if !missed.isEmpty { fire(.missed) }
        }
        if let planned = plannedTrials {
            context.progress = Double(results.count) / Double(planned)
        }
    }

    /// markModality: one answer per cue and modality, timed from cue onset.
    func press(_ modality: NBackModality) {
        guard accepting, let trial = current, let shownAt = cueShownAt,
              settings.modalities.contains(modality), responses[modality] == nil else { return }
        responses[modality] = Int((shownAt.duration(to: .now) / .milliseconds(1)).rounded())
        flash(modality)
        if settings.feedback {
            let hit = trial.targets.contains(modality)
            marks[modality] = hit ? .correct : .wrong
            fire(hit ? .hit : .falseAlarm)
        } else {
            fire(.tap)
        }
    }

    /// No limit's Finish: ends on the cues answered so far (the one on the
    /// board is dropped, as a quit drops it on the site).
    func finishNow() {
        guard !results.isEmpty else { return }
        complete()
    }

    func stop() {
        accepting = false
        synthesizer?.stopSpeaking(at: .immediate)
        if audioActive {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            audioActive = false
        }
    }

    private func complete() {
        guard !context.finished else { return }
        accepting = false
        current = nil
        stop()
        context.finish(outcome(final: true))
    }

    // MARK: Result

    /// saveNBackProgress + the summary: the weighted score (accuracy × how
    /// hard the settings were) is the number runs are compared by.
    func outcome(final: Bool) -> ExerciseOutcome {
        let score = NBackScoring.score(results, active: settings.modalities)
        let points = NBackScoring.weighted(accuracy: score.accuracy, difficulty: NBackScoring.difficulty(settings)).rounded()
        let counts = score.counts

        // finishSession moves the level after a finished round. A no-limit
        // round needs the site's 12-cue minimum to count.
        if final, !progressed, results.count >= 12 {
            progressed = true
            nextLevel = NBackProgression.apply(accuracy: score.accuracy, settings: settings)
        }

        let alarms = counts.falseAlarms == 1 ? "1 false alarm" : "\(counts.falseAlarms) false alarms"
        let dPrime = score.dPrime.formatted(.number.precision(.fractionLength(2)))
        var sub = "\(counts.hits) of \(counts.targets) matches caught, \(alarms), d′ \(dPrime)"
        if final, let next = nextLevel, next != settings.n {
            sub += next > settings.n ? "\nNext round moves up to \(next)-back." : "\nNext round eases to \(next)-back."
        }

        return ExerciseOutcome(
            headline: settings.title,
            metricValue: "\(Int(points))",
            metricLabel: "points",
            score: results.isEmpty ? nil : points,
            higherIsBetter: true,
            level: "\(settings.n)-back",
            correct: counts.hits,
            incorrect: counts.misses + counts.falseAlarms,
            accuracy: score.accuracy,
            avgSpeedMs: score.meanReactionTimeMs,
            completedTrials: results.count,
            sub: sub
        )
    }

    private func status(cue: Int) -> String {
        if let planned = plannedTrials { return "\(settings.n)-back, \(cue) / \(planned)" }
        return "\(settings.n)-back, \(cue)"
    }

    // MARK: Feedback

    private func flash(_ modality: NBackModality) {
        flashing.insert(modality)
        Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(160))
            self?.flashing.remove(modality)
        }
    }

    private func fire(_ kind: NBackHaptic.Kind) {
        hapticCount += 1
        haptic = NBackHaptic(id: hapticCount, kind: kind)
    }

    // MARK: Sound

    /// The letters are spoken on device (the site's browser-voice fallback);
    /// nothing is downloaded.
    private func startAudio() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers])
        try? session.setActive(true)
        audioActive = true
        let synthesizer = AVSpeechSynthesizer()
        self.synthesizer = synthesizer
        // Warm the voice so the first letter isn't late.
        let warm = AVSpeechUtterance(string: " ")
        warm.volume = 0
        synthesizer.speak(warm)
    }

    private func speak(_ letter: String) {
        guard let synthesizer else { return }
        synthesizer.stopSpeaking(at: .immediate)
        let utterance = AVSpeechUtterance(string: letter)
        utterance.voice = AVSpeechSynthesisVoice(language: "en-US")
        utterance.rate = min(AVSpeechUtteranceMaximumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * 1.15)
        utterance.volume = 0.85
        synthesizer.speak(utterance)
    }

    // MARK: Autoplay

    /// A robot player for screenshots: catches most matches, now and then
    /// falls for a lure or taps a non-match.
    private func robotPlan(_ trial: NBackTrial) -> [(NBackModality, Int)] {
        let eligible = trial.index >= trial.n
        let latest = max(500, min(1150, settings.trialTimeMs - 250))
        var plan: [(NBackModality, Int)] = []
        for modality in settings.modalities {
            let chance = trial.targets.contains(modality) ? 0.86
                : !eligible ? 0
                : trial.lures.contains(modality) ? 0.22 : 0.04
            if Double.random(in: 0..<1) < chance {
                plan.append((modality, Int.random(in: 450...latest)))
            }
        }
        return plan.sorted { $0.1 < $1.1 }
    }

    // MARK: Timing

    private func pause(_ duration: Duration) async -> Bool {
        do { try await Task.sleep(for: duration) } catch { return false }
        return !context.finished
    }

    private func pause(until deadline: ContinuousClock.Instant) async -> Bool {
        do { try await Task.sleep(until: deadline, clock: .continuous) } catch { return false }
        return !context.finished
    }
}
