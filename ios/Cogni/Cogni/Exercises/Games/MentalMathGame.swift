import SwiftUI
import Observation

// Mental Math: port of the site's "mentalmath" mini-game (src/app/main.js,
// miniGames.mentalmath). Twenty questions, the level ramping 1 → 10 every two
// questions: typed arithmetic, true/false checks, "closest to" estimation and
// odd-one-out, each built by the site's generators and validity rules. Typed
// answers go in on an on-screen keypad (never the system keyboard); a verdict
// holds for 720 ms, then the next question. Scored on correct answers and the
// average answer time.
struct MentalMathGame: ExerciseGame {
    let context: ExerciseContext
    @State private var run = MentalMathRun()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Numerical reasoning",
        title: "Mental Math",
        steps: [
            "Twenty quick questions: arithmetic, estimation, and odd-one-out.",
            "Type your answer or tap a choice — no calculator.",
            "It gets harder as you go. You're scored on how many you get right and how fast."
        ]
    )

    var body: some View {
        VStack(spacing: 0) {
            if let item = run.item {
                ZStack {
                    promptArea(item)
                        .id(run.index)
                        .transition(Self.swap)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                answerArea(item)
                    .frame(maxWidth: 440)
                    .padding(.horizontal, 20)
                    .padding(.bottom, 16)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.2), value: run.index)
        .task { await run.play(context) }
        .sensoryFeedback(trigger: run.verdictTick) { _, _ in
            run.verdict == true ? .success : .error
        }
        .sensoryFeedback(.selection, trigger: run.keyTick)
    }

    // MARK: Prompt

    private func promptArea(_ item: MentalMathItem) -> some View {
        VStack(spacing: 24) {
            Text(item.isTyped ? "\(item.prompt) =" : item.prompt)
                .font(.system(size: 34, weight: .medium))
                .monospacedDigit()
                .foregroundStyle(.ink)
                .multilineTextAlignment(.center)
                .minimumScaleFactor(0.6)
                .lineLimit(2)
                .contentTransition(.opacity)
            if item.isTyped { entryBox(item) }
        }
        .padding(.horizontal, 24)
    }

    /// A new question fades in; the old one leaves at once (no cross-blend).
    private static let swap = AnyTransition.asymmetric(insertion: .opacity, removal: .identity)

    private func entryBox(_ item: MentalMathItem) -> some View {
        let tint: Color = switch run.verdict {
        case .some(true): .mentalMathRight
        case .some(false): .mentalMathWrong
        case .none: .cogniInk
        }
        return Text(run.entry.isEmpty ? "–" : run.entry)
            .font(.system(size: 34, weight: .medium))
            .monospacedDigit()
            .foregroundStyle(run.entry.isEmpty ? Color.cogniFaint : tint)
            .lineLimit(1)
            .padding(.horizontal, 24)
            .frame(minWidth: 150, minHeight: 64)
            .background(Color.cogniCard, in: .rect(cornerRadius: 14, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(run.verdict == nil ? Color.clear : tint, lineWidth: 1.5)
            }
            .animation(.easeOut(duration: 0.15), value: run.verdict)
            .accessibilityLabel(run.entry.isEmpty ? "No answer yet" : "Your answer \(run.entry)")
    }

    // MARK: Answers

    @ViewBuilder
    private func answerArea(_ item: MentalMathItem) -> some View {
        switch item.kind {
        case .typed:
            keypad
        case .choice(let options, _):
            VStack(spacing: 12) {
                ForEach(Array(options.enumerated()), id: \.offset) { i, label in
                    optionButton(i, label: label, item: item)
                }
            }
            .id(run.index)
            .transition(Self.swap)
        }
    }

    private func optionButton(_ i: Int, label: String, item: MentalMathItem) -> some View {
        let state = optionState(i, item: item)
        return Button { run.choose(i) } label: {
            HStack(spacing: 10) {
                Text(label)
                    .font(.system(size: 20, weight: .medium))
                    .monospacedDigit()
                    .foregroundStyle(.ink)
                if let symbol = state.symbol {
                    Image(systemName: symbol)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(state.tint)
                        .transition(.scale.combined(with: .opacity))
                }
            }
            .frame(maxWidth: .infinity, minHeight: 60)
            .background(state.fill, in: .rect(cornerRadius: 14, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(state.stroke, lineWidth: 1.5)
            }
            .contentShape(.rect(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(MentalMathPressStyle())
        .allowsHitTesting(run.accepting)
        .animation(.easeOut(duration: 0.15), value: run.verdict)
    }

    private struct OptionLook {
        var fill: Color = .cogniCard
        var stroke: Color = .clear
        var tint: Color = .clear
        var symbol: String?
    }

    // The site's .mm-option states: ok (green, tinted), wrong (red, tinted),
    // reveal (the right one outlined after a miss).
    private func optionState(_ i: Int, item: MentalMathItem) -> OptionLook {
        guard run.verdict != nil, case .choice(_, let correctIndex) = item.kind else { return OptionLook() }
        if i == run.picked {
            let tint: Color = i == correctIndex ? .mentalMathRight : .mentalMathWrong
            return OptionLook(fill: tint.opacity(0.14), stroke: tint, tint: tint,
                              symbol: i == correctIndex ? "checkmark" : "xmark")
        }
        if i == correctIndex {
            return OptionLook(stroke: .mentalMathRight, tint: .mentalMathRight, symbol: "checkmark")
        }
        return OptionLook()
    }

    // The site's .mini-keypad: 1-9, then delete, 0, and a filled ✓.
    private var keypad: some View {
        let columns = Array(repeating: GridItem(.flexible(), spacing: 12), count: 3)
        return LazyVGrid(columns: columns, spacing: 12) {
            ForEach(1...9, id: \.self) { n in
                key { run.type("\(n)") } label: { Text(verbatim: "\(n)") }
            }
            key { run.delete() } label: { Image(systemName: "delete.left") }
                .accessibilityLabel("Delete")
            key { run.type("0") } label: { Text(verbatim: "0") }
            Button { run.submit() } label: {
                Image(systemName: "checkmark")
                    .font(.system(size: 22, weight: .medium))
                    .foregroundStyle(Color.cogniOnAccent)
                    .frame(maxWidth: .infinity, minHeight: 64)
                    .background(Color.cogniAccent, in: .rect(cornerRadius: 14, style: .continuous))
                    .contentShape(.rect(cornerRadius: 14, style: .continuous))
            }
            .buttonStyle(MentalMathPressStyle())
            .opacity(run.entry.isEmpty ? 0.45 : 1)
            .accessibilityLabel("Submit")
        }
        .allowsHitTesting(run.accepting)
    }

    private func key<Label: View>(_ action: @escaping () -> Void, @ViewBuilder label: () -> Label) -> some View {
        Button(action: action) {
            label()
                .font(.system(size: 26, weight: .regular))
                .monospacedDigit()
                .foregroundStyle(.ink)
                .frame(maxWidth: .infinity, minHeight: 64)
                .background(Color.cogniCard, in: .rect(cornerRadius: 14, style: .continuous))
                .contentShape(.rect(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(MentalMathPressStyle())
    }
}

/// A quick press-in for keys and choices (the site's :active scale).
struct MentalMathPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

private extension Color {
    static var mentalMathRight: Color { dynamicPair(light: (21, 128, 61), dark: (34, 197, 94)) }   // --success
    static var mentalMathWrong: Color { dynamicPair(light: (220, 38, 38), dark: (248, 113, 113)) } // --error

    nonisolated static func dynamicPair(light: (Int, Int, Int), dark: (Int, Int, Int)) -> Color {
        Color(uiColor: UIColor { trait in
            let c = trait.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(c.0) / 255, green: CGFloat(c.1) / 255, blue: CGFloat(c.2) / 255, alpha: 1)
        })
    }
}

// MARK: - One question

struct MentalMathItem: Equatable {
    enum Kind: Equatable {
        /// Typed on the keypad; the answer as digits.
        case typed(String)
        /// Tap one: labels and the right index (true/false is ["True", "False"]).
        case choice([String], Int)
    }

    var prompt: String
    var kind: Kind

    var isTyped: Bool { if case .typed = kind { true } else { false } }

    /// What counts as "the same question" for the no-repeat rule.
    var key: String {
        switch kind {
        case .typed: prompt
        case .choice(let options, _): prompt + "|" + options.joined(separator: ",")
        }
    }
}

// MARK: - Generators (the site's, which port the Swift math engine's validity rules)

enum MentalMathGenerator {
    static func item(level: Int) -> MentalMathItem {
        let r = Double.random(in: 0..<1)
        if r < 0.4 { return Double.random(in: 0..<1) < 0.7 ? arithmetic(level) : verify(level) }
        if r < 0.7 { return estimation(level) }
        return oddOneOut(level)
    }

    /// The bare sum, for typed answers and true/false.
    static func sum(_ level: Int) -> (prompt: String, answer: Int) {
        let op = level < 3 ? ["+", "−"].randomElement()! : ["+", "−", "×"].randomElement()!
        if op == "×" {
            let a = Int.random(in: (level < 5 ? 2 : 6)...(level < 5 ? 9 : 19))
            let b = Int.random(in: 2...9)
            return ("\(a) × \(b)", a * b)
        }
        let hi = level < 2 ? 9 : level < 4 ? 99 : 999
        let lo = level < 2 ? 1 : 10
        var a = Int.random(in: lo...hi), b = Int.random(in: lo...hi)
        if op == "−" && b > a { swap(&a, &b) }
        return ("\(a) \(op) \(b)", op == "+" ? a + b : a - b)
    }

    static func arithmetic(_ level: Int) -> MentalMathItem {
        let s = sum(level)
        return MentalMathItem(prompt: s.prompt, kind: .typed(String(s.answer)))
    }

    static func verify(_ level: Int) -> MentalMathItem {
        let s = sum(level)
        var shown = s.answer
        if Double.random(in: 0..<1) >= 0.5 {
            // A plausible slip, not a random number.
            let deltas = [1, -1, 2, -2, 10, -10].filter { s.answer + $0 >= 0 }
            shown = s.answer + deltas.randomElement()!
        }
        return MentalMathItem(prompt: "\(s.prompt) = \(shown)", kind: .choice(["True", "False"], shown == s.answer ? 0 : 1))
    }

    static func estimation(_ level: Int) -> MentalMathItem {
        struct Product: Equatable { var a: Int, b: Int, v: Int }
        for _ in 0..<30 {
            let target = Int.random(in: 200...(800 + level * 700))
            let factorHi = 20 + level * 8
            let sep = max(80, 150 - (level - 1) * 8) // 15% → 8% floor, per mille
            var right: Product?
            for _ in 0..<200 where right == nil {
                let a = Int.random(in: 5...factorHi)
                let b = max(2, Int((Double(target) / Double(a)).rounded()) + Int.random(in: -2...2))
                let v = a * b
                if abs(v - target) * 1000 <= target * 50 { right = Product(a: a, b: b, v: v) } // within 5%
            }
            guard let right else { continue }
            var options = [right]
            let want = level >= 6 ? 4 : 3
            var tries = 0
            while options.count < want && tries < 400 {
                tries += 1
                let a = Int.random(in: 5...factorHi), b = Int.random(in: 5...factorHi), v = a * b
                let dev = abs(v - target) * 1000
                if dev >= target * sep && dev <= target * 600 && !options.contains(where: { $0.v == v }) {
                    options.append(Product(a: a, b: b, v: v))
                }
            }
            guard options.count >= want else { continue }
            options.shuffle()
            return MentalMathItem(prompt: "Closest to \(target.formatted())",
                                  kind: .choice(options.map { "\($0.a) × \($0.b)" }, options.firstIndex(of: right)!))
        }
        return arithmetic(level)
    }

    static func oddOneOut(_ level: Int) -> MentalMathItem {
        let hi = 60 + level * 60
        let targetable: [(Int) -> Bool] = level < 3
            ? [{ $0 % 5 == 0 }, { $0 % 3 == 0 }, isSquare]
            : [isPrime, isSquare, isPowerOfTwo, { $0 % 7 == 0 }]
        for _ in 0..<80 {
            let property = targetable.randomElement()!
            var pool: [Int] = [], others: [Int] = []
            for n in 10...hi { if property(n) { pool.append(n) } else { others.append(n) } }
            guard pool.count >= 4, let odd = others.randomElement() else { continue }
            let nums = (Array(pool.shuffled().prefix(4)) + [odd]).shuffled()
            let oddIndex = nums.firstIndex(of: odd)!
            if unambiguous(nums, oddIndex: oddIndex) {
                return MentalMathItem(prompt: "Which is the odd one out?", kind: .choice(nums.map(String.init), oddIndex))
            }
        }
        return arithmetic(level)
    }

    /// Exactly one number can be the odd one, by some property the other four share.
    static func unambiguous(_ nums: [Int], oddIndex: Int) -> Bool {
        var valid = Set<Int>()
        for j in nums.indices {
            for p in properties {
                let othersShare = nums.indices.allSatisfy { $0 == j || p(nums[$0]) }
                if othersShare && !p(nums[j]) { valid.insert(j); break }
            }
        }
        return valid == [oddIndex]
    }

    /// The full property set for the ambiguity check.
    static let properties: [(Int) -> Bool] = {
        var list: [(Int) -> Bool] = [isPrime, isSquare, isPowerOfTwo, isPalindrome]
        for k in [3, 4, 5, 6, 7, 9] { list.append { $0 % k == 0 } }
        for s in 1...27 { list.append { digitSum($0) == s } }
        return list
    }()

    nonisolated static func digitSum(_ n: Int) -> Int { String(abs(n)).reduce(0) { $0 + ($1.wholeNumberValue ?? 0) } }
    nonisolated static func isPrime(_ n: Int) -> Bool {
        guard n >= 2 else { return false }
        var i = 2
        while i * i <= n { if n % i == 0 { return false }; i += 1 }
        return true
    }
    nonisolated static func isSquare(_ n: Int) -> Bool { let r = Int(Double(n).squareRoot().rounded()); return r * r == n }
    nonisolated static func isPowerOfTwo(_ n: Int) -> Bool { n >= 1 && n & (n - 1) == 0 }
    nonisolated static func isPalindrome(_ n: Int) -> Bool { n >= 10 && String(n) == String(String(n).reversed()) }
}

// MARK: - The run

@Observable
final class MentalMathRun {
    static let total = 20
    static let verdictMs = 720

    enum Answer { case typed(String, Double), choice(Int, Double) }

    private(set) var index = 0
    private(set) var correct = 0
    private(set) var item: MentalMathItem?
    private(set) var entry = ""
    private(set) var picked: Int?
    /// nil while the question is open; true/false once judged.
    private(set) var verdict: Bool?
    private(set) var accepting = false
    private(set) var verdictTick = 0
    private(set) var keyTick = 0

    @ObservationIgnored private var times: [Double] = []
    @ObservationIgnored private var shownAt = ContinuousClock.now
    @ObservationIgnored private var used = Set<String>()
    @ObservationIgnored private var inputs: AsyncStream<Answer>.Continuation?

    // MARK: Input

    func type(_ digit: String) {
        guard accepting, entry.count < 6 else { return }
        entry += digit
        keyTick += 1
    }

    func delete() {
        guard accepting, !entry.isEmpty else { return }
        entry.removeLast()
        keyTick += 1
    }

    func submit() {
        guard accepting, !entry.isEmpty else { return }
        accepting = false
        inputs?.yield(.typed(entry, elapsedMs()))
    }

    func choose(_ i: Int) {
        guard accepting else { return }
        accepting = false
        picked = i
        inputs?.yield(.choice(i, elapsedMs()))
    }

    private func elapsedMs() -> Double {
        let d = ContinuousClock.now - shownAt
        return Double(d.components.seconds) * 1000 + Double(d.components.attoseconds) / 1e15
    }

    // MARK: Flow

    func play(_ context: ExerciseContext) async {
        let (stream, continuation) = AsyncStream.makeStream(of: Answer.self, bufferingPolicy: .bufferingNewest(1))
        inputs = continuation
        defer { continuation.finish() }
        var answers = stream.makeAsyncIterator()
        context.snapshot = { [weak self] in
            guard let self, !self.times.isEmpty else { return nil }
            return self.summary(answered: self.times.count)
        }

        for i in 0..<Self.total {
            index = i
            item = nextItem(level: 1 + i / 2)
            entry = ""
            picked = nil
            verdict = nil
            status(context)
            shownAt = .now
            accepting = !context.autoplay

            let answer: Answer?
            if context.autoplay {
                answer = await robotAnswer()
            } else {
                answer = await answers.next()
            }
            guard let answer, !Task.isCancelled else { return }
            judge(answer)
            context.progress = Double(i + 1) / Double(Self.total)
            status(context)
            guard await Self.pause(Self.verdictMs) else { return }
        }
        context.finish(summary(answered: Self.total))
    }

    private func judge(_ answer: Answer) {
        guard let item else { return }
        let ms: Double
        let ok: Bool
        switch (answer, item.kind) {
        case (.typed(let text, let t), .typed(let truth)):
            ok = text == truth
            ms = t
        case (.choice(let i, let t), .choice(_, let right)):
            ok = i == right
            ms = t
        default:
            ok = false
            ms = elapsedMs()
        }
        times.append(ms)
        if ok { correct += 1 }
        verdict = ok
        verdictTick += 1
    }

    /// At the opening levels the operand space is small, so independent draws
    /// repeat. Re-roll a question already asked this run, within a bound so a
    /// narrow level can never hang.
    private func nextItem(level: Int) -> MentalMathItem {
        var next = MentalMathGenerator.item(level: level)
        var tries = 0
        while used.contains(next.key) && tries < 24 {
            next = MentalMathGenerator.item(level: level)
            tries += 1
        }
        used.insert(next.key)
        return next
    }

    private func status(_ context: ExerciseContext) {
        context.status = "Question \(min(index + 1, Self.total)) of \(Self.total) · \(correct) correct"
    }

    func summary(answered: Int) -> ExerciseOutcome {
        let avg = times.isEmpty ? 0 : Int((times.reduce(0, +) / Double(times.count)).rounded())
        return ExerciseOutcome(
            headline: correct >= 9 ? "Sharp!" : "Session complete",
            metricValue: "\(correct)/\(answered)",
            metricLabel: "correct",
            score: Double(correct),
            correct: correct,
            incorrect: max(0, answered - correct),
            accuracy: answered > 0 ? Double(correct) / Double(answered) : 0,
            avgSpeedMs: avg > 0 ? Double(avg) : nil,
            completedTrials: answered,
            sub: avg > 0 ? "Avg \(avg) ms per answer" : nil
        )
    }

    // MARK: Autoplay

    /// `-autoplay 1`: thinks briefly, types or taps, wrong about one time in six.
    private func robotAnswer() async -> Answer? {
        guard let item else { return nil }
        guard await Self.pause(Int.random(in: 250...450)) else { return nil }
        let slip = Double.random(in: 0..<1) < 0.17
        switch item.kind {
        case .typed(let truth):
            let value = Int(truth) ?? 0
            let typed = slip ? String(max(0, value + [1, -1, 10].randomElement()!)) : truth
            for ch in typed {
                entry.append(ch)
                keyTick += 1
                guard await Self.pause(85) else { return nil }
            }
            return .typed(entry, elapsedMs())
        case .choice(let options, let right):
            let i = slip ? (options.indices.filter { $0 != right }.randomElement() ?? right) : right
            picked = i
            return .choice(i, elapsedMs())
        }
    }

    /// Sleeps; false once the view has gone (the task was cancelled).
    static func pause(_ ms: Int) async -> Bool {
        do { try await Task.sleep(for: .milliseconds(ms)) } catch { return false }
        return !Task.isCancelled
    }
}
