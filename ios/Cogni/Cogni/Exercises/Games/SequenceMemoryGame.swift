import SwiftUI

// Sequence Memory: port of the site's "seqrecall" mini (src/app/main.js).
// level + 2 numbered squares on a 5×5 board; tap them in order from 1. The
// first correct tap hides the other numbers, so the rest is recalled from
// memory. A full sequence adds a level, a wrong square costs one of five
// lives, and the run ends when they are gone.
struct SequenceMemoryGame: ExerciseGame {
    let context: ExerciseContext
    @State private var game = SequenceMemoryEngine()

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Spatial memory",
        title: "Sequence Memory",
        steps: [
            "Numbers appear in squares across the board.",
            "Tap the squares in order, starting from 1.",
            "After your first tap the numbers vanish — recall their spots from memory. It grows each level."
        ]
    )

    var body: some View {
        VStack(spacing: 22) {
            MiniKitBoard(size: SequenceMemoryEngine.size) { i in
                let tile = game.tile(i)
                MiniKitTile(look: tile.look, label: tile.label,
                            accessibilityName: MiniKitTile.name(i, size: SequenceMemoryEngine.size)) {
                    game.tap(i)
                }
            }
            MiniKitHint(text: "Tap the squares in order — 1, 2, 3…")
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .sensoryFeedback(.impact(weight: .light), trigger: game.next) { _, new in new > 0 }
        .sensoryFeedback(.success, trigger: game.clears)
        .sensoryFeedback(.error, trigger: game.misses)
        .task { await game.run(context) }
    }
}

@Observable
final class SequenceMemoryEngine {
    static let size = 5
    private static let cells = size * size

    private(set) var level = 1
    private(set) var lives = MiniKit.lives
    /// Board cells in the order they must be tapped.
    private(set) var order: [Int] = []
    /// How many of `order` have been tapped.
    private(set) var next = 0
    private(set) var numbersShown = true
    private(set) var wrongTile: Int?
    private(set) var clears = 0
    private(set) var misses = 0
    @ObservationIgnored private var accepting = false
    @ObservationIgnored private let inbox = MiniKitInbox<Bool>()

    func tile(_ i: Int) -> (look: MiniKitTile.Look, label: String?) {
        if wrongTile == i { return (.wrong, nil) }
        guard let position = order.firstIndex(of: i) else { return (.idle, nil) }
        if position < next { return (.correct, "\(position + 1)") }
        // The site keeps a faint border on the hidden squares after the first
        // tap, which gives their spots away; here they go fully blank.
        return numbersShown ? (.marked, "\(position + 1)") : (.idle, nil)
    }

    func tap(_ i: Int) {
        guard accepting, next < order.count else { return }
        if i == order[next] {
            // First tap hides the rest: recall the positions from memory.
            numbersShown = false
            next += 1
            if next == order.count {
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
        while true {
            let count = min(Self.cells, level + 2)
            order = MiniKit.distinctCells(count, of: Self.cells)
            next = 0
            wrongTile = nil
            numbersShown = true
            accepting = true
            context.status = "Level \(level), \(MiniKit.standing(lives: lives, done: clears + misses, of: context.trials))"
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
            headline: level >= 6 ? "Great recall!" : "Session complete",
            metricValue: "Level \(level)",
            metricLabel: "reached",
            score: Double(level),
            correct: correct,
            incorrect: incorrect,
            accuracy: Double(correct) / Double(max(1, correct + incorrect)),
            completedTrials: correct + incorrect
        )
    }

    /// Debug robot: reads the board, taps in order, and loses its place more
    /// often as the sequence grows.
    private func autoplayRound() async {
        guard await MiniKit.pause(700 + order.count * 90) else { return }
        let slip = Double.random(in: 0..<1) < min(0.9, 0.3 + 0.08 * Double(level - 1))
        let slipAt = slip ? Int.random(in: 1...max(1, order.count - 1)) : -1
        for (k, tile) in order.enumerated() {
            if k > 0 { guard await MiniKit.pause(260) else { return } }
            if k == slipAt, let miss = (0..<Self.cells).filter({ $0 != tile }).randomElement() {
                tap(miss)
                return
            }
            tap(tile)
        }
    }
}
