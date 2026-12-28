import SwiftUI

// Cognitive Control Training (CCT): port of the site's "cct" exercise
// (src/core/exercises/cognitiveControlTraining.js + main.js startCctSession,
// showCctDigit, submitCctAnswer, saveCctProgress, calculateCctDifficulty).
//
// A digit 1-9 arrives every interval, spoken (Voice) or shown (Text). From
// the second digit on, answer the sum of the newest digit and the one before
// it on the 1-18 keypad. Adaptive: a right answer takes `correctStep` off the
// interval (down to the minimum), a wrong or missing one adds `wrongStep`.
// The session runs for its time and ends at the first digit past the clock.
// Score: accuracy x 100 x difficulty (faster average interval, longer
// session, adaptive on = harder), as the site's summary shows it.

struct CCTConfig {
    var durationSeconds: Double
    var startingIntervalMs: Double
    var minimumIntervalMs: Double
    var adaptive: Bool
    var correctStepMs: Double
    var wrongStepMs: Double
    /// Voice: digits are spoken and the screen shows none. Text: shown, silent.
    var voice: Bool
}

struct CCTAnswer {
    let previousDigit: Int
    let currentDigit: Int
    var answer: Int?
    var correct: Bool
    var reactionTimeMs: Double?
    /// The interval in force when this digit was answered (or missed).
    var intervalMs: Double
    var timedOut: Bool
}

@Observable
final class CCTSession {
    let config: CCTConfig
    let autoplay: Bool

    private(set) var results: [CCTAnswer] = []
    private(set) var currentDigit: Int?
    private(set) var previousDigit: Int?
    private(set) var intervalMs: Double
    private(set) var answeredCurrent = true
    /// Bumps with every new digit, so a repeat of the same digit still reads as new.
    private(set) var digitSerial = 0
    /// The key tapped for the current digit, held until the next one.
    private(set) var picked: Int?
    private(set) var running = false
    /// Bumps per answer; `lastCorrect` says which haptic to play.
    private(set) var answerSerial = 0
    private(set) var lastCorrect = true

    private let clock = ContinuousClock()
    @ObservationIgnored private var digitShownAt: ContinuousClock.Instant?
    @ObservationIgnored private(set) var endsAt: ContinuousClock.Instant?

    /// Ends after this many sums instead of on the clock.
    let plannedTrials: Int?

    init(config: CCTConfig, trials: Int?, autoplay: Bool) {
        var config = config
        plannedTrials = trials
        // Autoplay is a screenshot aid: a 30-second session is plenty.
        if autoplay, trials == nil { config.durationSeconds = min(config.durationSeconds, 30) }
        self.config = config
        self.autoplay = autoplay
        intervalMs = config.startingIntervalMs
    }

    var canAnswer: Bool { running && previousDigit != nil && !answeredCurrent }

    var stateText: String {
        guard running || !results.isEmpty else { return "Get ready" }
        return previousDigit == nil ? "Listen" : "Add previous + current"
    }

    var timeLeft: Duration {
        guard let endsAt else { return .seconds(config.durationSeconds) }
        return max(.zero, endsAt - clock.now)
    }

    var elapsedFraction: Double {
        if let plannedTrials { return min(1, Double(results.count) / Double(plannedTrials)) }
        guard let endsAt else { return 0 }
        let total = config.durationSeconds * 1000
        return min(1, max(0, 1 - CCTMath.ms(endsAt - clock.now) / total))
    }

    // MARK: Loop

