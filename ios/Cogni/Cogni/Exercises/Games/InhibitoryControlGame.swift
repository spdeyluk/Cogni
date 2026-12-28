import SwiftUI

// Inhibitory Control Training (ICT): port of the site's "ict" exercise
// (src/core/exercises/inhibitoryControlTraining.js + main.js startIctSession,
// showIctTrial, finishIctTrial, saveIctProgress, calculateIctDifficulty).
//
// A stop-signal task. Each trial: a fixation +, then a go cue (an arrow, or
// "Junk food" / "Healthy food"); press its side fast. On stop trials a stop
// signal (triangle, STOP or a spoken "stop") follows the cue after the stop
// delay, and the right move is to press nothing. The delay is a staircase:
// +step after a successful stop, -step after a failed one, so it settles
// where you stop about half the time. A few calibration trials (never a
// stop) lead in. Score: accuracy x 100 x difficulty (more stops, a later
// stop delay, a tighter deadline and food cues are harder).

enum ICTSide: String {
    case left, right
}

enum ICTStopSignal: String {
    case triangle, text, sound
}

struct ICTConfig {
    var food: Bool
    var blocks: Int
    var trialsPerBlock: Int
    var calibrationTrials: Int
    var fixationMs: Double
    /// 0...1.
    var stopProbability: Double
    var stopSignalDelayMs: Double
    var stopSignalStepMs: Double
    var minStopSignalDelayMs: Double
    var maxStopSignalDelayMs: Double
    var stopSignal: ICTStopSignal
    var softDeadlineEnabled: Bool
    var softDeadlineMs: Double
}

struct ICTTrial {
    let index: Int
    let block: Int
    let calibration: Bool
    let direction: ICTSide
    let stopTrial: Bool
}

struct ICTResult {
    let stopTrial: Bool
    let correct: Bool
    let stopped: Bool
    let response: ICTSide?
    let expected: ICTSide?
    let deadlineMiss: Bool
    let reactionTimeMs: Double?
    /// The stop delay in force, on stop trials.
    let stopSignalDelayMs: Double?
    let calibration: Bool
}

@Observable
final class ICTSession {
    enum Phase { case ready, fixation, cue, feedback, done }

    let config: ICTConfig
    let autoplay: Bool
    let trials: [ICTTrial]

    private(set) var phase = Phase.ready
    private(set) var index = 0
    private(set) var current: ICTTrial?
    private(set) var stopVisible = false
    private(set) var ssdMs: Double
    private(set) var results: [ICTResult] = []
    private(set) var feedback: (text: String, correct: Bool)?
    /// Bumps per scored trial, for the haptic.
    private(set) var trialSerial = 0
    /// The side pressed this trial, lit until the next fixation.
    private(set) var pressed: ICTSide?

    private let clock = ContinuousClock()
    private let waker = CCTWaker()
    @ObservationIgnored private var accepting = false
    @ObservationIgnored private var cueAt: ContinuousClock.Instant?
    @ObservationIgnored private var response: (side: ICTSide, rt: Double)?

    init(config: ICTConfig, trials planned: Int?, autoplay: Bool) {
        var config = config
        // An exact count, the calibration trials included.
        if let planned {
            config.calibrationTrials = min(config.calibrationTrials, planned / 5)
            config.blocks = 1
            config.trialsPerBlock = planned - config.calibrationTrials
        }
        // Autoplay is a screenshot aid: about thirty seconds of trials.
        if autoplay, planned == nil {
            config.calibrationTrials = min(config.calibrationTrials, 2)
            config.blocks = 1
            config.trialsPerBlock = 12
        }
        self.config = config
        self.autoplay = autoplay
        ssdMs = config.stopSignalDelayMs
        trials = Self.makeTrials(config)
    }

    /// createIctTrials: calibration first (never a stop), then the blocks.
    /// With food cues only junk food (left) can carry a stop.
    private static func makeTrials(_ config: ICTConfig) -> [ICTTrial] {
        let main = max(1, config.blocks * config.trialsPerBlock)
        let calibration = max(0, config.calibrationTrials)
        return (0..<(calibration + main)).map { i in
            let isCalibration = i < calibration
            let direction: ICTSide = Bool.random() ? .left : .right
            let stop = !isCalibration && Double.random(in: 0..<1) < config.stopProbability
            return ICTTrial(
                index: i,
                block: isCalibration ? 0 : (i - calibration) / config.trialsPerBlock + 1,
                calibration: isCalibration,
                direction: direction,
                stopTrial: config.food ? stop && direction == .left : stop
            )
        }
    }

