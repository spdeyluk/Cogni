import SwiftUI

// Word Memory: port of the site's "verbal" mini (src/app/main.js). Words come
// one at a time from a shuffled pool: a fresh one 55% of the time (while any
// are left), otherwise a repeat of one already shown. Say SEEN or NEW; right
// scores a point, wrong costs one of five lives, and the run ends when they
// are gone. The result is the number of words judged right.
struct WordMemoryGame: ExerciseGame {
    let context: ExerciseContext
    @State private var game = WordMemoryEngine()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Verbal memory",
        title: "Word Memory",
        steps: [
            "A word appears — decide whether you've already seen it this session.",
            "Tap SEEN if it's a repeat, NEW if it's the first time.",
            "The word list keeps growing. Five mistakes end the run."
        ]
    )

    var body: some View {
        VStack(spacing: 22) {
            word
            HStack(spacing: 14) {
                answerButton(seen: true)
                answerButton(seen: false)
            }
            .frame(maxWidth: 340)
            MiniKitHint(text: game.feedback, tint: feedbackTint, emphasized: true)
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .sensoryFeedback(.success, trigger: game.rights)
        .sensoryFeedback(.error, trigger: game.misses)
        .task { await game.run(context) }
    }

    // Each prompt pops in, so a repeated word reads as a new question; a right
    // answer pulses, a wrong one shakes (the site's mini-pop / pulse / shake).
    private var word: some View {
        let still = reduceMotion
        return ZStack {
            Text(game.word)
                .font(.system(size: 46, weight: .regular))
                .foregroundStyle(wordTint)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
                .id(game.trial)
                .transition(.asymmetric(
                    insertion: still ? .opacity : .scale(scale: 0.9).combined(with: .opacity),
                    removal: .identity))
        }
        .frame(height: 64)
        .frame(maxWidth: .infinity)
        .animation(.easeOut(duration: 0.24), value: game.trial)
        .animation(.easeOut(duration: 0.15), value: game.verdict)
        .keyframeAnimator(initialValue: 1.0, trigger: game.rights) { content, scale in
            content.scaleEffect(still ? 1 : scale)
        } keyframes: { _ in
            KeyframeTrack {
                CubicKeyframe(1.08, duration: 0.16)
                CubicKeyframe(1.0, duration: 0.24)
            }
        }
        .keyframeAnimator(initialValue: 0.0, trigger: game.misses) { content, x in
            content.offset(x: still ? 0 : x)
        } keyframes: { _ in
            KeyframeTrack {
                LinearKeyframe(-8, duration: 0.08)
                LinearKeyframe(8, duration: 0.08)
                LinearKeyframe(-5, duration: 0.08)
                LinearKeyframe(5, duration: 0.08)
                LinearKeyframe(0, duration: 0.1)
            }
        }
        .accessibilityAddTraits(.updatesFrequently)
    }

    private func answerButton(seen: Bool) -> some View {
        let picked = game.picked == seen
        let fill: Color = switch (picked, game.verdict) {
        case (true, .right): MiniKitColor.good
        case (true, .wrong): MiniKitColor.bad
        default: .cogniRaised
        }
        return Button { game.answer(seen: seen) } label: {
            Text(seen ? "SEEN" : "NEW")
                .font(.system(size: 15, weight: .semibold))
                .kerning(1.4)
                .foregroundStyle(picked && game.verdict != nil ? Color.white : Color.cogniInk)
                .frame(maxWidth: .infinity)
                .frame(height: 58)
                .background(fill, in: .rect(cornerRadius: 10, style: .continuous))
                .contentShape(.rect(cornerRadius: 10, style: .continuous))
                .animation(.easeOut(duration: 0.12), value: fill)
        }
        .buttonStyle(MiniKitPressStyle(scale: 0.97))
        .accessibilityLabel(seen ? "Seen" : "New")
    }

    private var wordTint: Color {
        switch game.verdict {
        case .right: MiniKitColor.goodText
        case .wrong: MiniKitColor.badText
        case nil: .cogniInk
        }
    }

    private var feedbackTint: Color {
        game.verdict == .wrong ? MiniKitColor.badText : MiniKitColor.goodText
    }
}

@Observable
final class WordMemoryEngine {
    enum Verdict { case right, wrong }

    private(set) var word = ""
    /// Bumps for every prompt, repeats included.
    private(set) var trial = 0
    private(set) var score = 0
    private(set) var lives = MiniKit.lives
    /// The answer given to the current word: true = SEEN.
    private(set) var picked: Bool?
    private(set) var verdict: Verdict?
    private(set) var feedback = ""
    private(set) var rights = 0
    private(set) var misses = 0
    @ObservationIgnored private var available = WordMemoryPool.words.shuffled()
    @ObservationIgnored private var seen: [String] = []
    @ObservationIgnored private var seenSet: Set<String> = []
    @ObservationIgnored private var isSeen = false
    @ObservationIgnored private var accepting = false
    @ObservationIgnored private let inbox = MiniKitInbox<Verdict>()

    func answer(seen saidSeen: Bool) {
        guard accepting else { return }
        accepting = false
        if !isSeen, !seenSet.contains(word) {
            seen.append(word)
            seenSet.insert(word)
        }
        picked = saidSeen
        if saidSeen == isSeen {
            score += 1
            rights += 1
            verdict = .right
            feedback = "Correct"
        } else {
            lives -= 1
            misses += 1
            verdict = .wrong
            feedback = isSeen ? "You'd seen this word" : "This was a new word"
        }
        inbox.send(verdict!)
    }