    /// Runs the session. Returns true when it ran to its end; false when the
    /// view went away first (the quit path saves the partial).
    func run(voice: CCTVoice) async -> Bool {
        let start = clock.now
        endsAt = start + .milliseconds(Int(config.durationSeconds * 1000))
        running = true
        let speak = config.voice && !autoplay
        if speak { voice.prepare() }
        defer { if speak { voice.stop() } }

        while !Task.isCancelled {
            if let plannedTrials {
                if results.count >= plannedTrials { break }
            } else {
                guard let endsAt, clock.now < endsAt else { break }
            }
            showNextDigit()
            // A last sum left unanswered is scored as the next digit is due.
            if let plannedTrials, results.count >= plannedTrials { break }
            if speak, let digit = currentDigit { voice.say("\(digit)") }
            let shownAt = clock.now
            let interval = Duration.milliseconds(Int(intervalMs.rounded()))
            if autoplay, previousDigit != nil {
                let delay = interval * Double.random(in: 0.35...0.7)
                do { try await Task.sleep(until: shownAt + delay, clock: .continuous) } catch { return false }
                robotAnswer()
            }
            do { try await Task.sleep(until: shownAt + interval, clock: .continuous) } catch { return false }
        }
        running = false
        return !Task.isCancelled
    }

    /// main.js showCctDigit: score a missed digit, then the next one.
    private func showNextDigit() {
        if let previousDigit, let currentDigit, !answeredCurrent {
            let missed = CCTAnswer(previousDigit: previousDigit, currentDigit: currentDigit, answer: nil,
                                   correct: false, reactionTimeMs: nil, intervalMs: intervalMs, timedOut: true)
            results.append(missed)
            intervalMs = nextInterval(after: missed)
            lastCorrect = false
            answerSerial += 1
        }
        previousDigit = currentDigit
        currentDigit = Int.random(in: 1...9)
        digitSerial += 1
        answeredCurrent = previousDigit == nil
        picked = nil
        digitShownAt = clock.now
    }

    /// main.js submitCctAnswer / scoreCctAnswer.
    func answer(_ value: Int) {
        guard canAnswer, let previousDigit, let currentDigit, let shownAt = digitShownAt else { return }
        let rt = CCTMath.ms(clock.now - shownAt).rounded()
        let correct = value == previousDigit + currentDigit
        let result = CCTAnswer(previousDigit: previousDigit, currentDigit: currentDigit, answer: value,
                               correct: correct, reactionTimeMs: rt, intervalMs: intervalMs, timedOut: false)
        results.append(result)
        answeredCurrent = true
        picked = value
        intervalMs = nextInterval(after: result)
        lastCorrect = correct
        answerSerial += 1
    }

    /// nextCctInterval.
    private func nextInterval(after result: CCTAnswer) -> Double {
        guard config.adaptive else { return intervalMs }
        return result.correct
            ? max(config.minimumIntervalMs, intervalMs - config.correctStepMs)
            : max(config.minimumIntervalMs, intervalMs + config.wrongStepMs)
    }

    /// Autoplay: mostly right, sometimes one off, now and then too slow.
    private func robotAnswer() {
        guard let previousDigit, let currentDigit else { return }
        let roll = Double.random(in: 0..<1)
        if roll < 0.05 { return }
        let sum = previousDigit + currentDigit
        answer(roll < 0.85 ? sum : min(18, max(2, sum + (Bool.random() ? 1 : -1))))
    }

    // MARK: Result

    /// main.js calculateCctDifficulty.
    private var difficulty: Double {
        let avgInterval = CCTMath.mean(results.map(\.intervalMs)) ?? config.startingIntervalMs
        let speedFactor = 3000 / max(500, avgInterval)
        let durationFactor = (max(30, config.durationSeconds) / 300).squareRoot()
        let adaptiveFactor = config.adaptive ? 1.12 : 1
        return CCTMath.round2(speedFactor * durationFactor * adaptiveFactor)
    }

