import Foundation

// What a finished sitting leaves behind: the web's sessionRecord, typed.

struct ItemResponse: Codable, Hashable {
    var subtestId: String
    var itemId: String
    var answerIndex: Int?       // bank-space; nil = timed out
    var correct: Bool
    var ms: Int
}

struct SubtestResult: Codable, Hashable {
    var subtestId: String
    var index: String
    var theta: Double?
    var se: Double?
    var score: Int?
    var answered: Int
    var count: Int?
    var partial: Bool
    var abandoned: Bool
    var detail: [String: Double]?
}

struct SittingReport: Codable, Hashable, Identifiable {
    var id: String
    var battery: String
    var completedAt: Date
    var durationMs: Int
    var theta: Double
    var se: Double
    var score: Int
    var percentile: Double
    var descriptor: String
    var ciLow: Int
    var ciHigh: Int
    var composites: [Scoring.CompositeKey: Scoring.Composite]
    var indices: [Ability: IndexResult]
    var subtests: [SubtestResult]
    var responses: [ItemResponse]
    var provisional = true

    var batteryKind: Battery { Battery(rawValue: battery) ?? .full }
    var minutes: Int { max(1, Int((Double(durationMs) / 60_000).rounded())) }
}