    func run(_ context: ExerciseContext) async {
        context.snapshot = { [weak self] in self?.outcome() }
        while true {
            nextWord()
            context.status = status(context)
            accepting = true
            if context.autoplay { await autoplayAnswer() }
            guard let result = await inbox.next() else { return }
            context.status = status(context)
            if result == .right {
                guard await MiniKit.pause(480) else { return }
                if MiniKit.isOver(lives: lives, done: trial, of: context.trials) {
                    context.finish(outcome())
                    return
                }
            } else {
                if MiniKit.isOver(lives: lives, done: trial, of: context.trials) {
                    guard await MiniKit.pause(750) else { return }
                    context.finish(outcome())
                    return
                }
                guard await MiniKit.pause(850) else { return }
            }
        }
    }

    private func status(_ context: ExerciseContext) -> String {
        "Score \(score), \(MiniKit.standing(lives: lives, done: rights + misses, of: context.trials))"
    }

    private func nextWord() {
        let canNew = !available.isEmpty
        let canSeen = !seen.isEmpty
        if canNew, !canSeen || Double.random(in: 0..<1) < 0.55 {
            word = available.removeLast()
            isSeen = false
        } else {
            word = seen.randomElement() ?? word
            isSeen = true
        }
        picked = nil
        verdict = nil
        feedback = ""
        trial += 1
    }

    private func outcome() -> ExerciseOutcome {
        let incorrect = misses
        return ExerciseOutcome(
            headline: score >= 20 ? "Great memory!" : "Session complete",
            metricValue: "\(score)",
            metricLabel: "words correct",
            score: Double(score),
            correct: score,
            incorrect: incorrect,
            accuracy: Double(score) / Double(max(1, score + incorrect)),
            completedTrials: score + incorrect
        )
    }

    /// Debug robot: answers at a reading pace and is right about four times in five.
    private func autoplayAnswer() async {
        guard await MiniKit.pause(Int.random(in: 480...760)) else { return }
        let right = Double.random(in: 0..<1) < 0.8
        answer(seen: right ? isSeen : !isSeen)
    }
}

/// The site's `miniWordPool`, copied word for word (239 words). Big enough
/// that a strong run cannot drain it: once the unseen words run out every
/// remaining trial would be SEEN, which is trivially gameable.
enum WordMemoryPool {
    static let words: [String] = [
        "river", "candle", "planet", "garden", "pencil", "silver", "market", "window", "forest", "castle",
        "bridge", "pocket", "lemon", "shadow", "anchor", "velvet", "meadow", "copper", "ribbon", "harbor",
        "cactus", "pillow", "signal", "walnut", "puzzle", "marble", "cabin", "orbit", "thread", "glacier",
        "ember", "quartz", "saddle", "tunnel", "beacon", "cricket", "lantern", "pebble", "compass", "maple",
        "canyon", "feather", "kettle", "meteor", "nectar", "prairie", "raven", "sable", "timber", "violet",
        "willow", "zephyr", "acorn", "basket", "clover", "dagger", "engine", "fabric", "gravel", "hollow",
        "iceberg", "jasmine", "kernel", "ladder", "magnet", "nutmeg", "oyster", "parcel", "quiver", "rocket",
        "sandal", "tavern", "umbrella", "vessel", "wagon", "yarn", "zebra", "almond", "bamboo", "cavern",
        "domino", "eagle", "falcon", "gallery", "hammer", "island", "jacket", "kayak", "lagoon", "mantle",
        "needle", "oasis", "parlor", "quarry", "ripple", "satchel", "temple", "valley", "whistle", "yogurt",
        "abbey", "blossom", "cinder", "drifter", "echo", "fossil", "granite", "hazel", "indigo", "jungle",
        "kitten", "lattice", "mosaic", "nozzle", "otter", "petal", "quilt", "rooster", "silo", "trellis",
        "urchin", "vulture", "wharf", "yeoman", "anvil", "bugle", "cobalt", "dune", "elm", "fennel",
        "gable", "heron", "ivory", "jade", "knoll", "lilac", "moth", "nectarine", "opal", "pewter",
        "quail", "reef", "sparrow", "thistle", "umber", "vine", "walrus", "yew", "acre", "bison",
        "crater", "dahlia", "eddy", "fjord", "grotto", "hedge", "inlet", "juniper", "kelp", "lichen",
        "mesa", "nomad", "orchard", "plume", "quiche", "rapids", "sage", "tundra", "urn", "vapor",
        "wicker", "yucca", "amber", "bramble", "cedar", "delta", "ferry", "gorge", "heather", "iris",
        "jetty", "knapsack", "lodge", "marsh", "nest", "oar", "quartzite", "ridge", "summit", "terrace",
        "uplands", "vault", "willowherb", "yard", "alcove", "barley", "cistern", "dogwood", "elder", "fern",
        "glade", "harbour", "inkwell", "jar", "kiln", "loft", "mill", "nook", "orchid", "pantry",
        "quill", "rafter", "stable", "turret", "upland", "vestry", "warren", "yeast", "anthem", "brooch",
        "chisel", "drum", "easel", "flute", "goblet", "harp", "icon", "jug", "kazoo", "lyre",
        "mandolin", "oboe", "piano", "quintet", "rattle", "sitar", "tuba", "ukulele", "viola"
    ]
}