    var stateText: String {
        guard let current, phase != .ready else { return "Get ready" }
        // The site says "Go" on go trials, which gives the trial away before
        // the cue; any main trial can carry a stop.
        return current.calibration ? "Calibration" : "Stop possible"
    }

    var acceptingInput: Bool { phase == .cue }

    // MARK: Loop

    /// Runs every trial. True when it ran to the end; false when the view
    /// went away first (the quit path saves the partial).
    func run(voice: CCTVoice) async -> Bool {
        let speak = config.stopSignal == .sound && !autoplay
        if speak { voice.prepare() }
        defer { if speak { voice.stop() } }

        while index < trials.count {
            let trial = trials[index]
            current = trial
            stopVisible = false
            pressed = nil
            feedback = nil
            phase = .fixation
            do { try await Task.sleep(for: .milliseconds(Int(config.fixationMs))) } catch { return false }

            // The cue, and the response window: max(deadline or 1.6 s, the
            // stop delay + 850 ms on stop trials, 600 ms otherwise).
            response = nil
            phase = .cue
            accepting = true
            let shownAt = clock.now
            cueAt = shownAt
            let ssd = Duration.milliseconds(Int(ssdMs))
            let window = Duration.milliseconds(Int(max(
                config.softDeadlineEnabled ? config.softDeadlineMs : 1600,
                trial.stopTrial ? ssdMs + 850 : 600
            )))
            var robot = autoplay ? robotPlan(for: trial) : nil
            var signalPending = trial.stopTrial

            while accepting {
                if Task.isCancelled { return false }
                let elapsed = clock.now - shownAt
                if signalPending, elapsed >= ssd {
                    signalPending = false
                    showStopSignal(voice: voice, speak: speak)
                    continue
                }
                if let plan = robot, elapsed >= plan.at {
                    robot = nil
                    respond(plan.side)
                    break
                }
                if elapsed >= window { break }
                var next = window - elapsed
                if signalPending { next = min(next, ssd - elapsed) }
                if let plan = robot { next = min(next, plan.at - elapsed) }
                await waker.sleep(for: next)
            }
            if Task.isCancelled { return false }
            accepting = false
            let correct = score(trial)
            index += 1
            stopVisible = false
            phase = .feedback
            do { try await Task.sleep(for: .milliseconds(correct ? 520 : 820)) } catch { return false }
        }
        phase = .done
        return true
    }

    private func showStopSignal(voice: CCTVoice, speak: Bool) {
        stopVisible = true
        if speak { voice.say("stop") }
    }

    /// A press on Left or Right. Counts only while the cue is up.
    func respond(_ side: ICTSide) {
        guard accepting, let cueAt else { return }
        response = (side, CCTMath.ms(clock.now - cueAt).rounded())
        accepting = false
        pressed = side
        waker.wake()
    }

    /// scoreIctTrial + nextIctStopSignalDelay; returns whether it was right.
    private func score(_ trial: ICTTrial) -> Bool {
        let rt = response?.rt
        let side = response?.side
        let responded = side != nil
        let result: ICTResult
        if trial.stopTrial {
            result = ICTResult(stopTrial: true, correct: !responded, stopped: !responded, response: side,
                               expected: nil, deadlineMiss: false, reactionTimeMs: rt,
                               stopSignalDelayMs: ssdMs, calibration: trial.calibration)
            let next = ssdMs + (result.stopped ? config.stopSignalStepMs : -config.stopSignalStepMs)
            ssdMs = min(config.maxStopSignalDelayMs, max(config.minStopSignalDelayMs, next.rounded()))
        } else {
            let deadlineMiss = config.softDeadlineEnabled && (rt ?? 0) > config.softDeadlineMs
            result = ICTResult(stopTrial: false, correct: side == trial.direction && !deadlineMiss, stopped: false,
                               response: side, expected: trial.direction, deadlineMiss: deadlineMiss,
                               reactionTimeMs: rt, stopSignalDelayMs: nil, calibration: trial.calibration)
        }
        results.append(result)
        feedback = (Self.feedbackText(result), result.correct)
        trialSerial += 1
        return result.correct
    }

