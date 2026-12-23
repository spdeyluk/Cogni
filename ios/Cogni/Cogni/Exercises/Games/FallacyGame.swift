import SwiftUI
import Observation

// Spot the Fallacy: port of the site's "fallacy" mini-game (src/app/main.js,
// miniGames.fallacy and the FALLACY_* bank code). A round of 16 short
// arguments from the bundled bank (Resources/fallacy-*.json, exported by
// scripts/export-fallacy.mjs) at the chosen difficulty, dealt like a shoe so
// rounds don't repeat. Five options each; a soft 15 s bar fades the score
// bonus (never fails); the reveal explains the answer and, the first time a
// fallacy comes up, defines it. A rolling 20-answer accuracy moves the tier.
struct FallacyGame: ExerciseGame {
    let context: ExerciseContext
    @State private var run = FallacyRun()

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Verbal reasoning",
        title: "Spot the Fallacy",
        steps: [
            "Read a short everyday argument, then pick what's wrong with it.",
            "Answer fast — the score bonus fades over ~15 seconds, but it never runs out.",
            "Some arguments are actually fine: pick \"Nothing — the argument is valid\" when nothing's wrong.",
            "Keep it up and harder arguments unlock; slip and it eases off."
        ]
    )

    static func setup(begin: @escaping () -> Void) -> AnyView? {
        AnyView(FallacySetupView(begin: begin))
    }

    var body: some View {
        // A ZStack, not a Group: modifiers on a Group go to its children, and
        // before the first question there are none, so .task would never run.
        ZStack {
            if run.failedToLoad {
                ContentUnavailableView("Couldn't load", systemImage: "exclamationmark.triangle",
                                       description: Text("Please try again."))
            } else if let item = run.item {
                question(item)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task { await run.play(context) }
        .sensoryFeedback(trigger: run.verdictTick) { _, _ in
            run.wasCorrect ? .success : .error
        }
    }

    private func question(_ item: FallacyItem) -> some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    FallacyTimerBar(shownAt: run.shownDate, frozenAt: run.frozenFraction)
                        .id("top")
                    Eyebrow("What's wrong with this argument?")
                    Text(item.text)
                        .font(.system(size: 22, weight: .medium))
                        .lineSpacing(4)
                        .foregroundStyle(.ink)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 2)
                        .padding(.bottom, 4)
                    VStack(spacing: 10) {
                        ForEach(run.options) { option in
                            optionButton(option)
                        }
                    }
                    if let reveal = run.reveal {
                        explanation(reveal)
                            .id("explain")
                            .transition(.opacity.combined(with: .offset(y: 6)))
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 8)
                .padding(.bottom, 16)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
            .scrollBounceBehavior(.basedOnSize)
            .onChange(of: run.reveal != nil) { _, revealed in
                withAnimation(.easeOut(duration: 0.3)) {
                    proxy.scrollTo(revealed ? "explain" : "top", anchor: revealed ? .bottom : .top)
                }
            }
        }
        .safeAreaInset(edge: .bottom) {
            if run.reveal != nil {
                Button { run.next() } label: {
                    Text(run.isLast ? "Finish" : "Next").frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
                .padding(.horizontal, 20)
                .padding(.top, 8)
                .padding(.bottom, CogniLayout.bottomBar)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
                .background(Color.cogniScreen)
                .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.22), value: run.reveal)
        .id(run.index)
    }

    private func optionButton(_ option: FallacyOption) -> some View {
        let look = optionLook(option)
        return Button { run.answer(option.id) } label: {
            HStack(spacing: 12) {
                Text(option.label)
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(.ink)
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if let symbol = look.symbol {
                    Image(systemName: symbol)
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(look.tint)
                        .transition(.scale.combined(with: .opacity))
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .frame(minHeight: 52)
            .background(look.fill, in: .rect(cornerRadius: 12, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(look.tint.opacity(look.symbol == nil ? 0 : 0.9), lineWidth: 1.5)
            }
            .contentShape(.rect(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(FallacyPressStyle())
        .allowsHitTesting(run.reveal == nil && !context.autoplay)
        .accessibilityAddTraits(run.reveal?.chosenId == option.id ? .isSelected : [])
    }

    private struct OptionLook {
        var fill: Color = .cogniCard
        var tint: Color = .clear
        var symbol: String?
    }

    // The site's .is-correct / .is-wrong: the right answer tinted green, a
    // wrong pick tinted red, the rest untouched.
    private func optionLook(_ option: FallacyOption) -> OptionLook {
        guard let reveal = run.reveal else { return OptionLook() }
        if option.id == reveal.correctId {
            return OptionLook(fill: Color.fallacyRight.opacity(0.12), tint: .fallacyRight, symbol: "checkmark")
        }
        if option.id == reveal.chosenId {
            return OptionLook(fill: Color.fallacyWrong.opacity(0.12), tint: .fallacyWrong, symbol: "xmark")
        }
        return OptionLook()
    }

    private func explanation(_ reveal: FallacyReveal) -> some View {
        let tint: Color = reveal.correct ? .fallacyRight : .fallacyWrong
        return VStack(alignment: .leading, spacing: 10) {
            Text("\(Text(reveal.correct ? "Correct." : "Not quite.").fontWeight(.semibold).foregroundStyle(tint)) \(reveal.explanation)")
                .font(.system(size: 15))
                .lineSpacing(3)
                .foregroundStyle(.ink)
                .fixedSize(horizontal: false, vertical: true)
            if let teach = reveal.teach {
                Rectangle().fill(Color.cogniLine).frame(height: 1)
                Text("\(Text(teach.name).fontWeight(.semibold).foregroundStyle(Color.cogniInk)) — \(teach.description)")
                    .font(.system(size: 14))
                    .lineSpacing(2)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.cogniRaised, in: .rect(cornerRadius: 12, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(tint.opacity(0.7), lineWidth: 1)
        }
    }
}

/// The soft 15 s bar: fills over the bonus window, freezes where you answered.
/// Visual only; scoring uses the measured answer time.
struct FallacyTimerBar: View {
    let shownAt: Date
    let frozenAt: Double?

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: frozenAt != nil)) { timeline in
            let fraction = frozenAt ?? min(1, timeline.date.timeIntervalSince(shownAt) / (Double(FallacyRun.softTimerMs) / 1000))
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.cogniRaised)
                    Capsule().fill(Color.cogniAccent)
                        .frame(width: geo.size.width * max(0, fraction))
                }
            }
        }
        .frame(height: 4)
        .accessibilityHidden(true)
    }
}

struct FallacyPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.99 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.easeOut(duration: 0.1), value: configuration.isPressed)
    }
}

