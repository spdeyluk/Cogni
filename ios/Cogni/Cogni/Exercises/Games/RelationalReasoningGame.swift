import SwiftUI
import Observation

// Relational Reasoning (RRT): port of the site's "rrt" exercise. Rules live in
// RRTEngine.swift (src/core/exercises/relationalReasoning.js), settings in
// RRTSettings.swift (the .rrt-controls sheet). The in-play screen follows the
// site's full-height stage (.rrt-game-active .rrt-stage-card): timer strip on
// top, the premise card centred, the result strip and TRUE / FALSE at the
// bottom, within thumb reach.
struct RelationalReasoningGame: ExerciseGame {
    let context: ExerciseContext
    @State private var run: RRTRun

    init(context: ExerciseContext) {
        self.context = context
        _run = State(initialValue: RRTRun(settings: .load(), minutes: context.minutes, autoplay: context.autoplay))
    }

    static let intro = ExerciseIntro(
        tag: "Fluid reasoning",
        title: "Relational Reasoning (RRT)",
        steps: [
            "You get a few premises about how items relate — bigger, smaller, left of, and so on.",
            "Hold them in your head and build the relationship in your mind.",
            "Then answer whether a new statement follows from them.",
            "The words are often nonsense on purpose, so you reason from logic, not memory."
        ]
    )

    static func setup(begin: @escaping () -> Void) -> AnyView? {
        AnyView(RRTSetupView(begin: begin))
    }

    var body: some View {
        VStack(spacing: 16) {
            if run.config.timerEnabled {
                RRTTimerBar(run: run)
                    .padding(.top, 6)
            }

            GeometryReader { proxy in
                ScrollView {
                    ZStack {
                        if let trial = run.trial {
                            RRTPromptCard(trial: trial)
                                .id(run.trialIndex)
                                .transition(.opacity)
                        }
                    }
                    .frame(maxWidth: 560)
                    .frame(maxWidth: .infinity, minHeight: proxy.size.height)
                }
                .scrollBounceBehavior(.basedOnSize)
                .scrollIndicators(.hidden)
            }
            .animation(.easeOut(duration: 0.2), value: run.trialIndex)

            RRTResultStrip(results: run.results, total: run.trialCount,
                           current: run.phase == .done ? nil : run.results.count)

            HStack(spacing: 14) {
                answerButton(true)
                answerButton(false)
            }
            .frame(maxWidth: 380)
            .frame(maxWidth: .infinity)
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 12)
        .onAppear {
            context.snapshot = { [run] in run.outcome() }
        }
        .task(id: run.phase) {
            context.status = run.status
            await run.drive { context.finish($0) }
        }
        .sensoryFeedback(trigger: run.results.count) { _, _ in
            guard let last = run.results.last else { return nil }
            return last.correct ? SensoryFeedback.success : SensoryFeedback.error
        }
    }

    private func answerButton(_ value: Bool) -> some View {
        Button { run.answer(value) } label: {
            Text(value ? "TRUE" : "FALSE").frame(maxWidth: .infinity)
        }
        .buttonStyle(RRTAnswerStyle(mark: run.mark(for: value)))
        .disabled(!run.isAsking)
        .accessibilityLabel(value ? "True" : "False")
    }
}

// MARK: - Run

/// One session: the adaptive config, the current trial, the answers so far.
@Observable
final class RRTRun {
    enum Phase: Hashable {
        case ready
        case question(Int)
        case feedback(Int)
        case done
    }

    let trialCount: Int
    let autoplay: Bool
    private(set) var config: RRTConfig
    private(set) var phase: Phase = .ready
    private(set) var trial: RRTTrial?
    private(set) var results: [RRTResult] = []
    /// What was tapped on the trial being shown; nil while asking or after a timeout.
    private(set) var picked: Bool?
    private(set) var trialStartedAt = Date.now
    /// The clock's remaining fraction at the moment of answering; the bar holds it.
    private(set) var frozenFraction: Double = 1

    init(settings: RRTSettings, minutes: Int?, autoplay: Bool) {
        var config = settings.config(minutes: minutes)
        // The robot keeps its run short enough for a quick screenshot.
        if autoplay { config.trialCount = min(config.trialCount, 12) }
        self.config = config
        trialCount = config.trialCount
        self.autoplay = autoplay
    }

    var isAsking: Bool {
        switch phase {
        case .question: true
        default: false
        }
    }

    var trialIndex: Int {
        switch phase {
        case .ready: 0
        case .question(let i), .feedback(let i): i
        case .done: trialCount - 1
        }
    }

    var status: String { "\(trialIndex + 1) of \(trialCount)" }

    func timerFraction(at date: Date) -> Double {
        guard isAsking, let trial else { return frozenFraction }
        return max(0, 1 - date.timeIntervalSince(trialStartedAt) / Double(trial.timerSeconds))
    }

    func mark(for value: Bool) -> RRTAnswerMark {
        guard case .feedback = phase, let last = results.last else { return .idle }
        if picked == value { return last.correct ? .right : .wrong }
        if picked == nil, value == last.expected { return .reveal }
        return .dim
    }