    /// main.js ictFeedbackText, for touch.
    private static func feedbackText(_ result: ICTResult) -> String {
        if result.stopTrial { return result.correct ? "Stopped successfully." : "Failed stop. Withhold when signaled." }
        guard result.response != nil else { return "Too slow. Respond on go trials." }
        if result.deadlineMiss { return "Right side, but too slow." }
        return result.correct ? "Correct." : "Wrong side. Expected \(result.expected?.rawValue ?? "the other")."
    }

    /// Autoplay: answers in 330-620 ms; can't stop once the press is under
    /// way (within ~230 ms of the signal), so the staircase finds its level.
    private func robotPlan(for trial: ICTTrial) -> (at: Duration, side: ICTSide)? {
        let rt = Double.random(in: 330...620)
        if trial.stopTrial {
            return rt < ssdMs + 230 ? (.milliseconds(Int(rt)), trial.direction) : nil
        }
        let roll = Double.random(in: 0..<1)
        if roll < 0.04 { return nil }
        let side: ICTSide = roll < 0.09 ? (trial.direction == .left ? .right : .left) : trial.direction
        return (.milliseconds(Int(rt)), side)
    }

    // MARK: Result

    /// main.js calculateIctDifficulty.
    private var difficulty: Double {
        let avgSsd = CCTMath.mean(results.filter(\.stopTrial).compactMap(\.stopSignalDelayMs)) ?? ssdMs
        let stopFactor = 1 + config.stopProbability
        let ssdFactor = max(0.4, avgSsd / 250)
        let deadlineFactor = config.softDeadlineEnabled ? 1200 / max(350, config.softDeadlineMs) : 0.9
        let cueFactor = config.food ? 1.08 : 1
        return CCTMath.round2(stopFactor * ssdFactor * deadlineFactor * cueFactor)
    }

    /// saveIctProgress + the site's session summary.
    func outcome() -> ExerciseOutcome {
        let total = results.count
        let correct = results.filter(\.correct).count
        let accuracy = total > 0 ? Double(correct) / Double(total) : 0
        let score = CCTMath.weightedScore(accuracy: accuracy, difficulty: difficulty).rounded()
        let stops = results.filter(\.stopTrial)
        let stopped = stops.filter(\.correct).count
        let sub = stops.isEmpty
            ? "No stop signals this round. Stop delay \(Int(ssdMs)) ms."
            : "Stopped \(stopped) of \(stops.count) signals. Stop delay now \(Int(ssdMs)) ms."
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
            avgSpeedMs: CCTMath.mean(results.filter { !$0.stopTrial }.compactMap(\.reactionTimeMs)),
            completedTrials: total,
            sub: sub
        )
    }
}

struct InhibitoryControlGame: ExerciseGame {
    let context: ExerciseContext

    @State private var session: ICTSession
    @State private var voice = CCTVoice()
    @AppStorage(ICTSettings.ssdKey) private var savedSsd = ICTSettings.ssd

    init(context: ExerciseContext) {
        self.context = context
        _session = State(initialValue: ICTSession(
            config: ICTSettings.config(minutesOverride: context.minutes),
            trials: context.trials,
            autoplay: context.autoplay
        ))
    }

    static let intro = ExerciseIntro(
        tag: "Inhibition",
        title: "Inhibitory Control Training (ICT)",
        steps: [
            "Respond fast to the 'go' cue every time it appears.",
            "But when a stop signal shows up right after, withhold your response — don't tap.",
            "The stop signal gets trickier as you improve, training your brakes.",
            "It's the self-control muscle behind resisting impulses."
        ]
    )

    static func setup(begin: @escaping () -> Void) -> AnyView? {
        AnyView(ICTSetupView(begin: begin))
    }

