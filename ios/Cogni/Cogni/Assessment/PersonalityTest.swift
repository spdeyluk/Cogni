import Foundation

// The personality test: the Mini-IPIP (Donnellan, Oswald, Baird & Lucas,
// 2006), 20 statements for the Big Five, four each. IPIP items are in the
// public domain for any use, commercial included (ipip.ori.org, checked
// 2026-12-29). Wording and keying are from its key page; do not edit them.
//
// A result says where someone's answers lie between two poles. It is not a
// score out of a hundred, no end is better, and there are no norms in here:
// never show a percentile or "higher than N% of people" from this.

enum PersonalityTrait: String, Codable, CaseIterable, Identifiable {
    case extraversion, agreeableness, conscientiousness, stability, imagination
    var id: String { rawValue }

    var title: String {
        switch self {
        case .extraversion: "Extraversion"
        case .agreeableness: "Agreeableness"
        case .conscientiousness: "Conscientiousness"
        case .stability: "Emotional stability"
        case .imagination: "Imagination"
        }
    }

    /// What the two ends are called, low end first. Neither is the good one.
    var poles: (low: String, high: String) {
        switch self {
        case .extraversion: ("Reserved", "Outgoing")
        case .agreeableness: ("Matter-of-fact", "Warm")
        case .conscientiousness: ("Spontaneous", "Organised")
        case .stability: ("Sensitive", "Steady")
        case .imagination: ("Practical", "Imaginative")
        }
    }
}

struct PersonalityItem: Identifiable, Hashable {
    let id: String
    let text: String
    let trait: PersonalityTrait
    /// true: agreeing points to the trait's high end.
    let positive: Bool
}

enum PersonalityTest {
    /// Bump when items or scoring change, so old results stay comparable.
    static let version = 1

    /// IPIP's usual scale (its 50-item sample form); the Mini-IPIP key page
    /// names none.
    static let answers = ["Very inaccurate", "Moderately inaccurate", "Neither accurate nor inaccurate",
                          "Moderately accurate", "Very accurate"]

    /// In the order asked: the five traits take turns. The source scores
    /// neuroticism; it is turned over here into emotional stability.
    static let items: [PersonalityItem] = [
        .init(id: "e1", text: "Am the life of the party.", trait: .extraversion, positive: true),
        .init(id: "a1", text: "Sympathize with others' feelings.", trait: .agreeableness, positive: true),
        .init(id: "c1", text: "Get chores done right away.", trait: .conscientiousness, positive: true),
        .init(id: "s1", text: "Have frequent mood swings.", trait: .stability, positive: false),
        .init(id: "i1", text: "Have a vivid imagination.", trait: .imagination, positive: true),
        .init(id: "e2", text: "Don't talk a lot.", trait: .extraversion, positive: false),
        .init(id: "a2", text: "Am not interested in other people's problems.", trait: .agreeableness, positive: false),
        .init(id: "c2", text: "Often forget to put things back in their proper place.", trait: .conscientiousness, positive: false),
        .init(id: "s2", text: "Am relaxed most of the time.", trait: .stability, positive: true),
        .init(id: "i2", text: "Am not interested in abstract ideas.", trait: .imagination, positive: false),
        .init(id: "e3", text: "Talk to a lot of different people at parties.", trait: .extraversion, positive: true),
        .init(id: "a3", text: "Feel others' emotions.", trait: .agreeableness, positive: true),
        .init(id: "c3", text: "Like order.", trait: .conscientiousness, positive: true),
        .init(id: "s3", text: "Get upset easily.", trait: .stability, positive: false),
        .init(id: "i3", text: "Have difficulty understanding abstract ideas.", trait: .imagination, positive: false),
        .init(id: "e4", text: "Keep in the background.", trait: .extraversion, positive: false),
        .init(id: "a4", text: "Am not really interested in others.", trait: .agreeableness, positive: false),
        .init(id: "c4", text: "Make a mess of things.", trait: .conscientiousness, positive: false),
        .init(id: "s4", text: "Seldom feel blue.", trait: .stability, positive: true),
        .init(id: "i4", text: "Do not have a good imagination.", trait: .imagination, positive: false),
    ]

    /// `responses`: item id to the answer's index in `answers`. nil until
    /// every item has a valid answer; a half-finished test has no result.
    static func result(_ responses: [String: Int], date: Date = .now) -> PersonalityResult? {
        var positions: [PersonalityTrait: Double] = [:]
        for trait in PersonalityTrait.allCases {
            let own = items.filter { $0.trait == trait }
            var sum = 0
            for item in own {
                guard let answer = responses[item.id], answers.indices.contains(answer) else { return nil }
                sum += item.positive ? answer : answers.count - 1 - answer
            }
            positions[trait] = Double(sum) / Double(own.count * (answers.count - 1))
        }
        return PersonalityResult(date: date, version: version, positions: positions, responses: responses)
    }
}

struct PersonalityResult: Codable, Hashable, Identifiable {
    var id = UUID()
    var date: Date
    var version: Int
    /// 0 (all the way to the low end) ... 1 (all the way to the high end).
    var positions: [PersonalityTrait: Double]
    var responses: [String: Int]

    /// One plain line for a trait, careful in the middle, where four
    /// statements cannot tell the two ends apart.
    func line(_ trait: PersonalityTrait) -> String {
        let p = positions[trait] ?? 0.5
        switch p {
        case ..<0.2: return "Clearly \(trait.poles.low.lowercased())"
        case ..<0.4: return "Leaning \(trait.poles.low.lowercased())"
        case ...0.6: return "In between"
        case ...0.8: return "Leaning \(trait.poles.high.lowercased())"
        default: return "Clearly \(trait.poles.high.lowercased())"
        }
    }
}

/// Finished personality tests, oldest first, in Application Support like the
/// measurements. On the device only: these answers are private.
enum PersonalityStore {
    private static var url: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("personality.json")
    }

    static func load() -> [PersonalityResult] {
        guard let data = try? Data(contentsOf: url) else { return [] }
        return (try? JSONDecoder().decode([PersonalityResult].self, from: data)) ?? []
    }

    static func save(_ results: [PersonalityResult]) {
        guard let data = try? JSONEncoder().encode(results) else { return }
        try? data.write(to: url, options: .atomic)
    }
}