    /// saveCctProgress + the site's session summary (score = rounded weighted score).
    func outcome() -> ExerciseOutcome {
        let total = results.count
        let correct = results.filter(\.correct).count
        let accuracy = total > 0 ? Double(correct) / Double(total) : 0
        let score = CCTMath.weightedScore(accuracy: accuracy, difficulty: difficulty).rounded()
        let pace = config.adaptive
            ? "Pace went from \(cctSeconds(config.startingIntervalMs / 1000)) to \(String(format: "%.1f s", intervalMs / 1000)) per digit."
            : "Fixed pace, \(cctSeconds(config.startingIntervalMs / 1000)) per digit."
        return ExerciseOutcome(
            headline: "Session complete",
            metricValue: "\(Int(score))",
            metricLabel: "score",
            score: total > 0 ? score : nil,
            higherIsBetter: true,
            level: nil,
            correct: correct,
            incorrect: total - correct,
            accuracy: total > 0 ? accuracy : nil,
            avgSpeedMs: CCTMath.mean(results.compactMap(\.reactionTimeMs)),
            completedTrials: total,
            sub: pace
        )
    }
}

struct CognitiveControlGame: ExerciseGame {
    let context: ExerciseContext

    @State private var session: CCTSession
    @State private var voice = CCTVoice()

    init(context: ExerciseContext) {
        self.context = context
        _session = State(initialValue: CCTSession(
            config: CCTSettings.config(minutesOverride: context.minutes),
            trials: context.trials,
            autoplay: context.autoplay
        ))
    }

    static let intro = ExerciseIntro(
        tag: "Cognitive control",
        title: "Cognitive Control Training (CCT)",
        steps: [
            "Numbers appear one after another with a short gap.",
            "Add each new number to the one just before it and give that sum.",
            "As you keep up, the pace speeds up — stay focused and don't lose the last number.",
            "It trains sustained attention and mental stamina under pressure."
        ]
    )

    static func setup(begin: @escaping () -> Void) -> AnyView? {
        AnyView(CCTSetupView(begin: begin))
    }

    var body: some View {
        VStack(spacing: 0) {
            Text(session.stateText)
                .font(.system(size: 16, weight: .medium))
                .foregroundStyle(.muted)
                .contentTransition(.opacity)
                .animation(.easeOut(duration: 0.2), value: session.stateText)
                .padding(.top, 14)

            display
                .frame(maxWidth: .infinity)
                .frame(height: session.config.voice ? 76 : 150)

            keypad
                .frame(maxWidth: 520)

            CCTResultStrip(results: session.results, hasCurrent: session.canAnswer)
                .frame(maxWidth: 520)
                .padding(.top, 22)
                .padding(.bottom, 16)
        }
        .padding(.horizontal, 28)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .sensoryFeedback(trigger: session.answerSerial) { _, _ in
            session.lastCorrect ? .impact(flexibility: .soft, intensity: 0.6) : .error
        }
        .task {
            let session = session
            context.snapshot = { session.outcome() }
            let completed = await session.run(voice: voice)
            if completed { context.finish(session.outcome()) }
        }
        .task {
            // The top bar: answers so far and the time left, ticking.
            while !Task.isCancelled {
                updateStatus()
                try? await Task.sleep(for: .milliseconds(250))
            }
        }
        .onDisappear { voice.stop() }
    }

    private func updateStatus() {
        if let planned = session.plannedTrials {
            context.status = "\(session.results.count) of \(planned)"
            context.progress = session.elapsedFraction
            return
        }
        let left = Int(session.timeLeft.components.seconds)
        let clock = String(format: "%d:%02d", left / 60, left % 60)
        context.status = "\(session.results.count) answered, \(clock)"
        context.progress = session.elapsedFraction
    }

