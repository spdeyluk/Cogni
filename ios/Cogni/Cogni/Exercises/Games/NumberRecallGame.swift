import SwiftUI

// Number Recall: port of the site's "numrecall" mini (src/app/main.js). A
// level + 2 digit number shows for 1100 ms + 350 ms per digit, then it is typed
// back on a keypad. Right adds a digit; wrong shows the number and costs one of
// five lives. The result is the longest number remembered (level + 1 digits).
struct NumberRecallGame: ExerciseGame {
    let context: ExerciseContext
    @State private var game = NumberRecallEngine()

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Working memory",
        title: "Number Recall",
        steps: [
            "A number flashes on the screen, then disappears.",
            "Type it back on the keypad and press ✓.",
            "Every correct answer adds one more digit."
        ]
    )

    var body: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 12)
            VStack(spacing: 14) {
                display
                MiniKitHint(text: game.hint, tint: hintTint, emphasized: game.phase == .right || game.phase == .wrong)
            }
            .frame(maxWidth: .infinity)
            Spacer(minLength: 24)
            NumberRecallKeypad(enabled: game.phase == .entry, canSubmit: !game.entry.isEmpty) { key in
                game.press(key)
            }
            .opacity(game.phase == .entry ? 1 : 0)
            .animation(.easeOut(duration: 0.18), value: game.phase == .entry)
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .sensoryFeedback(.selection, trigger: game.entry)
        .sensoryFeedback(.success, trigger: game.rights)
        .sensoryFeedback(.error, trigger: game.misses)
        .task { await game.run(context) }
    }

    private var display: some View {
        Text(displayText)
            .font(.system(size: 46, weight: .medium, design: .monospaced))
            .kerning(5)
            .foregroundStyle(displayTint)
            .lineLimit(1)
            .minimumScaleFactor(0.35)
            .frame(height: 64)
            .contentTransition(.identity)
            .accessibilityLabel(game.phase == .entry ? "Your answer" : "Number")
            .accessibilityValue(displayText)
    }

    private var displayText: String {
        switch game.phase {
        case .entry: game.entry.isEmpty ? "–" : game.entry
        case .show, .right, .wrong: game.number
        }
    }

    private var displayTint: Color {
        switch game.phase {
        case .show: .cogniInk
        case .entry: .cogniAccent
        case .right: MiniKitColor.goodText
        case .wrong: MiniKitColor.badText
        }
    }

    private var hintTint: Color {
        switch game.phase {
        case .right: MiniKitColor.goodText
        case .wrong: MiniKitColor.badText
        case .show, .entry: .cogniMuted
        }
    }
}

/// 1–9, then ⌫ 0 ✓, like the site's `.mini-keypad`.
struct NumberRecallKeypad: View {
    enum Key: Hashable { case digit(Int), delete, submit }

    var enabled: Bool
    var canSubmit: Bool
    var onKey: (Key) -> Void

    private let rows: [[Key]] = [
        [.digit(1), .digit(2), .digit(3)],
        [.digit(4), .digit(5), .digit(6)],
        [.digit(7), .digit(8), .digit(9)],
        [.delete, .digit(0), .submit]
    ]

    var body: some View {
        Grid(horizontalSpacing: 12, verticalSpacing: 12) {
            ForEach(rows, id: \.self) { row in
                GridRow {
                    ForEach(row, id: \.self) { key in
                        keyButton(key)
                    }
                }
            }
        }
        .frame(maxWidth: 330)
        .disabled(!enabled)
    }

    private func keyButton(_ key: Key) -> some View {
        let isSubmit = key == .submit
        return Button { onKey(key) } label: {
            Group {
                switch key {
                case .digit(let n):
                    Text("\(n)").font(.system(size: 26, weight: .regular)).monospacedDigit()
                case .delete:
                    Image(systemName: "delete.left").font(.system(size: 21, weight: .regular))
                case .submit:
                    Image(systemName: "checkmark").font(.system(size: 21, weight: .semibold))
                }
            }
            .foregroundStyle(isSubmit ? Color.cogniOnAccent : Color.cogniInk)
            .frame(maxWidth: .infinity)
            .frame(height: 62)
            .background(isSubmit ? Color.cogniAccent : Color.cogniRaised,
                        in: .rect(cornerRadius: 10, style: .continuous))
            .contentShape(.rect(cornerRadius: 10, style: .continuous))
            .opacity(isSubmit && !canSubmit ? 0.4 : 1)
        }
        .buttonStyle(MiniKitPressStyle())
        .disabled(isSubmit && !canSubmit)
        .accessibilityLabel(accessibilityName(key))
    }

