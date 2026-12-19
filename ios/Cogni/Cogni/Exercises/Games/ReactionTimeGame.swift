import SwiftUI

// Reaction Time: port of the site's "reaction" mini (src/app/main.js). 25
// trials: the field is red for 1.2–4 s, turns green, and the tap is timed. A
// tap on red is a false start: the field turns amber and the next tap re-runs
// the trial. The result is the average of the 25 times (lower is better).
//
// Timed from touch-down with ContinuousClock. The site times the click, which
// lands on release, so the app's numbers read a little faster.
struct ReactionTimeGame: ExerciseGame {
    let context: ExerciseContext
    @State private var game = ReactionTimeEngine()
    @State private var touching = false

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Processing speed",
        title: "Reaction Time",
        steps: [
            "The screen starts red — wait for it.",
            "The instant it turns green, tap as fast as you can.",
            "Tap too early and the trial restarts. 25 trials, then your average."
        ]
    )

    var body: some View {
        RoundedRectangle(cornerRadius: 16, style: .continuous)
            .fill(fill)
            .overlay { label }
            .contentShape(.rect(cornerRadius: 16, style: .continuous))
            // Touch-down, not release: the instant the finger lands counts.
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { _ in
                        let now = ContinuousClock.now
                        guard !touching else { return }
                        touching = true
                        game.press(at: now)
                    }
                    .onEnded { _ in touching = false }
            )
            .accessibilityElement()
            .accessibilityAddTraits(.isButton)
            .accessibilityLabel(accessibilityText)
            .accessibilityAction { game.press(at: .now) }
            .padding(.horizontal, 20)
            .padding(.top, 8)
            .padding(.bottom, 24)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .sensoryFeedback(.impact(weight: .medium), trigger: game.times.count)
            .sensoryFeedback(.warning, trigger: game.falseStarts)
            .task { await game.run(context) }
    }

    private var fill: Color {
        switch game.field {
        case .waiting: MiniKitColor.bad
        case .go: MiniKitColor.good
        case .early: MiniKitColor.warn
        case .result: .cogniCard
        }
    }

    @ViewBuilder
    private var label: some View {
        switch game.field {
        case .waiting:
            Text("Wait for green…")
                .font(.system(size: 24, weight: .medium))
                .foregroundStyle(.white)
        case .go:
            Text("Tap!")
                .font(.system(size: 40, weight: .semibold))
                .foregroundStyle(.white)
        case .early:
            VStack(spacing: 6) {
                Text("Too soon")
                    .font(.system(size: 28, weight: .semibold))
                Text("Tap to retry")
                    .font(.system(size: 17, weight: .medium))
                    .opacity(0.75)
            }
            .foregroundStyle(Color.labInk)
        case .result(let ms):
            VStack(spacing: 4) {
                Text("\(ms) ms")
                    .font(.labNumber)
                    .monospacedDigit()
                    .foregroundStyle(.ink)
                Text("reaction")
                    .font(.labSmall)
                    .foregroundStyle(.muted)
            }
        }
    }

    private var accessibilityText: String {
        switch game.field {
        case .waiting: "Red. Wait for green."
        case .go: "Green. Tap now."
        case .early: "Too soon. Tap to retry."
        case .result(let ms): "\(ms) milliseconds"
        }
    }
}

@Observable
final class ReactionTimeEngine {
    enum Field: Equatable { case waiting, go, early, result(Int) }

    static let trials = 25

    private(set) var field = Field.waiting
    private(set) var times: [Int] = []
    private(set) var falseStarts = 0
    @ObservationIgnored private var greenAt: ContinuousClock.Instant?
    @ObservationIgnored private var rearming = false
    @ObservationIgnored private let inbox = MiniKitInbox<Bool>()

    func press(at instant: ContinuousClock.Instant) {
        switch field {
        case .waiting:
            field = .early
            falseStarts += 1
        case .early:
            guard !rearming else { return }
            rearming = true
            inbox.send(false)
        case .go:
            guard let greenAt else { return }
            let ms = Int(((instant - greenAt) / .milliseconds(1)).rounded())
            self.greenAt = nil
            times.append(ms)
            field = .result(ms)
            inbox.send(true)
        case .result:
            break
        }
    }

    func run(_ context: ExerciseContext) async {
        context.snapshot = { [weak self] in self?.outcome() }
        let clock = ContinuousClock()
        while times.count < Self.trials {
            field = .waiting
            rearming = false
            context.status = "Trial \(times.count + 1) of \(Self.trials)"
            context.progress = Double(times.count) / Double(Self.trials)

            let delay = context.autoplay ? Int.random(in: 450...1000) : 1200 + Int.random(in: 0...2800)
            let deadline = clock.now + .milliseconds(delay)
            let robotFalseStart: ContinuousClock.Instant? = context.autoplay && Double.random(in: 0..<1) < 0.08
                ? clock.now + .milliseconds(delay / 2) : nil
            // Wait in short steps so a false start shows and ends the wait at once.
            while field == .waiting, clock.now < deadline {
                guard await MiniKit.pause(until: min(deadline, clock.now + .milliseconds(15))) else { return }
                if let robotFalseStart, clock.now >= robotFalseStart, field == .waiting {
                    press(at: clock.now)
                }
            }

            if field == .early {
                if context.autoplay {
                    guard await MiniKit.pause(600) else { return }
                    press(at: clock.now)
                }
                guard await inbox.next() != nil else { return }
                continue
            }

            field = .go
            greenAt = clock.now
            if context.autoplay {
                guard await MiniKit.pause(Int.random(in: 215...390)) else { return }
                press(at: clock.now)
            }
            guard await inbox.next() != nil else { return }
            context.progress = Double(times.count) / Double(Self.trials)
            guard await MiniKit.pause(context.autoplay ? 350 : 900) else { return }
        }
        if let outcome = outcome() { context.finish(outcome) }
    }

    private func outcome() -> ExerciseOutcome? {
        guard !times.isEmpty else { return nil }
        let avg = Int((Double(times.reduce(0, +)) / Double(times.count)).rounded())
        return ExerciseOutcome(
            headline: avg < 300 ? "Lightning fast!" : "Session complete",
            metricValue: "\(avg) ms",
            metricLabel: "average reaction",
            score: Double(avg),
            higherIsBetter: false,
            correct: times.count,
            incorrect: 0,
            accuracy: 1,
            avgSpeedMs: Double(avg),
            completedTrials: times.count,
            sub: "Trials: \(times.map(String.init).joined(separator: ", ")) ms"
        )
    }
}
