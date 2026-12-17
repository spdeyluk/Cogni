import Foundation
import Observation

// The sitting itself: the subtests in order, the adaptive item loop, the digit
// span and symbol match engines, and the scoring at the end. A port of the
// flow in src/app/main.js (startSubtest → finishMeasurement), with the same
// rules: fixed-length subtests, items picked by Fisher information among the
// top five, kinds balanced in mixed subtests, items from the last sitting
// avoided while the bank allows, option order shuffled per presentation, a
// timeout recorded as a wrong answer with no option.
@Observable
final class TestSession {
    enum Phase: Equatable {
        case brief, item
        case spanShow, spanEntry, spanVerdict(correct: Bool)
        case speedTrial
        case computing, done
    }

    static let spanStart = 3
    static let spanMax = 10
    static let spanLives = 2
    static let spanConditions = ["forward", "backward", "sequencing"]
    static let speedSymbols = ["▲", "■", "●", "◆", "★", "✦"]
    static let minFreshPool = 60

    let battery: Battery
    let bank: AssessmentBank
    let subtests: [SubtestSpec]
    let startedAt = Date.now
    private let avoidIds: Set<String>

    private(set) var subtestIndex = 0
    private(set) var phase: Phase = .brief
    private(set) var results: [SubtestResult] = []
    private(set) var allResponses: [ItemResponse] = []
    private(set) var report: SittingReport?

    // Adaptive items
    struct Answered { var item: BankItem; var answerIndex: Int?; var correct: Bool; var ms: Int }
    private(set) var answered: [Answered] = []
    private(set) var currentItem: BankItem?
    private(set) var currentOrder: [Int] = []
    private(set) var questionStartedAt = Date.now
    private(set) var questionLimitMs = 60_000

    // Digit span
    struct SpanState {
        var condition = "forward"
        var length = TestSession.spanStart
        var best = 0
        var misses = 0
        var current: [Int] = []
        var entry: [Int] = []
        var bests: [String: Int] = [:]
        var ceiling = false
        var expected: [Int] {
            switch condition {
            case "backward": current.reversed()
            case "sequencing": current.sorted()
            default: current
            }
        }
    }
    private(set) var span = SpanState()

    // Symbol match
    struct SpeedState {
        var trials = 0
        var correct = 0
        var incorrect = 0
        var startedAt: Date?
        var left = "▲"
        var right = "▲"
        var expectedSame = true
        var accepting = false
    }
    private(set) var speed = SpeedState()

    private var timerGeneration = 0

    /// `only`: run that one subtest and stop (the measurement takes its
    /// subtests one sitting at a time, in any order); the caller collects
    /// `results` and `allResponses` and scores the attempt later.
    let single: Bool

    init(battery: Battery, bank: AssessmentBank = .shared, avoidIds: Set<String> = [], startAt subtestId: String? = nil, only: String? = nil) {
        self.battery = battery
        self.bank = bank
        let all = bank.subtests(for: battery)
        if let only, let spec = all.first(where: { $0.id == only }) {
            self.subtests = [spec]
            self.single = true
        } else {
            self.subtests = all
            self.single = false
        }
        self.avoidIds = avoidIds
        if !single, let subtestId, let i = subtests.firstIndex(where: { $0.id == subtestId }) { subtestIndex = i }
    }

    // MARK: Derived

    var subtest: SubtestSpec { subtests[min(subtestIndex, subtests.count - 1)] }
    var questionNumber: Int { answered.count + 1 }
    var spanConditionsForSubtest: [String] { subtest.spanConditions ?? Self.spanConditions }
    var speedWindowMs: Int { subtest.windowMs ?? 120_000 }

    /// Progress through the whole battery, for the thin line at the top.
    var overallProgress: Double {
        guard !subtests.isEmpty else { return 0 }
        var within = 0.0
        if subtest.isSpan {
            let conds = spanConditionsForSubtest
            within = Double(conds.firstIndex(of: span.condition) ?? 0) / Double(max(1, conds.count))
        } else if subtest.isSpeed, let started = speed.startedAt {
            within = min(1, Date.now.timeIntervalSince(started) * 1000 / Double(speedWindowMs))
        } else if let q = subtest.questions, q > 0 {
            within = Double(answered.count) / Double(q)
        }
        return (Double(subtestIndex) + within) / Double(subtests.count)
    }