private extension Color {
    static var fallacyRight: Color { fallacyPair(light: (21, 128, 61), dark: (34, 197, 94)) }   // --success
    static var fallacyWrong: Color { fallacyPair(light: (220, 38, 38), dark: (248, 113, 113)) } // --error

    nonisolated static func fallacyPair(light: (Int, Int, Int), dark: (Int, Int, Int)) -> Color {
        Color(uiColor: UIColor { trait in
            let c = trait.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(c.0) / 255, green: CGFloat(c.1) / 255, blue: CGFloat(c.2) / 255, alpha: 1)
        })
    }
}

// MARK: - Setup

/// Easy or Hard, asked before every run like the site's difficulty picker.
struct FallacySetupView: View {
    var begin: () -> Void
    @AppStorage(FallacyStore.difficultyKey) private var difficulty = "easy"

    private let choices = [
        FallacyDifficultyChoice(id: "easy", title: "Easy",
                                detail: "Everyday arguments — ad hominem, false dilemma, hasty generalisation."),
        FallacyDifficultyChoice(id: "hard", title: "Hard",
                                detail: "Formal and statistical traps — affirming the consequent, base rates, confounding, regression to the mean.")
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                VStack(alignment: .leading, spacing: 10) {
                    Eyebrow("Difficulty")
                    Text("Spot the Fallacy")
                        .font(.labHero)
                        .foregroundStyle(.ink)
                }
                VStack(spacing: 10) {
                    ForEach(choices) { choice in
                        card(choice)
                    }
                }
                Text("Sixteen arguments a round. The tier inside each difficulty adapts to how you do.")
                    .font(.labSmall)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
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
                .padding(.bottom, CogniLayout.bottomBar)
                .background(Color.cogniScreen)
        }
        .sensoryFeedback(.selection, trigger: difficulty)
    }

    private func card(_ choice: FallacyDifficultyChoice) -> some View {
        let on = difficulty == choice.id
        return Button { difficulty = choice.id } label: {
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(choice.title)
                        .font(.labHeading)
                        .foregroundStyle(on ? Color.cogniOnAccent : Color.cogniInk)
                    Text(choice.detail)
                        .font(.labSmall)
                        .foregroundStyle(on ? Color.cogniOnAccent.opacity(0.75) : Color.cogniMuted)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: on ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 20, weight: .regular))
                    .foregroundStyle(on ? Color.cogniOnAccent : Color.cogniFaint)
            }
            .padding(18)
            .background(on ? Color.cogniAccent : Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
            .contentShape(.rect(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
        .animation(.easeOut(duration: 0.15), value: on)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

struct FallacyDifficultyChoice: Identifiable {
    var id: String
    var title: String
    var detail: String
}

// MARK: - Bank

nonisolated struct FallacyItem: Decodable, Sendable, Equatable {
    var id: String
    var text: String
    var answer: String
    var tier: Int?
    var distractor_pool: [String]?
    var explanation: String
    var is_valid_argument: Bool?
    var difficulty: String?

    var isValid: Bool { is_valid_argument ?? false }
    var correctId: String { isValid ? "valid" : answer }
}

nonisolated struct FallacyMeta: Decodable, Sendable, Equatable {
    var name: String
    var description: String
}

struct FallacyBank {
    var items: [FallacyItem]
    var meta: [String: FallacyMeta]
    /// Real fallacies only (not "valid").
    var fallacyIds: [String]

    nonisolated private struct ItemsFile: Decodable { var items: [FallacyItem] }
    nonisolated private struct MetaFile: Decodable { var fallacies: [String: FallacyMeta] }

    static let shared: FallacyBank? = {
        guard let itemsURL = Bundle.main.url(forResource: "fallacy-items", withExtension: "json"),
              let metaURL = Bundle.main.url(forResource: "fallacy-fallacies", withExtension: "json"),
              let itemsData = try? Data(contentsOf: itemsURL),
              let metaData = try? Data(contentsOf: metaURL),
              let items = try? JSONDecoder().decode(ItemsFile.self, from: itemsData).items,
              let meta = try? JSONDecoder().decode(MetaFile.self, from: metaData).fallacies,
              !items.isEmpty
        else { return nil }
        return FallacyBank(items: items, meta: meta, fallacyIds: meta.keys.filter { $0 != "valid" }.sorted())
    }()

    func name(_ id: String) -> String { meta[id]?.name ?? id }

    /// The correct answer + 2 confusable ones from the item's pool + 1 wildcard
    /// + "valid"; for a genuinely valid argument, "valid" + 4 fallacies.
    func options(for item: FallacyItem) -> [FallacyOption] {
        var chosen: [String] = []
        func add(_ id: String) { if !chosen.contains(id) { chosen.append(id) } }
        if item.isValid {
            add("valid")
            for id in fallacyIds.shuffled() where chosen.count < 5 { add(id) }
        } else {
            add(item.answer)
            for id in item.distractor_pool ?? [] where chosen.count < 3 { add(id) }
            for id in fallacyIds.shuffled() where chosen.count < 4 { add(id) }
            add("valid")
            for id in (fallacyIds + ["valid"]).shuffled() where chosen.count < 5 { add(id) }
        }
        return chosen.prefix(5).shuffled().map { FallacyOption(id: $0, label: name($0)) }
    }
}

struct FallacyOption: Identifiable, Equatable {
    var id: String
    var label: String
}

/// Everything the site keeps in localStorage, under the app's own keys.
enum FallacyStore {
    nonisolated static let difficultyKey = "ex.fallacy.difficulty"
    nonisolated static let tierKey = "ex.fallacy.tier"
    nonisolated static let recentAnswersKey = "ex.fallacy.recentAnswers"
    nonisolated static let seenKey = "ex.fallacy.seen"
    nonisolated static let servedKey = "ex.fallacy.served"
    nonisolated static let maxTier = 4
    nonisolated static let roundSize = 16

    static var difficulty: String { UserDefaults.standard.string(forKey: difficultyKey) == "hard" ? "hard" : "easy" }

    // Tier + the rolling window of the last 20 answers (1 right, 0 wrong).
    static func loadTier() -> (tier: Int, recent: [Int]) {
        let saved = UserDefaults.standard.integer(forKey: tierKey)
        let tier = min(maxTier, max(1, saved == 0 ? 1 : saved))
        let recent = (UserDefaults.standard.array(forKey: recentAnswersKey) as? [Int]) ?? []
        return (tier, Array(recent.suffix(20)))
    }

    static func saveTier(_ tier: Int, recent: [Int]) {
        UserDefaults.standard.set(tier, forKey: tierKey)
        UserDefaults.standard.set(Array(recent.suffix(20)), forKey: recentAnswersKey)
    }

    static func seen(_ id: String) -> Bool {
        (UserDefaults.standard.stringArray(forKey: seenKey) ?? []).contains(id)
    }

    static func markSeen(_ id: String) {
        var set = Set(UserDefaults.standard.stringArray(forKey: seenKey) ?? [])
        set.insert(id)
        UserDefaults.standard.set(Array(set).sorted(), forKey: seenKey)
    }

    /// Items served recently, per difficulty, so consecutive rounds deal fresh ones.
    static func served(_ difficulty: String) -> [String] {
        (UserDefaults.standard.dictionary(forKey: servedKey)?[difficulty] as? [String]) ?? []
    }

    /// The site's rememberServed: newest first, capped at poolSize − roundSize so a
    /// full round is always still available and the bank cycles before repeating.
    static func rememberServed(_ difficulty: String, ids: [String], poolSize: Int) {
        var all = UserDefaults.standard.dictionary(forKey: servedKey) ?? [:]
        let cap = max(0, poolSize - roundSize)
        var merged: [String] = []
        for id in ids + served(difficulty) where !merged.contains(id) { merged.append(id) }
        all[difficulty] = Array(merged.prefix(cap))
        UserDefaults.standard.set(all, forKey: servedKey)
    }
}

// MARK: - The run

struct FallacyReveal: Equatable {
    var chosenId: String
    var correctId: String
    var correct: Bool
    var explanation: String
    var teach: FallacyMeta?
}

@Observable
final class FallacyRun {
    static let softTimerMs = 15_000

    private(set) var index = 0
    private(set) var item: FallacyItem?
    private(set) var options: [FallacyOption] = []
    private(set) var reveal: FallacyReveal?
    private(set) var shownDate = Date.now
    private(set) var frozenFraction: Double?
    private(set) var failedToLoad = false
    private(set) var verdictTick = 0
    private(set) var wasCorrect = false
    private(set) var roundCount = 0

    @ObservationIgnored private var tier = 1
    @ObservationIgnored private var recent: [Int] = []
    @ObservationIgnored private var correct = 0
    @ObservationIgnored private var incorrect = 0
    @ObservationIgnored private var score = 0
    @ObservationIgnored private var times: [Double] = []
    @ObservationIgnored private var shownAt = ContinuousClock.now
    @ObservationIgnored private var inputs: AsyncStream<Input>.Continuation?

    enum Input { case pick(String, Double), next }

    var isLast: Bool { index + 1 >= roundCount }

    // MARK: Input

    func answer(_ id: String) {
        guard reveal == nil, item != nil else { return }
        let d = ContinuousClock.now - shownAt
        inputs?.yield(.pick(id, Double(d.components.seconds) * 1000 + Double(d.components.attoseconds) / 1e15))
    }

    func next() {
        guard reveal != nil else { return }
        inputs?.yield(.next)
    }

    // MARK: Flow

    func play(_ context: ExerciseContext) async {
        guard let bank = FallacyBank.shared else { failedToLoad = true; return }
        let (stream, continuation) = AsyncStream.makeStream(of: Input.self, bufferingPolicy: .bufferingNewest(1))
        inputs = continuation
        defer { continuation.finish() }
        var events = stream.makeAsyncIterator()

        (tier, recent) = FallacyStore.loadTier()
        let round = buildRound(bank)
        roundCount = round.count
        context.snapshot = { [weak self] in self?.outcome(final: false) }

        for (i, current) in round.enumerated() {
            index = i
            reveal = nil
            frozenFraction = nil
            options = bank.options(for: current)
            item = current
            context.status = "Question \(i + 1) of \(round.count)"
            shownAt = .now
            shownDate = .now

            // Wait for a pick (stray "Next" events are ignored).
            var pick: (id: String, ms: Double)?
            while pick == nil {
                if context.autoplay {
                    guard await Self.pause(Int.random(in: 600...900)) else { return }
                    let wrong = Double.random(in: 0..<1) < 0.25
                    let others = options.map(\.id).filter { $0 != current.correctId }
                    let id = wrong ? (others.randomElement() ?? current.correctId) : current.correctId
                    pick = (id, Self.ms(ContinuousClock.now - shownAt))
                } else {
                    guard let event = await events.next() else { return }
                    if case .pick(let id, let ms) = event { pick = (id, ms) }
                }
            }
            guard let pick, !Task.isCancelled else { return }
            judge(current, chosen: pick.id, ms: pick.ms, bank: bank)
            context.progress = Double(i + 1) / Double(round.count)

            // Wait for Next / Finish.
            if context.autoplay {
                guard await Self.pause(650) else { return }
            } else {
                while true {
                    guard let event = await events.next() else { return }
                    if case .next = event { break }
                }
            }
        }
        context.finish(outcome(final: true))
    }

    private func buildRound(_ bank: FallacyBank) -> [FallacyItem] {
        let want = FallacyStore.difficulty
        let atDifficulty = bank.items.filter { ($0.difficulty ?? "easy") == want }
        let base = atDifficulty.isEmpty ? bank.items : atDifficulty
        // The adaptive tier still narrows within the chosen difficulty.
        let eligible = base.filter { ($0.tier ?? 1) <= tier }
        let pool = eligible.isEmpty ? base : eligible
        // The site's pickFreshRound: deal unserved items first, top up from the rest.
        let size = min(FallacyStore.roundSize, pool.count)
        let recentIds = Set(FallacyStore.served(want))
        var round = Array(pool.filter { !recentIds.contains($0.id) }.shuffled().prefix(size))
        if round.count < size {
            let chosen = Set(round.map(\.id))
            round += pool.filter { !chosen.contains($0.id) }.shuffled().prefix(size - round.count)
        }
        FallacyStore.rememberServed(want, ids: round.map(\.id), poolSize: pool.count)
        return round
    }

    private func judge(_ item: FallacyItem, chosen: String, ms: Double, bank: FallacyBank) {
        times.append(ms)
        let isCorrect = chosen == item.correctId
        if isCorrect { correct += 1 } else { incorrect += 1 }
        // Score = base × time decay (1 → 0.4 over 15 s) × tier multiplier.
        let decay = max(0.4, 1 - (min(ms, Double(Self.softTimerMs)) / Double(Self.softTimerMs)) * 0.6)
        let tierMultiplier = 1 + Double(tier - 1) * 0.25
        if isCorrect { score += Int((100 * decay * tierMultiplier).rounded()) }
        updateTier(isCorrect)

        // First time this fallacy comes up, define it on the reveal (never before
        // the question, which would give the answer away).
        var teach: FallacyMeta?
        if !item.isValid, !FallacyStore.seen(item.answer), let meta = bank.meta[item.answer] {
            teach = meta
            FallacyStore.markSeen(item.answer)
        }
        frozenFraction = min(1, ms / Double(Self.softTimerMs))
        wasCorrect = isCorrect
        verdictTick += 1
        reveal = FallacyReveal(chosenId: chosen, correctId: item.correctId, correct: isCorrect,
                               explanation: item.explanation, teach: teach)
    }

    /// Rolling accuracy over the last 20 answers: ≥ 80% up a tier, < 50% down.
    private func updateTier(_ wasCorrect: Bool) {
        recent.append(wasCorrect ? 1 : 0)
        recent = Array(recent.suffix(20))
        if recent.count >= 20 {
            let accuracy = Double(recent.reduce(0, +)) / Double(recent.count)
            if accuracy >= 0.8 && tier < FallacyStore.maxTier { tier += 1; recent = [] }
            else if accuracy < 0.5 && tier > 1 { tier -= 1; recent = [] }
        }
        FallacyStore.saveTier(tier, recent: recent)
    }

    private func outcome(final: Bool) -> ExerciseOutcome {
        let total = correct + incorrect
        let accuracy = total > 0 ? Double(correct) / Double(total) : 0
        let avg = times.isEmpty ? nil : times.reduce(0, +) / Double(times.count)
        return ExerciseOutcome(
            headline: final ? (accuracy >= 0.75 ? "Sharp thinking" : "Round complete") : "Ended early",
            metricValue: "\(score)",
            metricLabel: "points",
            score: Double(score),
            correct: correct,
            incorrect: incorrect,
            accuracy: accuracy,
            avgSpeedMs: avg,
            completedTrials: total,
            sub: final ? "Tier \(tier) · \(correct)/\(max(1, total)) correct" : nil
        )
    }

    static func ms(_ d: Duration) -> Double {
        Double(d.components.seconds) * 1000 + Double(d.components.attoseconds) / 1e15
    }

    /// Sleeps; false once the view has gone (the task was cancelled).
    static func pause(_ ms: Int) async -> Bool {
        do { try await Task.sleep(for: .milliseconds(ms)) } catch { return false }
        return !Task.isCancelled
    }
}
