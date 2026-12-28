import SwiftUI

// Grid Memory: port of the site's "gridmemory" mini (src/app/main.js). A 5×5
// board flashes level + 2 tiles for 800 ms + 280 ms per tile; tap them back in
// any order. A clear adds a level (one more tile), a wrong tile costs one of
// five lives, and the run ends when they are gone.
struct GridMemoryGame: ExerciseGame {
    let context: ExerciseContext
    @State private var game = GridMemoryEngine()

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Spatial memory",
        title: "Grid Memory",
        steps: [
            "A pattern of tiles lights up on the grid.",
            "When it fades, tap the tiles that were lit — in any order.",
            "Clear it and the pattern grows by one tile. Five misses end the run."
        ]
    )

    var body: some View {
        VStack(spacing: 22) {
            MiniKitBoard(size: GridMemoryEngine.size) { i in
                MiniKitTile(look: game.look(i), accessibilityName: MiniKitTile.name(i, size: GridMemoryEngine.size)) {
                    game.tap(i)
                }
            }
            MiniKitHint(text: game.hint)
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .sensoryFeedback(.impact(weight: .light), trigger: game.picked.count) { _, new in new > 0 }
        .sensoryFeedback(.success, trigger: game.clears)
        .sensoryFeedback(.error, trigger: game.misses)
        .task { await game.run(context) }
    }
}

@Observable
final class GridMemoryEngine {
    static let size = 5
    private static let cells = size * size

    private(set) var level = 1
    private(set) var lives = MiniKit.lives
    private(set) var pattern: Set<Int> = []
    private(set) var picked: Set<Int> = []
    private(set) var wrongTile: Int?
    private(set) var showing = false
    private(set) var hint = ""
    private(set) var clears = 0
    private(set) var misses = 0
    @ObservationIgnored private var accepting = false
    @ObservationIgnored private let inbox = MiniKitInbox<Bool>()

    func look(_ i: Int) -> MiniKitTile.Look {
        if wrongTile == i { return .wrong }
        if showing, pattern.contains(i) { return .lit }
        if picked.contains(i) { return .correct }
        return .idle
    }

    func tap(_ i: Int) {
        guard accepting, !picked.contains(i) else { return }
        if pattern.contains(i) {
            picked.insert(i)
            if picked.count == pattern.count {
                accepting = false
                inbox.send(true)
            }
        } else {
            wrongTile = i
            lives -= 1
            accepting = false
            inbox.send(false)
        }
    }

    func run(_ context: ExerciseContext) async {
        context.snapshot = { [weak self] in self?.outcome() }
        guard await MiniKit.pause(400) else { return }
        while true {
            let count = min(Self.cells - 1, level + 2)
            pattern = Set(MiniKit.distinctCells(count, of: Self.cells))
            picked = []
            wrongTile = nil
            showing = true
            hint = "Watch the pattern…"
            context.status = "Level \(level), \(MiniKit.standing(lives: lives, done: clears + misses, of: context.trials))"
            guard await MiniKit.pause(800 + count * 280) else { return }

            showing = false
            accepting = true
            hint = "Your turn — tap the tiles."
            if context.autoplay { await autoplayRound() }
            guard let cleared = await inbox.next() else { return }

            if cleared {
                clears += 1
                level += 1
                guard await MiniKit.pause(600) else { return }
                if MiniKit.isOver(lives: lives, done: clears + misses, of: context.trials) {
                    context.finish(outcome())
                    return
                }
            } else {
                misses += 1
                context.status = "Level \(level), \(MiniKit.standing(lives: lives, done: clears + misses, of: context.trials))"
                if MiniKit.isOver(lives: lives, done: clears + misses, of: context.trials) {
                    guard await MiniKit.pause(700) else { return }
                    context.finish(outcome())
                    return
                }
                guard await MiniKit.pause(850) else { return }
            }
        }
    }

    private func outcome() -> ExerciseOutcome {
        let correct = level - 1
        let incorrect = misses
        return ExerciseOutcome(
            headline: level >= 6 ? "Sharp memory!" : "Session complete",
            metricValue: "Level \(level)",
            metricLabel: "reached",
            score: Double(level),
            correct: correct,
            incorrect: incorrect,
            accuracy: Double(correct) / Double(max(1, correct + incorrect)),
            completedTrials: correct + incorrect
        )
    }

    /// Debug robot: taps the pattern back at a brisk pace and slips more often
    /// as the pattern grows, so a run ends in about half a minute.
    private func autoplayRound() async {
        let slip = Double.random(in: 0..<1) < min(0.9, 0.3 + 0.08 * Double(level - 1))
        let targets = pattern.shuffled()
        let slipAt = slip ? Int.random(in: 0..<targets.count) : -1
        for (k, tile) in targets.enumerated() {
            guard await MiniKit.pause(240) else { return }
            if k == slipAt, let miss = (0..<Self.cells).filter({ !pattern.contains($0) }).randomElement() {
                tap(miss)
                return
            }
            tap(tile)
        }
    }
}
