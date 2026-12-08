import Foundation

// The IQ test's content, exported from the web (scripts/export-item-bank.mjs →
// Resources/assessment.json): the same 212 curated items, the same two
// batteries, the same per-domain time limits. Nothing here is generated at
// run time, so a sitting on the phone and a sitting on the site are the same test.

struct Glyph: Codable, Hashable {
    var s: String          // shape
    var x: Double = 0.5
    var y: Double = 0.5
    var sz: Double = 0.55  // size as a fraction of the cell
    var r: Double = 0      // rotation in degrees
    var filled: Bool = true

    enum CodingKeys: String, CodingKey { case s, x, y, sz, r, f }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        s = try c.decode(String.self, forKey: .s)
        x = try c.decodeIfPresent(Double.self, forKey: .x) ?? 0.5
        y = try c.decodeIfPresent(Double.self, forKey: .y) ?? 0.5
        sz = try c.decodeIfPresent(Double.self, forKey: .sz) ?? 0.55
        r = try c.decodeIfPresent(Double.self, forKey: .r) ?? 0
        if let n = try? c.decodeIfPresent(Double.self, forKey: .f) { filled = n != 0 }
        else if let b = try? c.decodeIfPresent(Bool.self, forKey: .f) { filled = b }
        else { filled = true }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(s, forKey: .s); try c.encode(x, forKey: .x); try c.encode(y, forKey: .y)
        try c.encode(sz, forKey: .sz); try c.encode(r, forKey: .r); try c.encode(filled ? 1 : 0, forKey: .f)
    }
}

typealias Cell = [Glyph]

struct MatrixSpec: Codable, Hashable {
    var cells: [Cell?]          // nine, the last one null (the question mark)
    var optionCells: [Cell]
}

struct FigureSpec: Codable, Hashable {
    var target: Cell
    var optionCells: [Cell]
}

struct WeightsSpec: Codable, Hashable {
    struct Scale: Codable, Hashable {
        var left: Cell
        var right: Cell?        // nil = the unknown pan
    }
    var scales: [Scale]
    var optionCells: [Cell]
}

struct BankItem: Codable, Identifiable, Hashable {
    var id: String
    var domain: String          // fluid, verbal, quant, spatial, weights
    var kind: String            // matrix, series, vocabulary, …
    var prompt: String
    var options: [String]
    var answerIndex: Int
    var a: Double
    var b: Double
    var matrix: MatrixSpec?
    var figure: FigureSpec?
    var weights: WeightsSpec?

    var isVisual: Bool { matrix != nil || figure != nil || weights != nil }
    /// A lone word is a vocabulary item; the question has to say what to do with it.
    var isLoneWord: Bool {
        domain == "verbal" && prompt.range(of: #"^[A-Za-z][A-Za-z-]*$"#, options: .regularExpression) != nil
    }
}

struct SubtestSpec: Codable, Identifiable, Hashable {
    var id: String
    var index: String           // vci, fri, vsi, qri, wmi, psi
    var name: String
    var kinds: [String]?
    var questions: Int?
    var secondsPerQuestion: Int?
    var timeLimitMs: Int?
    var engine: String?         // "span" | "speed" | nil (adaptive items)
    var spanConditions: [String]?
    var windowMs: Int?
    var summary: String
    var instructions: String

    var ability: Ability { Ability(rawValue: index) ?? .fri }
    var isSpan: Bool { engine == "span" }
    var isSpeed: Bool { engine == "speed" }

    /// Rough minutes, the way the site estimates them (measurement.js subtestMinutes).
    var minutes: Int {
        if isSpan { let n = spanConditions?.count ?? 3; return n >= 3 ? 5 : n == 2 ? 3 : 2 }
        if isSpeed { return max(1, Int((Double(windowMs ?? 120_000) / 60_000).rounded())) }
        let seconds = Double((questions ?? 0) * (secondsPerQuestion ?? 45))
        return max(2, Int((seconds / 2 / 60).rounded()))
    }
}

struct AssessmentBank: Codable {
    var domainTimeLimitsMs: [String: Int]
    var batteries: [String: [SubtestSpec]]
    var items: [BankItem]

    static let shared: AssessmentBank = {
        guard let url = Bundle.main.url(forResource: "assessment", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let bank = try? JSONDecoder().decode(AssessmentBank.self, from: data)
        else { return AssessmentBank(domainTimeLimitsMs: [:], batteries: [:], items: []) }
        return bank
    }()

    func subtests(for battery: Battery) -> [SubtestSpec] { batteries[battery.rawValue] ?? [] }
    func item(_ id: String) -> BankItem? { items.first { $0.id == id } }
    func timeLimitMs(for item: BankItem, in subtest: SubtestSpec) -> Int {
        subtest.timeLimitMs ?? domainTimeLimitsMs[item.domain] ?? 60_000
    }
}