    var spanConditionLabel: String {
        switch span.condition {
        case "backward": "Digits · backward"
        case "sequencing": "Digits · in order"
        default: "Digits · forward"
        }
    }

    var spanPrompt: String {
        switch span.condition {
        case "backward": "Type them in reverse"
        case "sequencing": "Type them from smallest to largest"
        default: "Type them back in the same order"
        }
    }

    // MARK: Flow

    /// "Begin" on a subtest brief.
    func begin() {
        guard phase == .brief else { return }
        if subtest.isSpan { span = SpanState(); spanShow() }
        else if subtest.isSpeed { speed = SpeedState(); speedStartWindow(); speedTrial() }
        else { answered = []; pickNext() }
    }

    private func invalidateTimers() { timerGeneration += 1 }

    private func after(_ ms: Int, _ action: @escaping @MainActor () -> Void) {
        let generation = timerGeneration
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(ms))
            guard generation == self.timerGeneration else { return }
            action()
        }
    }

    // MARK: Adaptive items

    private var subtestPool: [BankItem] {
        guard let kinds = subtest.kinds else { return bank.items }
        return bank.items.filter { kinds.contains($0.kind) }
    }

    private func pickNext() {
        let theta = answered.isEmpty ? 0 : IRT.eap(answered.map { IRT.Response(a: $0.item.a, b: $0.item.b, correct: $0.correct) }).theta
        let administered = Set(answered.map(\.item.id))
        let unadministered = subtestPool.filter { !administered.contains($0.id) }
        let fresh = unadministered.filter { !avoidIds.contains($0.id) }
        let pool = fresh.count >= Self.minFreshPool ? fresh : unadministered
        var available = pool
        if let kinds = subtest.kinds, kinds.count > 1 {
            var served: [String: Int] = [:]
            for a in answered { served[a.item.kind, default: 0] += 1 }
            let fewest = kinds.map { served[$0] ?? 0 }.min() ?? 0
            let wanted = Set(kinds.filter { (served[$0] ?? 0) == fewest })
            let balanced = pool.filter { wanted.contains($0.kind) }
            if balanced.count >= 3 { available = balanced }
        }
        guard let item = IRT.selectNext(theta: theta, from: available, topCandidates: 5) else {
            finishSubtest()
            return
        }
        currentItem = item
        currentOrder = Array(item.options.indices).shuffled()
        questionLimitMs = bank.timeLimitMs(for: item, in: subtest)
        questionStartedAt = .now
        phase = .item
        invalidateTimers()
        after(questionLimitMs) { [weak self] in
            guard let self, self.phase == .item else { return }
            self.answer(displayIndex: nil)
        }
    }

    /// The option at a display position, or nil for a timeout.
    func answer(displayIndex: Int?) {
        guard phase == .item, let item = currentItem else { return }
        invalidateTimers()
        let chosen: Int? = displayIndex.flatMap { currentOrder.indices.contains($0) ? currentOrder[$0] : nil }
        let ms = Int(Date.now.timeIntervalSince(questionStartedAt) * 1000)
        answered.append(Answered(item: item, answerIndex: chosen, correct: chosen == item.answerIndex, ms: ms))
        let target = subtest.questions ?? 20
        if answered.count >= target { finishSubtest(); return }
        pickNext()
    }

    // MARK: Digit span

    private func spanShow() {
        let length = span.length
        if span.condition == "sequencing" {
            span.current = Array(Array(0...9).shuffled().prefix(min(length, 10)))
        } else {
            span.current = (0..<length).map { _ in Int.random(in: 0...9) }
        }
        span.entry = []
        phase = .spanShow
        invalidateTimers()
        after(800 + length * 420) { [weak self] in
            guard let self, self.phase == .spanShow else { return }
            self.phase = .spanEntry
        }
    }

    func spanKey(_ digit: Int) {
        guard phase == .spanEntry, span.entry.count < span.current.count else { return }
        span.entry.append(digit)
    }

    func spanDelete() {
        guard phase == .spanEntry, !span.entry.isEmpty else { return }
        span.entry.removeLast()
    }

    func spanSubmit() {
        guard phase == .spanEntry else { return }
        let correct = span.entry == span.expected
        if correct {
            span.best = max(span.best, span.length)
            span.misses = 0
            if span.length >= Self.spanMax { span.ceiling = true } else { span.length += 1 }
        } else {
            span.misses += 1
        }
        phase = .spanVerdict(correct: correct)
        invalidateTimers()
        let done = span.misses >= Self.spanLives || span.ceiling
        if !done { after(750) { [weak self] in self?.spanShow() }; return }
        span.bests[span.condition] = span.best
        let conditions = spanConditionsForSubtest
        if let i = conditions.firstIndex(of: span.condition), i + 1 < conditions.count {
            let next = conditions[i + 1]
            after(900) { [weak self] in
                guard let self else { return }
                self.span.condition = next
                self.span.best = 0
                self.span.length = Self.spanStart
                self.span.misses = 0
                self.span.ceiling = false
                self.spanShow()
            }
            return
        }
        after(750) { [weak self] in self?.finishSubtest() }
    }

    // MARK: Symbol match

    private func speedStartWindow() {
        speed.startedAt = .now
        let generation = timerGeneration
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(speedWindowMs))
            guard generation == self.timerGeneration, self.subtest.isSpeed, self.phase == .speedTrial else { return }
            self.finishSubtest()
        }
    }

    private func speedTrial() {
        guard let started = speed.startedAt else { return }
        if Date.now.timeIntervalSince(started) * 1000 >= Double(speedWindowMs) { finishSubtest(); return }
        let same = Bool.random()
        let left = Self.speedSymbols.randomElement()!
        let right = same ? left : Self.speedSymbols.filter { $0 != left }.randomElement()!
        speed.left = left
        speed.right = right
        speed.expectedSame = same
        speed.accepting = true
        phase = .speedTrial
    }

    func speedAnswer(same: Bool) {
        guard phase == .speedTrial, speed.accepting else { return }
        speed.accepting = false
        if same == speed.expectedSame { speed.correct += 1 } else { speed.incorrect += 1 }
        speed.trials += 1
        // The window timer keeps its own generation; a trial gap must not cancel it.
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(140))
            guard self.phase == .speedTrial, !self.speed.accepting else { return }
            self.speedTrial()
        }
    }

    // MARK: Finishing

    /// Ends the running subtest and banks what was answered. A subtest with no
    /// data records no theta and drops out of its index (scoring an empty run
    /// would be exactly 100).
    func finishSubtest(abandoned: Bool = false) {
        invalidateTimers()
        let s = subtest
        var result = SubtestResult(subtestId: s.id, index: s.index, theta: nil, se: nil, score: nil,
                                   answered: 0, count: nil, partial: false, abandoned: abandoned, detail: nil)
        if s.isSpan {
            let bests = span.bests
            let digit = bests["forward"].map(Double.init)
            let spatialParts = ["backward", "sequencing"].compactMap { bests[$0] }.map { Double($0 + 1) }
            let spatial = spatialParts.isEmpty ? nil : spatialParts.reduce(0, +) / Double(spatialParts.count)
            if let wm = Scoring.workingMemory(digit: digit, spatial: spatial) {
                result.theta = wm.theta
                result.score = wm.score
            }
            result.answered = bests.count
            result.detail = bests.reduce(into: [:]) { $0[$1.key] = Double($1.value) }
        } else if s.isSpeed {
            let windowMs = speed.startedAt.map { Date.now.timeIntervalSince($0) * 1000 }
            if let ps = Scoring.processingSpeed(correct: speed.correct, incorrect: speed.incorrect, windowMs: windowMs) {
                result.theta = ps.theta
                result.score = ps.score
                result.detail = ["correct": Double(speed.correct), "incorrect": Double(speed.incorrect),
                                 "net": Double(ps.corrected), "accuracy": (ps.accuracy * 100).rounded()]
            }
            result.answered = speed.trials
        } else if !answered.isEmpty {
            let estimate = IRT.eap(answered.map { IRT.Response(a: $0.item.a, b: $0.item.b, correct: $0.correct) })
            result.theta = estimate.theta
            result.se = estimate.se
            result.score = Scoring.indexScore(theta: estimate.theta)
            result.answered = answered.count
            result.count = answered.count
            allResponses += answered.map { ItemResponse(subtestId: s.id, itemId: $0.item.id, answerIndex: $0.answerIndex, correct: $0.correct, ms: $0.ms) }
        }
        if let q = s.questions, q > 0 { result.partial = result.answered < q }
        results.append(result)

        answered = []
        currentItem = nil
        if single {
            phase = .done
        } else if subtestIndex + 1 >= subtests.count {
            finishMeasurement()
        } else {
            subtestIndex += 1
            phase = .brief
        }
    }

    private func finishMeasurement() {
        report = Self.report(battery: battery, results: results, responses: allResponses,
                             durationMs: Int(Date.now.timeIntervalSince(startedAt) * 1000))
        phase = .computing
        after(620 * max(1, report?.indices.count ?? 1) + 900) { [weak self] in self?.phase = .done }
    }

    /// Scores a set of subtest results: indices, composites, the full-scale
    /// score. Used at the end of a battery run and by "Get results" on a
    /// measurement taken one subtest at a time.
    static func report(battery: Battery, results: [SubtestResult], responses: [ItemResponse], durationMs: Int) -> SittingReport {
        var indices: [Ability: IndexResult] = [:]
        var errors: [Double] = []
        for ability in Ability.allCases {
            let parts = results.filter { $0.index == ability.rawValue && $0.theta != nil }
            guard !parts.isEmpty else { continue }
            let theta = parts.compactMap(\.theta).reduce(0, +) / Double(parts.count)
            let se = Scoring.compositeStandardError(parts.compactMap(\.se))
            if let se { errors.append(se) }
            let score = Scoring.indexScore(theta: theta)
            let ci = se.map { Scoring.confidenceInterval(theta: theta, se: $0) }
            indices[ability] = IndexResult(
                score: score, percentile: Scoring.percentile(score: score),
                ciLow: ci?.lowerBound, ciHigh: ci?.upperBound,
                se: se.map { ($0 * 1000).rounded() / 1000 },
                reliability: Scoring.reliability(fromStandardError: se) ?? Scoring.referenceReliability[ability],
                count: parts.compactMap(\.count).reduce(0, +) == 0 ? nil : parts.compactMap(\.count).reduce(0, +),
                subtests: parts.map(\.subtestId),
                partial: parts.contains { $0.partial || $0.abandoned },
                detail: parts.first { $0.detail != nil }?.detail)
        }
        let composites = Scoring.composites(from: indices)
        let fsiq = composites[.fsiq]
        let compositeSe = Scoring.compositeStandardError(errors) ?? 0.3
        let score = fsiq?.score ?? 100
        let theta = fsiq?.theta ?? 0
        let ci = fsiq.map { $0.ciLow...$0.ciHigh } ?? Scoring.confidenceInterval(theta: theta, se: compositeSe)
        return SittingReport(
            id: "cat-\(Int(Date.now.timeIntervalSince1970 * 1000))",
            battery: battery.rawValue, completedAt: .now,
            durationMs: durationMs,
            theta: (theta * 1000).rounded() / 1000, se: (compositeSe * 1000).rounded() / 1000,
            score: score, percentile: Scoring.percentile(score: score), descriptor: Scoring.descriptor(score: score),
            ciLow: ci.lowerBound, ciHigh: ci.upperBound,
            composites: composites, indices: indices, subtests: results, responses: responses)
    }

    /// Leaving mid-sitting throws the sitting away; nothing partial is scored.
    func abandon() {
        invalidateTimers()
        phase = .done
    }
}