    var body: some View {
        VStack(spacing: 0) {
            Text(session.stateText)
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(.ink)
                .contentTransition(.opacity)
                .animation(.easeOut(duration: 0.2), value: session.stateText)
                .padding(.top, 14)

            stage
                .frame(maxWidth: .infinity)
                .frame(minHeight: 240, maxHeight: 420)
                .frame(maxHeight: .infinity)

            Text(session.feedback?.text ?? " ")
                .font(.labSmall)
                .foregroundStyle(session.feedback.map { $0.correct ? Color.cogniMuted : Color.cctWrong } ?? .clear)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .animation(.easeOut(duration: 0.15), value: session.feedback?.text)
                .padding(.bottom, 22)

            HStack(spacing: 18) {
                ICTResponseButton(side: .left, lit: session.pressed == .left) { session.respond(.left) }
                ICTResponseButton(side: .right, lit: session.pressed == .right) { session.respond(.right) }
            }
            .frame(maxWidth: 336)
            .padding(.bottom, 20)
        }
        .padding(.horizontal, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .sensoryFeedback(trigger: session.trialSerial) { _, _ in
            session.feedback?.correct == false ? .error : .impact(flexibility: .soft, intensity: 0.6)
        }
        .task {
            let session = session
            context.snapshot = { session.outcome() }
            updateStatus()
            let completed = await session.run(voice: voice)
            if completed { context.finish(session.outcome()) }
        }
        .onChange(of: session.index) { updateStatus() }
        .onChange(of: session.ssdMs) { _, ssd in
            // The site writes the staircase back into its Initial SSD field;
            // here it carries into the next session.
            if !context.autoplay { savedSsd = Int(ssd) }
        }
        .onDisappear { voice.stop() }
    }

    private func updateStatus() {
        let total = session.trials.count
        context.status = "\(min(total, session.index + 1)) / \(total)"
        context.progress = total > 0 ? Double(session.index) / Double(total) : 0
    }

    // The site's .ict-stage: fixation, the cue in the middle, the stop
    // signal above it.
    private var stage: some View {
        ZStack {
            switch session.phase {
            case .fixation:
                Text("+")
                    .font(.system(size: 54, weight: .semibold))
                    .foregroundStyle(.muted)
                    .accessibilityLabel("Get ready")
            case .cue, .feedback, .done:
                if let trial = session.current { cue(trial) }
            case .ready:
                EmptyView()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .overlay(alignment: .top) {
            if session.stopVisible, session.config.stopSignal != .sound {
                stopSignal
                    .padding(.top, 34)
                    .accessibilityLabel("Stop")
            }
        }
    }

    @ViewBuilder
    private func cue(_ trial: ICTTrial) -> some View {
        if session.config.food {
            Text(trial.direction == .left ? "Junk food" : "Healthy food")
                .font(.system(size: 56, weight: .semibold))
                .foregroundStyle(.ink)
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.6)
                .frame(maxWidth: 300)
        } else {
            Image(systemName: trial.direction == .left ? "arrow.left" : "arrow.right")
                .font(.system(size: 92, weight: .semibold))
                .foregroundStyle(.ink)
                .accessibilityLabel(trial.direction == .left ? "Left" : "Right")
        }
    }

    @ViewBuilder
    private var stopSignal: some View {
        if session.config.stopSignal == .text {
            Text("STOP")
                .font(.system(size: 38, weight: .semibold))
                .foregroundStyle(.ink)
        } else {
            ICTTriangle()
                .fill(Color.cogniInk)
                .frame(width: 68, height: 58)
        }
    }
}

/// The site's triangle-signal: a solid upward triangle, 68 x 58.
private struct ICTTriangle: Shape {
    func path(in rect: CGRect) -> Path {
        Path { p in
            p.move(to: CGPoint(x: rect.midX, y: rect.minY))
            p.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
            p.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
            p.closeSubpath()
        }
    }
}

/// One of the two big round response pads. Fires on touch-down so the
/// reaction time is the press itself.
private struct ICTResponseButton: View {
    let side: ICTSide
    let lit: Bool
    let action: () -> Void

    var body: some View {
        CCTPressPad(accessibilityName: side == .left ? "Left" : "Right", action: action) { pressed in
            let on = lit || pressed
            Text(side == .left ? "Left" : "Right")
                .font(.system(size: 19, weight: .semibold))
                .foregroundStyle(.ink)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .aspectRatio(1, contentMode: .fit)
                .background(on ? Color.cogniRaised : Color.cogniCard, in: Circle())
                .overlay {
                    Circle().strokeBorder(on ? Color.cogniFaint : Color.cogniLine, lineWidth: 2)
                }
                .animation(.easeOut(duration: 0.08), value: on)
        }
    }
}
