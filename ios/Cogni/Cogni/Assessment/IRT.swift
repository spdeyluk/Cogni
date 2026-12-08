import Foundation

// 2PL item response theory, ported from src/core/assessments/irt.js. Pure maths.
enum IRT {
    struct Response { var a: Double; var b: Double; var correct: Bool }

    static func probability(theta: Double, a: Double, b: Double) -> Double {
        1 / (1 + exp(-a * (theta - b)))
    }

    static func information(theta: Double, a: Double, b: Double) -> Double {
        let p = probability(theta: theta, a: a, b: b)
        return a * a * p * (1 - p)
    }

    private static func normalPdf(_ x: Double) -> Double { exp(-0.5 * x * x) / (2 * Double.pi).squareRoot() }

    static let grid: [Double] = {
        let steps = 121
        let step = 8.0 / Double(steps - 1)
        return (0..<steps).map { -4 + Double($0) * step }
    }()

    /// Expected-a-posteriori ability with a N(0,1) prior over a 121-point grid.
    static func eap(_ responses: [Response]) -> (theta: Double, se: Double) {
        let weights = grid.map { theta -> Double in
            var likelihood = normalPdf(theta)
            for r in responses {
                let p = probability(theta: theta, a: r.a, b: r.b)
                likelihood *= r.correct ? p : 1 - p
            }
            return likelihood
        }
        let total = weights.reduce(0, +)
        guard total > 0 else { return (0, 1) }
        var theta = 0.0
        for (i, g) in grid.enumerated() { theta += g * weights[i] }
        theta /= total
        var variance = 0.0
        for (i, g) in grid.enumerated() { variance += (g - theta) * (g - theta) * weights[i] }
        variance /= total
        return (theta, variance.squareRoot())
    }

    /// Most informative item at theta, chosen at random among the top few so no
    /// two sittings walk the same path.
    static func selectNext(theta: Double, from items: [BankItem], topCandidates: Int = 5) -> BankItem? {
        guard !items.isEmpty else { return nil }
        let ranked = items
            .map { ($0, information(theta: theta, a: $0.a, b: $0.b)) }
            .sorted { $0.1 > $1.1 }
        let pool = ranked.prefix(min(topCandidates, ranked.count))
        return pool.randomElement()?.0
    }
}
