import Foundation

// The scoring half of src/core/assessments/measurement.js: index scores on the
// mean-100 / SD-15 scale, the span and speed references, g-weighted composites
// with a true-score interval, percentiles and the plain-language bands.
//
// Everything here is PROVISIONAL: the item parameters are author estimates and
// the span/speed references are published-typical values, not a norming
// sample. The report says so.
enum Scoring {
    static let mean = 100.0
    static let sd = 15.0

    static func clamp(_ v: Double, _ lo: Double, _ hi: Double) -> Double { min(max(v, lo), hi) }

    static func indexScore(theta: Double) -> Int { Int((mean + sd * theta).rounded()) }

    // MARK: Working memory

    struct SpanReference { var mean: Double; var sd: Double }
    static let digitReference = SpanReference(mean: 7, sd: 1.5)
    static let spatialReference = SpanReference(mean: 5, sd: 1.5)

    static func spanTheta(_ span: Double, _ ref: SpanReference) -> Double { clamp((span - ref.mean) / ref.sd, -4, 4) }

    /// Averages whichever of the two spans were measured. nil when neither was.
    static func workingMemory(digit: Double?, spatial: Double?) -> (theta: Double, score: Int)? {
        var parts: [Double] = []
        if let digit { parts.append(spanTheta(digit, digitReference)) }
        if let spatial { parts.append(spanTheta(spatial, spatialReference)) }
        guard !parts.isEmpty else { return nil }
        let theta = parts.reduce(0, +) / Double(parts.count)
        return (theta, indexScore(theta: theta))
    }

    // MARK: Processing speed

    static let speedWindowMs = 120_000.0
    static let speedCorrectedMean = 45.0
    static let speedCorrectedSd = 12.0

    struct SpeedResult { var theta: Double; var score: Int; var corrected: Int; var attempted: Int; var accuracy: Double }

    static func processingSpeed(correct: Int, incorrect: Int, windowMs: Double?) -> SpeedResult? {
        let attempted = correct + incorrect
        guard attempted > 0 else { return nil }
        let corrected = correct - incorrect
        let elapsed = (windowMs ?? 0) > 0 ? windowMs! : speedWindowMs
        let rate = Double(corrected) * (speedWindowMs / elapsed)
        let theta = clamp((rate - speedCorrectedMean) / speedCorrectedSd, -4, 4)
        return SpeedResult(theta: theta, score: indexScore(theta: theta), corrected: corrected,
                           attempted: attempted, accuracy: Double(correct) / Double(attempted))
    }

    // MARK: Errors and intervals

    static func compositeStandardError(_ errors: [Double]) -> Double? {
        let values = errors.filter { $0 > 0 }
        guard !values.isEmpty else { return nil }
        let meanVariance = values.reduce(0) { $0 + $1 * $1 } / Double(values.count * values.count)
        return meanVariance.squareRoot()
    }

    static func confidenceInterval(theta: Double, se: Double, z: Double = 1.96) -> ClosedRange<Int> {
        indexScore(theta: theta - z * se)...indexScore(theta: theta + z * se)
    }

    static func reliability(fromStandardError se: Double?) -> Double? {
        guard let se, se > 0 else { return nil }
        return (clamp(1 / (1 + se * se), 0.5, 0.97) * 1000).rounded() / 1000
    }

    // MARK: Composites (the Compositator way)

    static let gLoadings: [Ability: Double] = [.vci: 0.91, .fri: 0.81, .vsi: 0.64, .qri: 0.84, .wmi: 0.72, .psi: 0.68]
    static let referenceReliability: [Ability: Double] = [.vci: 0.91, .fri: 0.89, .vsi: 0.88, .qri: 0.93, .wmi: 0.92, .psi: 0.87]

    enum CompositeKey: String, Codable, CaseIterable {
        case fsiq, gai, cpi
        var short: String { rawValue.uppercased() }
        var name: String {
            switch self {
            case .fsiq: "Full Scale IQ"
            case .gai: "General Ability Index"
            case .cpi: "Cognitive Proficiency Index"
            }
        }
        var indices: [Ability] {
            switch self {
            case .fsiq: [.vci, .fri, .vsi, .qri, .wmi, .psi]
            case .gai: [.vci, .fri, .vsi, .qri]
            case .cpi: [.wmi, .psi]
            }
        }
    }

    struct Composite: Codable, Hashable {
        var key: CompositeKey
        var score: Int
        var theta: Double
        var gLoading: Double
        var reliability: Double
        var sem: Double
        var ciLow: Int
        var ciHigh: Int
        var percentile: Double
        var indices: [Ability]
    }

    struct CompositePart { var key: Ability; var score: Int; var reliability: Double? }