    // MARK: Flow

    /// One step per phase, run from the view's `.task(id: phase)`, so a phase
    /// change or the view going away cancels whatever was waiting.
    func drive(finish: (ExerciseOutcome) -> Void) async {
        switch phase {
        case .ready:
            startTrial(0)

        case .question(let index):
            guard let trial else { return }
            let limit = config.timerEnabled ? Double(trial.timerSeconds) : nil
            var bot: (delay: Double, answer: Bool)?
            if autoplay {
                // A steady pace with about one miss in five.
                let delay = min(Double.random(in: 0.9...2.0), (limit ?? .infinity) - 0.3)
                bot = (delay, Double.random(in: 0..<1) < 0.8 ? trial.isTrue : !trial.isTrue)
            }
            guard let wait = [limit, bot?.delay].compactMap({ $0 }).min() else { return } // untimed: wait for a tap
            let elapsed = Date.now.timeIntervalSince(trialStartedAt)
            try? await Task.sleep(for: .seconds(max(0, wait - elapsed)))
            guard !Task.isCancelled, phase == .question(index) else { return }
            if let bot, bot.delay <= (limit ?? .infinity) {
                answer(bot.answer)
            } else {
                // tickRrtTimer: running out answers the opposite of the truth.
                record(answer: !trial.isTrue, timedOut: true)
            }

        case .feedback(let index):
            try? await Task.sleep(for: .milliseconds(700))
            guard !Task.isCancelled, phase == .feedback(index) else { return }
            if index + 1 >= trialCount {
                phase = .done
                if let outcome = outcome() { finish(outcome) }
            } else {
                startTrial(index + 1)
            }

        case .done:
            return
        }
    }

    func answer(_ value: Bool) {
        guard isAsking else { return }
        record(answer: value, timedOut: false)
    }

    private func startTrial(_ index: Int) {
        trial = RRTEngine.generateTrial(config)
        picked = nil
        frozenFraction = 1
        trialStartedAt = .now
        phase = .question(index)
    }

    /// answerRrt: score it, move the premise count, show the verdict.
    private func record(answer value: Bool, timedOut: Bool) {
        guard case .question(let index) = phase, let trial else { return }
        let elapsed = Date.now.timeIntervalSince(trialStartedAt)
        frozenFraction = timerFraction(at: .now)
        picked = timedOut ? nil : value
        results.append(RRTResult(mode: trial.mode, premiseCount: trial.premiseCount,
                                 correct: value == trial.isTrue, expected: trial.isTrue, answer: value,
                                 reactionTimeMs: Int((elapsed * 1000).rounded()), timedOut: timedOut))
        let before = config.premiseCount
        config = RRTEngine.next(config, results: results)
        // The site writes the adapted count back into the settings, so the
        // next run starts where this one is. The robot leaves them alone.
        if config.premiseCount != before, !autoplay {
            UserDefaults.standard.set(config.premiseCount, forKey: RRTKeys.premises)
        }
        phase = .feedback(index)
    }

    // MARK: Outcome

    /// saveRrtProgress + the summary's score: accuracy x settings weight.
    func outcome() -> ExerciseOutcome? {
        guard !results.isEmpty else { return nil }
        let correct = results.filter(\.correct).count
        let accuracy = Double(correct) / Double(results.count)
        let weight = RRTEngine.difficulty(config, results: results)
        let score = RRTEngine.weightedScore(accuracy: accuracy, difficulty: weight).rounded()
        let meanSpeed = (Double(results.map(\.reactionTimeMs).reduce(0, +)) / Double(results.count)).rounded()
        let weightText = weight.formatted(.number.precision(.fractionLength(2)))
        var sub = "Score is accuracy × settings weight (\(weightText))."
        if config.autoProgression {
            sub += " Next run starts at \(config.premiseCount) premises."
        }
        return ExerciseOutcome(
            headline: "\(correct) of \(results.count) correct",
            metricValue: "\(Int(score))",
            metricLabel: "score",
            score: score,
            higherIsBetter: true,
            level: "\(config.premiseCount) premises",
            correct: correct,
            incorrect: results.count - correct,
            accuracy: accuracy,
            avgSpeedMs: meanSpeed,
            completedTrials: results.count,
            sub: sub
        )
    }
}

// MARK: - In-play pieces

/// The site's .rrt-prompt: mode tag, premise count, the premises, the conclusion.
private struct RRTPromptCard: View {
    let trial: RRTTrial

    // clamp(1.12rem, 5.4vw, 1.7rem) is about 22pt on a phone; long 5-6
    // premise chains step down so they still fit without scrolling.
    private var statementSize: CGFloat { trial.premiseCount >= 5 ? 19 : 22 }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Eyebrow(trial.mode.title)
            Text("\(trial.premiseCount) premises")
                .font(.labBody)
                .foregroundStyle(.muted)
                .padding(.top, 8)