    // The site's .cct-display: the digit (Text) or nothing but a quiet cue (Voice).
    @ViewBuilder
    private var display: some View {
        if session.config.voice {
            Image(systemName: "waveform")
                .font(.system(size: 26, weight: .regular))
                .foregroundStyle(.faint)
                .symbolEffect(.bounce, value: session.digitSerial)
                .accessibilityLabel("Listen for the next digit")
        } else {
            VStack(spacing: 10) {
                ZStack {
                    if let digit = session.currentDigit {
                        Text("\(digit)")
                            .font(.system(size: 80, weight: .semibold))
                            .monospacedDigit()
                            .foregroundStyle(.ink)
                            .id(session.digitSerial)
                            .transition(.asymmetric(insertion: .opacity.combined(with: .scale(scale: 0.94)),
                                                    removal: .opacity))
                    } else {
                        Text("–")
                            .font(.system(size: 80, weight: .semibold))
                            .foregroundStyle(.faint)
                    }
                }
                .frame(height: 88)
                .animation(.easeOut(duration: 0.14), value: session.digitSerial)
                Text("Add each new digit to the digit immediately before it.")
                    .font(.labSmall)
                    .foregroundStyle(.muted)
                    .multilineTextAlignment(.center)
            }
        }
    }

    // The site's .cct-keypad: 1-18 in three columns.
    private var keypad: some View {
        Grid(horizontalSpacing: 12, verticalSpacing: 12) {
            ForEach(0..<6, id: \.self) { row in
                GridRow {
                    ForEach(1...3, id: \.self) { col in
                        let value = row * 3 + col
                        CCTKey(value: value,
                               enabled: session.canAnswer,
                               picked: session.picked == value) {
                            session.answer(value)
                        }
                    }
                }
            }
        }
    }
}

/// One answer key: hairline outline, 16pt corners, the number big. Fires on
/// touch-down; the key you picked stays lit until the next digit.
private struct CCTKey: View {
    let value: Int
    let enabled: Bool
    let picked: Bool
    let action: () -> Void

    var body: some View {
        CCTPressPad(enabled: enabled, accessibilityName: "\(value)", action: action) { pressed in
            let lit = picked || (pressed && enabled)
            Text("\(value)")
                .font(.system(size: 24, weight: .semibold))
                .monospacedDigit()
                .foregroundStyle(.ink)
                .frame(maxWidth: .infinity, minHeight: 50, maxHeight: 80)
                .background(lit ? Color.cogniRaised : Color.cogniScreen,
                            in: .rect(cornerRadius: 16, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(lit ? Color.cogniFaint : Color.cogniLine, lineWidth: 1)
                }
                .opacity(enabled || picked ? 1 : 0.45)
                .animation(.easeOut(duration: 0.12), value: enabled)
                .animation(.easeOut(duration: 0.08), value: lit)
        }
    }
}

/// The site's .cct-result-strip: the last 24 answers as small bars, green for
/// right, red for wrong, a grey one for the digit waiting on you.
private struct CCTResultStrip: View {
    let results: [CCTAnswer]
    let hasCurrent: Bool
    private let slots = 24

    private enum Slot { case pending, right, wrong, current }

    private var items: [Slot] {
        let recent = results.suffix(slots - (hasCurrent ? 1 : 0)).map { $0.correct ? Slot.right : .wrong }
        let pending = max(0, slots - recent.count - (hasCurrent ? 1 : 0))
        return Array(repeating: .pending, count: pending) + recent + (hasCurrent ? [.current] : [])
    }

    var body: some View {
        HStack(spacing: 4) {
            ForEach(Array(items.enumerated()), id: \.offset) { _, slot in
                RoundedRectangle(cornerRadius: 3, style: .continuous)
                    .fill(fill(slot))
                    .overlay {
                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                            .strokeBorder(stroke(slot), lineWidth: 1)
                    }
                    .frame(height: 8)
            }
        }
        .animation(.easeOut(duration: 0.15), value: results.count)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(results.filter(\.correct).count) right, \(results.filter { !$0.correct }.count) wrong")
    }

    private func fill(_ slot: Slot) -> Color {
        switch slot {
        case .pending: .cogniCard
        case .current: .cogniLine
        case .right: .cctRight.opacity(0.18)
        case .wrong: .cctWrong.opacity(0.18)
        }
    }

    private func stroke(_ slot: Slot) -> Color {
        switch slot {
        case .pending: .cogniLine
        case .current: .cogniMuted
        case .right: .cctRight
        case .wrong: .cctWrong
        }
    }
}