    static func weightedComposite(_ key: CompositeKey, parts: [CompositePart], z: Double = 1.96) -> Composite? {
        struct Row { var key: Ability; var g: Double; var z: Double; var rel: Double }
        let rows = parts.compactMap { part -> Row? in
            guard let g = gLoadings[part.key] else { return nil }
            return Row(key: part.key, g: g, z: (Double(part.score) - mean) / sd,
                       rel: part.reliability ?? referenceReliability[part.key] ?? 0.9)
        }
        guard !rows.isEmpty else { return nil }
        var numerator = 0.0, variance = 0.0, gNumerator = 0.0, relNumerator = 0.0
        for (i, row) in rows.enumerated() {
            numerator += row.g * row.z
            variance += row.g * row.g
            gNumerator += row.g * row.g
            relNumerator += row.g * row.g * row.rel
            for j in (i + 1)..<max(i + 1, rows.count) where j < rows.count {
                let cov = 2 * row.g * rows[j].g * (row.g * rows[j].g)
                variance += cov
                relNumerator += cov
            }
        }
        let sdC = variance.squareRoot()
        let theta = numerator / sdC
        let raw = mean + sd * theta
        let reliability = clamp(relNumerator / variance, 0, 0.999)
        let gLoading = gNumerator / sdC
        let sem = sd * max(0, 1 - reliability).squareRoot()
        let trueScore = mean + reliability * (raw - mean)
        let half = z * sd * max(0, reliability * (1 - reliability)).squareRoot()
        let score = Int(raw.rounded())
        return Composite(key: key, score: score, theta: (theta * 1000).rounded() / 1000,
                         gLoading: (gLoading * 100).rounded() / 100, reliability: (reliability * 1000).rounded() / 1000,
                         sem: (sem * 10).rounded() / 10, ciLow: Int((trueScore - half).rounded(.down)),
                         ciHigh: Int((trueScore + half).rounded(.up)), percentile: percentile(score: score),
                         indices: rows.map(\.key))
    }

    /// FSIQ always (from whatever indices exist); GAI and CPI only when every index they need is present.
    static func composites(from indices: [Ability: IndexResult]) -> [CompositeKey: Composite] {
        var out: [CompositeKey: Composite] = [:]
        for key in CompositeKey.allCases {
            let parts = key.indices.compactMap { ability -> CompositePart? in
                guard let r = indices[ability] else { return nil }
                return CompositePart(key: ability, score: r.score, reliability: r.reliability)
            }
            guard let c = weightedComposite(key, parts: parts) else { continue }
            if key == .fsiq || c.indices.count == key.indices.count { out[key] = c }
        }
        return out
    }

    // MARK: Percentiles and words

    /// Percentile on the normal curve (Abramowitz & Stegun 7.1.26), one decimal.
    static func percentile(score: Int) -> Double {
        let z = (Double(score) - mean) / sd
        let sign: Double = z < 0 ? -1 : 1
        let x = abs(z) / 2.0.squareRoot()
        let t = 1 / (1 + 0.3275911 * x)
        let y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-x * x)
        let cdf = 0.5 * (1 + sign * y)
        return (clamp(cdf * 100, 0.1, 99.9) * 10).rounded() / 10
    }

    static func descriptor(score: Int) -> String {
        switch score {
        case 130...: "Very high"
        case 120...: "High"
        case 110...: "Above average"
        case 90...: "Average"
        case 80...: "Below average"
        case 70...: "Low"
        default: "Very low"
        }
    }

    struct Band { var label: String; var share: String }
    static func band(score: Int) -> Band {
        switch score {
        case ...74: Band(label: "Uncertain", share: "Bottom 4%")
        case ...80: Band(label: "Foundational", share: "5%")
        case ...90: Band(label: "Approaching average", share: "16%")
        case ...109: Band(label: "Average", share: "50%")
        case ...120: Band(label: "Above average", share: "16%")
        case ...135: Band(label: "Significantly above average", share: "8%")
        default: Band(label: "Far above average", share: "Top 1%")
        }
    }

    /// "1 in N" for the rarer tail.
    static func rarity(percentile: Double) -> (oneIn: Int, top: Bool) {
        let p = clamp(percentile, 0.1, 99.9)
        let share = p >= 50 ? (100 - p) / 100 : p / 100
        return (max(2, Int((1 / share).rounded())), p >= 50)
    }

    struct Shape { var kind: String; var spread: Int; var strongest: Ability; var weakest: Ability; var representative: Bool }
    static func profileShape(_ indices: [Ability: IndexResult]) -> Shape? {
        let ranked = Ability.allCases.compactMap { a in indices[a].map { (a, $0.score) } }.sorted { $0.1 > $1.1 }
        guard ranked.count >= 2, let first = ranked.first, let last = ranked.last else { return nil }
        let spread = first.1 - last.1
        return Shape(kind: spread >= 30 ? "spiky" : spread >= 15 ? "uneven" : "even", spread: spread,
                     strongest: first.0, weakest: last.0, representative: spread < 23)
    }
}

// One index's record in a finished sitting.
struct IndexResult: Codable, Hashable {
    var score: Int
    var percentile: Double
    var ciLow: Int?
    var ciHigh: Int?
    var se: Double?
    var reliability: Double?
    var count: Int?
    var subtests: [String]
    var partial: Bool
    var detail: [String: Double]?   // span bests, speed counts
}
