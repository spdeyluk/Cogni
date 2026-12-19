import SwiftUI
import Observation

// Patience: port of the site's "patience" mini-game (src/app/main.js,
// miniGames.patience). A slow vigilance and impulse-control session: hold one
// word for 4.2 s, then calm words drift by (2.2 s on screen, 1.3 s apart).
// After at least five others, each word has a 15% chance of being yours;
// press only then. Scored on words caught, with early presses counted against.
struct PatienceGame: ExerciseGame {
    let context: ExerciseContext
    @State private var run = PatienceRun()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Focus & impulse control",
        title: "Patience",
        steps: [
            "You're given one word to hold in mind — memorise it.",
            "Then words drift by slowly, one at a time. Most are not yours.",
            "When your word reappears — and only then — press the button.",
            "A long, calm session. The reward is patience: catch your word, and don't twitch at the rest."
        ]
    )

    static func setup(begin: @escaping () -> Void) -> AnyView? {
        AnyView(PatienceSetupView(begin: begin))
    }

    var body: some View {
        VStack(spacing: 0) {
            Spacer()
            wordSlot
            Spacer()
            pressButton
                .padding(.horizontal, 20)
                .padding(.bottom, 28)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task { await run.play(context) }
        .task { await run.keepStatus(context) }
        .task(id: run.flashTick) {
            // A flash holds a moment, then the button settles back.
            guard run.flash != nil, await PatienceRun.pause(900) else { return }
            run.clearFlash()
        }
        .sensoryFeedback(trigger: run.flashTick) { _, _ in
            switch run.flash {
            case .hit: .success
            case .early: .warning
            case nil: nil
            }
        }
    }

    // MARK: Word

    private var wordSlot: some View {
        Text(run.word)
            .font(.system(size: 46, weight: .regular))
            .kerning(-0.9)
            .foregroundStyle(run.wordIsTarget ? Color.cogniAccent : Color.cogniInk)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .opacity(run.wordPhase == .shown ? 1 : 0)
            .offset(y: reduceMotion ? 0 : run.wordPhase.offset)
            .frame(height: 110)
            .padding(.horizontal, 24)
            .accessibilityLabel(run.wordPhase == .shown ? run.word : "")
    }

    // MARK: Press

    private var pressButton: some View {
        let look = pressLook
        let still = reduceMotion
        return Button { run.press() } label: {
            Text(run.isReminder ? "Hold it in mind…" : "I see it")
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(look.text)
                .frame(maxWidth: .infinity, minHeight: 64)
                .background(look.fill, in: .rect(cornerRadius: 16, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 16, style: .continuous)
                        .strokeBorder(look.stroke, lineWidth: 1.5)
                }
                .contentShape(.rect(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(PatiencePressStyle())
        .disabled(run.isReminder)
        .opacity(run.isReminder ? 0.5 : 1)
        .frame(maxWidth: 440)
        .keyframeAnimator(initialValue: PatienceMotion(), trigger: run.flashTick) { content, motion in
            content
                .scaleEffect(still ? 1 : motion.scale)
                .offset(x: still ? 0 : motion.shake)
        } keyframes: { _ in
            // The site's patience-pulse (hit) or patience-nudge (early press).
            let early = run.flash == .early
            KeyframeTrack(\.shake) {
                LinearKeyframe(early ? -4 : 0, duration: 0.1)
                LinearKeyframe(early ? 4 : 0, duration: 0.2)
                LinearKeyframe(0, duration: 0.1)
            }
            KeyframeTrack(\.scale) {
                CubicKeyframe(early ? 1 : 1.04, duration: 0.2)
                CubicKeyframe(1, duration: 0.3)
            }
        }
        .animation(.easeOut(duration: 0.3), value: run.flash)
    }

    private var pressLook: (fill: Color, stroke: Color, text: Color) {
        switch run.flash {
        case .hit: (Color.patienceHit.opacity(0.16), .patienceHit, .patienceHit)
        case .early: (Color.cogniCard, .patienceEarly, .patienceEarly)
        case nil: (Color.cogniCard, .clear, .cogniInk)
        }
    }
}

struct PatienceMotion {
    var scale: Double = 1
    var shake: Double = 0
}

struct PatiencePressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

private extension Color {
    static var patienceHit: Color { patiencePair(light: (14, 140, 92), dark: (24, 184, 123)) }    // #18B87B
    static var patienceEarly: Color { patiencePair(light: (180, 120, 20), dark: (245, 185, 66)) } // #F5B942

    nonisolated static func patiencePair(light: (Int, Int, Int), dark: (Int, Int, Int)) -> Color {
        Color(uiColor: UIColor { trait in
            let c = trait.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(c.0) / 255, green: CGFloat(c.1) / 255, blue: CGFloat(c.2) / 255, alpha: 1)
        })
    }
}

// MARK: - Setup

/// Session length, asked before every run like the site's duration picker.
struct PatienceSetupView: View {
    var begin: () -> Void
    @AppStorage(PatienceRun.minutesKey) private var minutes = 20

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                VStack(alignment: .leading, spacing: 10) {
                    Eyebrow("Session length")
                    Text("Patience")
                        .font(.labHero)
                        .foregroundStyle(.ink)
                    Text("A slow, calm session. Hold your word, wait for it to return, and only then press.")
                        .font(.labBody)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    ForEach(PatienceRun.durations, id: \.self) { option in
                        card(option)
                    }
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom) {
            Button(action: begin) { Text("Start").frame(maxWidth: .infinity) }
                .buttonStyle(.cogniPill)
                .padding(.horizontal, 20)
                .padding(.bottom, 12)
                .background(Color.cogniScreen)
        }
        .sensoryFeedback(.selection, trigger: minutes)
        .onAppear {
            if !PatienceRun.durations.contains(minutes) { minutes = 20 }
        }
    }

    private func card(_ option: Int) -> some View {
        let on = minutes == option
        return Button { minutes = option } label: {
            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .firstTextBaseline) {
                    Text("\(option)")
                        .font(.system(size: 30, weight: .regular))
                        .monospacedDigit()
                    Spacer()
                    Image(systemName: on ? "checkmark.circle.fill" : "circle")
                        .font(.system(size: 18, weight: .regular))
                        .foregroundStyle(on ? Color.cogniOnAccent : Color.cogniFaint)
                }
                Text("minutes")
                    .font(.labSmall)
                    .foregroundStyle(on ? Color.cogniOnAccent.opacity(0.75) : Color.cogniMuted)
            }
            .foregroundStyle(on ? Color.cogniOnAccent : Color.cogniInk)
            .padding(.horizontal, 18)
            .padding(.vertical, 16)
            .background(on ? Color.cogniAccent : Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
            .contentShape(.rect(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
        .animation(.easeOut(duration: 0.15), value: on)
        .accessibilityLabel("\(option) minutes")
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - The run

@Observable
final class PatienceRun {
    nonisolated static let minutesKey = "ex.patience.minutes"
    static let durations = [15, 20, 25, 30]

    /// Plain, concrete, calm words: easy to read at a glance and hold in mind.
    static let words = [
        "river", "stone", "candle", "meadow", "harbor", "lantern", "willow", "pebble",
        "cloud", "ember", "acorn", "feather", "cabin", "orchard", "anchor", "cotton",
        "maple", "kettle", "garden", "pillow", "marble", "beacon", "cedar", "petal",
        "clover", "hollow", "sparrow", "birch", "linen", "compass", "harvest", "meadow",
        "thunder", "amber", "ivory", "velvet", "coral", "quartz", "copper", "willow",
        "island", "meadow", "lantern", "pinecone", "seashell", "driftwood", "moss", "fern",
        "brook", "boulder", "canyon", "dune", "glacier", "prairie", "summit", "valley",
        "bison", "otter", "heron", "badger", "falcon", "beaver", "lizard", "minnow",
        "biscuit", "walnut", "honey", "cinnamon", "pepper", "barley", "clover", "basil",
        "mitten", "satchel", "kettle", "teapot", "saucer", "ladle", "thimble", "spindle",
        "attic", "cellar", "porch", "hearth", "cottage", "meadow", "windmill", "bridge",
        "comet", "planet", "meteor", "eclipse", "aurora", "twilight", "horizon", "dawn"
    ]

    /// The site's timings, and a compressed set for `-autoplay 1` (about 25 s).
    struct Pace {
        var durationMs: Int
        var reminderMs = 4200
        var showMs = 2200
        var restMs = 1300
        var targetMinGap = 5
        var targetChance = 0.15
    }

    enum WordPhase: Equatable {
        case below, shown, above
        var offset: CGFloat {
            switch self {
            case .below: 7
            case .shown: 0
            case .above: -7
            }
        }
    }

    enum Flash: Equatable { case hit, early }

    private(set) var word = ""
    private(set) var wordPhase = WordPhase.below
    /// The hold-it-in-mind opening: button off, status "Remember this word".
    private(set) var isReminder = true
    /// The word on screen is the reminder (drawn in the accent until it fades).
    private(set) var wordIsTarget = true
    private(set) var flash: Flash?
    private(set) var flashTick = 0

    @ObservationIgnored private var target = ""
    @ObservationIgnored private var minutes = 20
    @ObservationIgnored private var stimuli = 0
    @ObservationIgnored private var targets = 0
    @ObservationIgnored private var hits = 0
    @ObservationIgnored private var misses = 0
    @ObservationIgnored private var falseAlarms = 0
    @ObservationIgnored private var currentIsTarget = false
    @ObservationIgnored private var active = false
    @ObservationIgnored private var responded = false
    @ObservationIgnored private var started = ContinuousClock.now
    @ObservationIgnored private var duration = Duration.seconds(20 * 60)

    // MARK: Input

    func press() {
        guard active, !responded else { return } // one decision per word; the quiet gaps don't count
        responded = true
        if currentIsTarget {
            hits += 1
            show(.hit)
        } else {
            falseAlarms += 1
            show(.early)
        }
    }

    private func show(_ kind: Flash) {
        flash = kind
        flashTick += 1
    }

    func clearFlash() { flash = nil }

    private func setPhase(_ phase: WordPhase, animated: Bool = true) {
        if animated {
            withAnimation(.easeInOut(duration: 0.6)) { wordPhase = phase }
        } else {
            wordPhase = phase
        }
    }

    // MARK: Flow

    func play(_ context: ExerciseContext) async {
        let stored = UserDefaults.standard.integer(forKey: Self.minutesKey)
        minutes = max(1, context.minutes ?? (Self.durations.contains(stored) ? stored : 20))
        let pace = context.autoplay
            ? Pace(durationMs: 24_000, reminderMs: 2400, showMs: 1500, restMs: 700, targetMinGap: 2, targetChance: 0.4)
            : Pace(durationMs: minutes * 60_000)
        duration = .milliseconds(pace.durationMs)
        started = .now

        var bank: [String] = []
        for w in Self.words where !bank.contains(w) { bank.append(w) }
        target = bank.randomElement() ?? "river"
        let distractors = bank.filter { $0 != target }
        context.snapshot = { [weak self] in self?.outcome() }

        // The word to hold, first, in the accent colour.
        isReminder = true
        wordIsTarget = true
        word = target
        guard await Self.pause(30) else { return }
        setPhase(.shown)
        guard await Self.pause(pace.reminderMs) else { return }
        isReminder = false
        setPhase(.above)
        guard await Self.pause(600) else { return }
        wordIsTarget = false

        var sinceTarget = 0
        while timeLeft > .zero {
            let isTarget = sinceTarget >= pace.targetMinGap && Double.random(in: 0..<1) < pace.targetChance
            word = isTarget ? target : (distractors.randomElement() ?? "")
            currentIsTarget = isTarget
            responded = false
            stimuli += 1
            if isTarget { targets += 1; sinceTarget = 0 } else { sinceTarget += 1 }
            setPhase(.below, animated: false)
            guard await Self.pause(30) else { return }
            setPhase(.shown)
            active = true

            if context.autoplay {
                guard await robot(showMs: pace.showMs) else { return }
            } else {
                guard await Self.pause(pace.showMs) else { return }
            }

            active = false
            if currentIsTarget && !responded { misses += 1 }
            setPhase(.above)
            guard await Self.pause(pace.restMs) else { return }
        }
        context.finish(outcome())
    }

    /// Keeps the top bar's "mm:ss left · n caught" and the progress line live.
    func keepStatus(_ context: ExerciseContext) async {
        while !Task.isCancelled {
            if isReminder {
                context.status = "Remember this word"
            } else {
                let s = Int((Double(timeLeft.components.seconds) + Double(timeLeft.components.attoseconds) / 1e18).rounded())
                context.status = String(format: "%02d:%02d left · %d caught", s / 60, s % 60, hits)
            }
            let total = Double(duration.components.seconds) + Double(duration.components.attoseconds) / 1e18
            let elapsed = ContinuousClock.now - started
            let done = Double(elapsed.components.seconds) + Double(elapsed.components.attoseconds) / 1e18
            context.progress = total > 0 ? min(1, done / total) : nil
            guard await Self.pause(250) else { return }
        }
    }

    private var timeLeft: Duration {
        max(.zero, duration - (ContinuousClock.now - started))
    }

    /// `-autoplay 1`: catches most targets after a human-ish pause, twitches now and then.
    private func robot(showMs: Int) async -> Bool {
        let press = currentIsTarget ? Double.random(in: 0..<1) < 0.85 : Double.random(in: 0..<1) < 0.06
        guard press else { return await Self.pause(showMs) }
        let delay = Int.random(in: 450...800)
        guard await Self.pause(delay) else { return false }
        self.press()
        return await Self.pause(max(0, showMs - delay))
    }

    func outcome() -> ExerciseOutcome {
        let detection = targets > 0 ? Double(hits) / Double(targets) : 1
        let headline = falseAlarms == 0 && misses == 0 && targets > 0 ? "Unshakeable"
            : falseAlarms == 0 ? "Calm and steady"
            : falseAlarms <= 2 ? "Nicely held"
            : "A little jumpy"
        let accuracy = targets > 0 ? detection : (falseAlarms == 0 ? 1 : 0)
        return ExerciseOutcome(
            headline: headline,
            metricValue: "\(hits)/\(targets)",
            metricLabel: "caught",
            score: accuracy,
            correct: hits,
            incorrect: misses + falseAlarms,
            accuracy: accuracy,
            completedTrials: stimuli,
            sub: "\(falseAlarms) early press\(falseAlarms == 1 ? "" : "es") · your word was “\(target)”."
        )
    }

    /// Sleeps; false once the view has gone (the task was cancelled).
    static func pause(_ ms: Int) async -> Bool {
        do { try await Task.sleep(for: .milliseconds(ms)) } catch { return false }
        return !Task.isCancelled
    }
}
