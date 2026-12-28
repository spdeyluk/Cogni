import SwiftUI

// Shared pieces for the five small games ported from the site's miniGames
// (Grid Memory, Sequence Memory, Number Recall, Word Memory):
// the lives rule, sleeps that stop with the view, an inbox from tap handlers
// to the game loop, the right/wrong colours and the tile the boards are made of.

enum MiniKit {
    /// Every adaptive mini starts with five lives (the site's `let lives = 5`).
    static let lives = 5

    /// "4 lives", "1 life" for the top bar.
    static func livesText(_ lives: Int) -> String {
        let n = max(0, lives)
        return n == 1 ? "1 life" : "\(n) lives"
    }

    /// What the top bar says after the level: lives, or the round of a run
    /// with a set number of rounds.
    static func standing(lives: Int, done: Int, of rounds: Int?) -> String {
        rounds.map { "\(min(done + 1, $0)) of \($0)" } ?? livesText(lives)
    }

    /// A run with a set number of rounds ends on it, whatever the lives.
    static func isOver(lives: Int, done: Int, of rounds: Int?) -> Bool {
        rounds.map { done >= $0 } ?? (lives <= 0)
    }

    /// Sleeps for `ms`; false once the task is cancelled (the view went away).
    static func pause(_ ms: Int) async -> Bool {
        do {
            try await Task.sleep(for: .milliseconds(ms))
            return true
        } catch {
            return false
        }
    }

    /// Sleeps until `deadline`; false once the task is cancelled.
    static func pause(until deadline: ContinuousClock.Instant) async -> Bool {
        do {
            try await Task.sleep(until: deadline, tolerance: .milliseconds(2), clock: .continuous)
            return true
        } catch {
            return false
        }
    }

    /// `count` distinct cells of a `cells`-cell board, in random order.
    static func distinctCells(_ count: Int, of cells: Int) -> [Int] {
        Array((0..<cells).shuffled().prefix(count))
    }
}

/// One-way channel from a game's tap handlers to its `.task` loop. The loop
/// awaits `next()`; it returns nil when the loop's task is cancelled, so a
/// game that leaves the screen stops waiting.
final class MiniKitInbox<Event: Sendable> {
    private let continuation: AsyncStream<Event>.Continuation
    private var iterator: AsyncStream<Event>.Iterator

    init() {
        let (stream, continuation) = AsyncStream.makeStream(of: Event.self)
        self.continuation = continuation
        self.iterator = stream.makeAsyncIterator()
    }

    func send(_ event: Event) {
        continuation.yield(event)
    }

    func next() async -> Event? {
        var it = iterator
        defer { iterator = it }
        return await it.next(isolation: #isolation)
    }
}

// MARK: - Colours

/// Right / wrong / caution. The site uses its success, error and warning
/// tokens in play; these are the same hues, tuned per appearance. Nonisolated
/// like Theme.swift's palette: SwiftUI resolves dynamic colours off the main thread.
enum MiniKitColor {
    nonisolated private static func dynamic(_ light: (Int, Int, Int), _ dark: (Int, Int, Int)) -> Color {
        func ui(_ c: (Int, Int, Int)) -> UIColor {
            UIColor(red: CGFloat(c.0) / 255, green: CGFloat(c.1) / 255, blue: CGFloat(c.2) / 255, alpha: 1)
        }
        let l = ui(light), d = ui(dark)
        return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? d : l })
    }

    /// Fills: a picked-right button.
    nonisolated static let good = dynamic((34, 150, 86), (48, 170, 100))
    /// Fills: a wrong tile, a picked-wrong button.
    nonisolated static let bad = dynamic((214, 64, 69), (222, 84, 88))
    /// Text on the page.
    nonisolated static let goodText = dynamic((22, 128, 66), (82, 206, 130))
    nonisolated static let badText = dynamic((196, 46, 52), (244, 118, 118))
}

// MARK: - Press

/// A small give on press, like the site's `:active { transform: scale(0.96) }`.
struct MiniKitPressStyle: ButtonStyle {
    var scale: CGFloat = 0.96

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? scale : 1)
            .animation(.easeOut(duration: 0.08), value: configuration.isPressed)
    }
}

// MARK: - Board

/// One square of a memory board (the site's `.mini-cell`).
struct MiniKitTile: View {
    enum Look: Equatable {
        case idle
        /// Holds a number to remember (Sequence Memory before the first tap).
        case marked
        /// Part of the pattern being shown.
        case lit
        case correct
        case wrong
    }

    var look: Look
    var label: String?
    var accessibilityName: String
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            RoundedRectangle(cornerRadius: 10, style: .continuous)
                .fill(fill)
                .overlay {
                    if look == .marked {
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .strokeBorder(Color.cogniFaint.opacity(0.7), lineWidth: 1)
                    }
                }
                .overlay {
                    if let label {
                        Text(label)
                            .font(.system(size: 22, weight: .medium))
                            .monospacedDigit()
                            .foregroundStyle(textColor)
                            .minimumScaleFactor(0.6)
                    }
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .contentShape(.rect(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(MiniKitPressStyle())
        .animation(.easeOut(duration: 0.12), value: look)
        .accessibilityLabel(accessibilityName)
        .accessibilityValue(accessibilityValue)
    }

    private var fill: Color {
        switch look {
        case .idle, .marked: .cogniRaised
        case .lit, .correct: .cogniAccent
        case .wrong: MiniKitColor.bad
        }
    }

    private var textColor: Color {
        switch look {
        case .idle, .marked: .cogniInk
        case .lit, .correct: .cogniOnAccent
        case .wrong: .white
        }
    }

    private var accessibilityValue: String {
        switch look {
        case .idle: label ?? ""
        case .marked: label ?? ""
        case .lit: "Lit"
        case .correct: label.map { "Correct, \($0)" } ?? "Correct"
        case .wrong: "Wrong"
        }
    }
}

/// A square n×n board of tiles (the site's `.mini-grid`), capped for big screens.
struct MiniKitBoard<Cell: View>: View {
    var size: Int
    @ViewBuilder var cell: (Int) -> Cell

    var body: some View {
        Grid(horizontalSpacing: 10, verticalSpacing: 10) {
            ForEach(0..<size, id: \.self) { row in
                GridRow {
                    ForEach(0..<size, id: \.self) { col in
                        cell(row * size + col)
                    }
                }
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .frame(maxWidth: 440)
    }
}

/// The quiet line under a board or a word (the site's `.mini-hint` / `.mini-feedback`).
struct MiniKitHint: View {
    var text: String
    var tint: Color = .cogniMuted
    /// Right/wrong feedback reads a step heavier, like the site's `.mini-feedback`.
    var emphasized = false

    var body: some View {
        Text(text.isEmpty ? " " : text)
            .font(.labBody.weight(emphasized ? .medium : .regular))
            .foregroundStyle(tint)
            .multilineTextAlignment(.center)
            .contentTransition(.opacity)
            .animation(.easeOut(duration: 0.18), value: text)
    }
}

extension MiniKitTile {
    /// "Row 2, column 4" for a cell index on an n×n board.
    static func name(_ index: Int, size: Int) -> String {
        "Row \(index / size + 1), column \(index % size + 1)"
    }
}