    private func accessibilityName(_ key: Key) -> String {
        switch key {
        case .digit(let n): "\(n)"
        case .delete: "Delete"
        case .submit: "Submit"
        }
    }
}

@Observable
final class NumberRecallEngine {
    enum Phase: Equatable { case show, entry, right, wrong }

    private(set) var level = 1
    private(set) var lives = MiniKit.lives
    private(set) var number = ""
    private(set) var entry = ""
    private(set) var phase = Phase.show
    private(set) var rights = 0
    private(set) var misses = 0
    @ObservationIgnored private var accepting = false
    @ObservationIgnored private let inbox = MiniKitInbox<String>()

    var hint: String {
        switch phase {
        case .show: "Memorize it…"
        case .entry: ""
        case .right: "Correct — next one's longer"
        case .wrong: "It was \(number)"
        }
    }

    func press(_ key: NumberRecallKeypad.Key) {
        guard phase == .entry, accepting else { return }
        switch key {
        case .digit(let n):
            if entry.count < number.count { entry += "\(n)" }
        case .delete:
            if !entry.isEmpty { entry.removeLast() }
        case .submit:
            guard !entry.isEmpty else { return }
            accepting = false
            inbox.send(entry)
        }
    }

    func run(_ context: ExerciseContext) async {
        context.snapshot = { [weak self] in self?.outcome() }
        while true {
            number = (0..<(level + 2)).map { _ in String(Int.random(in: 0...9)) }.joined()
            entry = ""
            phase = .show
            context.status = "Level \(level), \(MiniKit.standing(lives: lives, done: rights + misses, of: context.trials))"
            guard await MiniKit.pause(1100 + number.count * 350) else { return }

            phase = .entry
            accepting = true
            if context.autoplay { await autoplayEntry() }
            guard let answer = await inbox.next() else { return }

            if answer == number {
                level += 1
                rights += 1
                phase = .right
                guard await MiniKit.pause(650) else { return }
                if MiniKit.isOver(lives: lives, done: rights + misses, of: context.trials) {
                    context.finish(outcome())
                    return
                }
            } else {
                lives -= 1
                misses += 1
                phase = .wrong
                context.status = "Level \(level), \(MiniKit.standing(lives: lives, done: rights + misses, of: context.trials))"
                // The site ends at once on the last miss; showing the number
                // first lets the player see what it was.
                guard await MiniKit.pause(1200) else { return }
                if MiniKit.isOver(lives: lives, done: rights + misses, of: context.trials) {
                    context.finish(outcome())
                    return
                }
            }
        }
    }

    private func outcome() -> ExerciseOutcome {
        let correct = level - 1
        let incorrect = misses
        return ExerciseOutcome(
            headline: level >= 6 ? "Impressive span!" : "Session complete",
            metricValue: "\(level + 1) digits",
            metricLabel: "remembered",
            score: Double(level + 1),
            correct: correct,
            incorrect: incorrect,
            accuracy: Double(correct) / Double(max(1, correct + incorrect)),
            completedTrials: correct + incorrect
        )
    }

    /// Debug robot: types the number back and garbles a digit more often as
    /// the numbers get longer.
    private func autoplayEntry() async {
        var digits = Array(number)
        if Double.random(in: 0..<1) < min(0.9, 0.35 + 0.1 * Double(level - 1)) {
            let k = Int.random(in: 0..<digits.count)
            digits[k] = Character(String((Int(String(digits[k]))! + Int.random(in: 1...9)) % 10))
        }
        for d in digits {
            guard await MiniKit.pause(170) else { return }
            press(.digit(Int(String(d))!))
        }
        guard await MiniKit.pause(260) else { return }
        press(.submit)
    }
}