            heading("Premises")
                .padding(.top, 20)
            VStack(alignment: .leading, spacing: 12) {
                ForEach(Array(trial.premises.enumerated()), id: \.offset) { _, premise in
                    statement(premise)
                }
            }
            .padding(.top, 12)

            heading("Conclusion")
                .padding(.top, 28)
            statement(trial.conclusion)
                .padding(.top, 12)
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 22)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.card, in: .rect(cornerRadius: 16, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(.line, lineWidth: 1)
        }
        .accessibilityElement(children: .combine)
    }

    private func heading(_ text: String) -> some View {
        Text(text)
            .font(.system(size: 17, weight: .regular))
            .foregroundStyle(.muted)
    }

    private func statement(_ text: String) -> some View {
        Text(verbatim: text)
            .font(.system(size: statementSize, weight: .medium))
            .lineSpacing(4)
            .foregroundStyle(.ink)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// .rrt-timer-strip: a 10pt track whose ink fill drains over the trial.
private struct RRTTimerBar: View {
    let run: RRTRun

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30, paused: !run.isAsking)) { timeline in
            let fraction = run.timerFraction(at: timeline.date)
            GeometryReader { proxy in
                Capsule()
                    .fill(.raised)
                    .overlay(alignment: .leading) {
                        Capsule()
                            .fill(.ink)
                            .frame(width: max(0, proxy.size.width * fraction))
                    }
                    .overlay {
                        Capsule().strokeBorder(.line, lineWidth: 1)
                    }
            }
        }
        .frame(height: 10)
        .accessibilityHidden(true)
    }
}

/// .rrt-result-strip: one segment per trial, right or wrong as they land.
private struct RRTResultStrip: View {
    let results: [RRTResult]
    let total: Int
    let current: Int?

    var body: some View {
        let dense = total > 30
        HStack(spacing: dense ? 2 : 4) {
            ForEach(0..<total, id: \.self) { index in
                let style = segment(index)
                RoundedRectangle(cornerRadius: dense ? 2 : 3, style: .continuous)
                    .fill(style.fill)
                    .overlay {
                        RoundedRectangle(cornerRadius: dense ? 2 : 3, style: .continuous)
                            .strokeBorder(style.stroke, lineWidth: 1)
                    }
                    .frame(height: 8)
            }
        }
        .frame(maxWidth: 520)
        .frame(maxWidth: .infinity)
        .animation(.easeOut(duration: 0.2), value: results.count)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(results.filter(\.correct).count) right, \(results.filter { !$0.correct }.count) wrong, \(total - results.count) to go")
    }

    private func segment(_ index: Int) -> (fill: Color, stroke: Color) {
        if index < results.count {
            let tint = results[index].correct ? RRTPalette.good : RRTPalette.bad
            return (tint.opacity(0.18), tint)
        }
        if index == current { return (.cogniLine, .cogniMuted) }
        return (.cogniRaised, .cogniLine)
    }
}

enum RRTAnswerMark: Equatable {
    case idle, right, wrong, reveal, dim
}

/// The TRUE / FALSE buttons: outlined on the page colour, 16pt corners; after
/// an answer the tapped one turns green or red and the other steps back.
private struct RRTAnswerStyle: ButtonStyle {
    var mark: RRTAnswerMark

    func makeBody(configuration: Configuration) -> some View {
        let tint: Color? = switch mark {
        case .right, .reveal: RRTPalette.good
        case .wrong: RRTPalette.bad
        case .idle, .dim: nil
        }
        let fill: Color = switch mark {
        case .right, .wrong: (tint ?? .clear).opacity(0.16)
        case .idle: configuration.isPressed ? .cogniRaised : .clear
        case .reveal, .dim: .clear
        }
        configuration.label
            .font(.system(size: 20, weight: .semibold))
            .foregroundStyle(.ink)
            .frame(height: 64)
            .background {
                RoundedRectangle(cornerRadius: 16, style: .continuous).fill(fill)
            }
            .overlay {
                RoundedRectangle(cornerRadius: 16, style: .continuous)
                    .strokeBorder(tint ?? .cogniLine, lineWidth: tint == nil ? 1 : 1.5)
            }
            .contentShape(.rect(cornerRadius: 16, style: .continuous))
            .opacity(mark == .dim ? 0.45 : 1)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
            .animation(.easeOut(duration: 0.18), value: mark)
    }
}

/// Right / wrong tints: the site's --success / --error on dark, deeper
/// versions of the same hues on the light page.
enum RRTPalette {
    nonisolated private static func dynamic(light: (Int, Int, Int), dark: (Int, Int, Int)) -> Color {
        func ui(_ c: (Int, Int, Int)) -> UIColor {
            UIColor(red: CGFloat(c.0) / 255, green: CGFloat(c.1) / 255, blue: CGFloat(c.2) / 255, alpha: 1)
        }
        let lightColor = ui(light), darkColor = ui(dark)
        return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? darkColor : lightColor })
    }

    nonisolated static var good: Color { dynamic(light: (58, 122, 84), dark: (181, 205, 185)) }
    nonisolated static var bad: Color { dynamic(light: (176, 78, 64), dark: (214, 163, 155)) }
}
