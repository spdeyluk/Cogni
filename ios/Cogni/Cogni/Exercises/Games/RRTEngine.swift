import Foundation

// Relational Reasoning: the rules, premise generation, adaptivity and scoring,
// ported from src/core/exercises/relationalReasoning.js and the RRT helpers in
// src/app/main.js (calculateRrtDifficulty, calculateWeightedScore). Pure
// values; the view drives it.

enum RRTMode: String, CaseIterable, Hashable {
    case distinction, linear, space2d, space3d

    var title: String {
        switch self {
        case .distinction: "Distinction"
        case .linear: "Linear"
        case .space2d: "2D space"
        case .space3d: "3D space"
        }
    }

    /// The site's mode panels ("A is the same as B / A is opposite to B" ...).
    var example: String {
        switch self {
        case .distinction: "A is same as B, A is opposite of B"
        case .linear: "A is left of B, A is right of B"
        case .space2d: "A is south-west of B"
        case .space3d: "A is above and north of B"
        }
    }

    /// calculateRrtDifficulty's mode weights.
    var difficultyWeight: Double {
        switch self {
        case .distinction: 1
        case .linear: 1.15
        case .space2d: 1.35
        case .space3d: 1.65
        }
    }

    /// rrtStackPriorities: the weight a mode gets in the mix when switched on.
    var stackPriority: Int {
        switch self {
        case .distinction: 150
        case .linear: 120
        case .space2d: 180
        case .space3d: 180
        }
    }
}

enum RRTVocabulary: String, CaseIterable, Hashable {
    // Order matters: it is the DOM order of the site's vocabulary checkboxes,
    // which decides the "first" vocabulary the difficulty score looks at.
    case meaningful, emoji, nonsense, garbage

    var title: String {
        switch self {
        case .meaningful: "Real words"
        case .emoji: "Emojis"
        case .nonsense: "Nonsense words"
        case .garbage: "Garbage words"
        }
    }

    var sample: String {
        switch self {
        case .meaningful: "atlas, river, falcon"
        case .emoji: "🌊  🦊  🪐"
        case .nonsense: "BEK, TOZ, MAV"
        case .garbage: "X7Q, 4KD, ZB9"
        }
    }

    // Deliberately large: a trial uses only a handful of terms, so a short list
    // makes every trial look like the last one even though the relations differ.
    static let meaningfulWords = [
        "atlas", "nova", "river", "stone", "ember", "orbit", "signal", "field",
        "vector", "prism", "anchor", "beacon", "canyon", "delta", "echo", "falcon",
        "glacier", "harbor", "ingot", "jungle", "kernel", "lantern", "meadow", "nebula",
        "onyx", "pillar", "quartz", "raven", "summit", "tundra", "umbra", "valley",
        "willow", "xenon", "yarrow", "zenith", "basalt", "cinder", "dune", "fjord",
        "granite", "hollow", "island", "juniper", "kelp", "lagoon", "marsh", "needle"
    ]

    static let emojiWords = [
        "☀️", "🌙", "⭐", "⚡", "🌊", "🍃", "💎", "🔥", "☁️", "☄️",
        "🌱", "🌵", "🍀", "🌸", "🌻", "🍁", "🐚", "🦋", "🐝", "🐬",
        "🦅", "🐢", "🦊", "🐙", "🌈", "❄️", "🌋", "🏔️", "🗻", "🏝️",
        "🧊", "🪐", "🌍", "🔱", "⚙️", "🧭", "🔔", "🎯", "🧲", "🪁"
    ]
}

struct RRTDirection: Equatable {
    let label: String
    let dx: Int
    let dy: Int
    var dz = 0

    static let planar: [RRTDirection] = [
        .init(label: "north of", dx: 0, dy: 1),
        .init(label: "south of", dx: 0, dy: -1),
        .init(label: "east of", dx: 1, dy: 0),
        .init(label: "west of", dx: -1, dy: 0),
        .init(label: "north-east of", dx: 1, dy: 1),
        .init(label: "north-west of", dx: -1, dy: 1),
        .init(label: "south-east of", dx: 1, dy: -1),
        .init(label: "south-west of", dx: -1, dy: -1)
    ]

    static let spatial: [RRTDirection] = planar + [
        .init(label: "above and north of", dx: 0, dy: 1, dz: 1),
        .init(label: "above and south of", dx: 0, dy: -1, dz: 1),
        .init(label: "above and east of", dx: 1, dy: 0, dz: 1),
        .init(label: "above and west of", dx: -1, dy: 0, dz: 1),
        .init(label: "below and north of", dx: 0, dy: 1, dz: -1),
        .init(label: "below and south of", dx: 0, dy: -1, dz: -1),
        .init(label: "below and east of", dx: 1, dy: 0, dz: -1),
        .init(label: "below and west of", dx: -1, dy: 0, dz: -1)
    ]
}

/// One mode's slot in the mix (the site's modeSettings entry).
struct RRTModeSetting: Equatable {
    var enabled: Bool
    /// Per-mode overrides; nil = the global value.
    var premiseCount: Int?
    var timerSeconds: Int?
    var priority: Int
}

/// createRelationalReasoningConfig, already normalised.
struct RRTConfig: Equatable {
    var premiseCount = 2
    var trialCount = 12
    var timerEnabled = true
    var timerSeconds = 30
    var vocabularies: [RRTVocabulary] = [.meaningful]
    var nonsenseLength = 3
    var garbageLength = 3
    var autoProgression = true
    var modeSettings: [RRTMode: RRTModeSetting] = [
        .distinction: .init(enabled: true, priority: RRTMode.distinction.stackPriority),
        .linear: .init(enabled: true, priority: RRTMode.linear.stackPriority),
        .space2d: .init(enabled: false, priority: 100),
        .space3d: .init(enabled: false, priority: 100)
    ]
    // Fields the site saves with every session and feeds into the difficulty
    // score, but that change nothing about the trials. Held at the site's
    // defaults so scores stay comparable across platforms.
    var visualNoiseSplits = 5
    var scrambleFactor = 80

    /// selectedRrtVocabulary(): the first ticked vocabulary in DOM order.
    var primaryVocabulary: RRTVocabulary {
        RRTVocabulary.allCases.first { vocabularies.contains($0) } ?? .emoji
    }
}

struct RRTTrial: Equatable {
    let mode: RRTMode
    let premises: [String]
    let conclusion: String
    let isTrue: Bool
    let premiseCount: Int
    let timerSeconds: Int
}

/// scoreRrtAnswer's record, plus whether the clock ran out.
struct RRTResult: Equatable {
    let mode: RRTMode
    let premiseCount: Int
    let correct: Bool
    let expected: Bool
    let answer: Bool
    let reactionTimeMs: Int
    let timedOut: Bool
}

enum RRTEngine {
    private static func random() -> Double { Double.random(in: 0..<1) }

    private static func clamp(_ value: Int, _ low: Int, _ high: Int) -> Int { min(max(value, low), high) }

    // MARK: Trials

    /// generateRrtTrial: pick a mode by priority, then build its premises.
    static func generateTrial(_ config: RRTConfig) -> RRTTrial {
        let mode = pickWeightedMode(config)
        let setting = config.modeSettings[mode]
        let premiseCount = clamp(setting?.premiseCount ?? config.premiseCount, 2, 6)
        let timerSeconds = clamp(setting?.timerSeconds ?? config.timerSeconds, 5, 90)
        switch mode {
        case .distinction: return distinction(config, premiseCount, timerSeconds)
        case .linear: return linear(config, premiseCount, timerSeconds)
        case .space2d: return spatial(config, premiseCount, timerSeconds, directions: RRTDirection.planar, mode: .space2d)
        case .space3d: return spatial(config, premiseCount, timerSeconds, directions: RRTDirection.spatial, mode: .space3d)
        }
    }

    private static func distinction(_ config: RRTConfig, _ count: Int, _ seconds: Int) -> RRTTrial {
        let terms = createTerms(config, count: count + 1)
        let values = terms.map { _ in random() > 0.5 }
        var premises: [String] = []
        for i in 0..<count {
            premises.append("\(terms[i]) is \(values[i] == values[i + 1] ? "same as" : "opposite of") \(terms[i + 1])")
        }
        let actualSame = values[0] == values[values.count - 1]
        let isTrue = random() > 0.5
        let conclusionSame = isTrue ? actualSame : !actualSame
        return RRTTrial(mode: .distinction, premises: premises,
                        conclusion: "\(terms[0]) is \(conclusionSame ? "same as" : "opposite of") \(terms[terms.count - 1])",
                        isTrue: isTrue, premiseCount: count, timerSeconds: seconds)
    }

    private static func linear(_ config: RRTConfig, _ count: Int, _ seconds: Int) -> RRTTrial {
        // The site's walk can bring the last term back onto the first one
        // ("A left of B, B right of C"); its key then calls "A right of C"
        // true. Such a chain has no left/right answer, so draw it again.
        var attempt = 0
        while true {
            attempt += 1
            let terms = createTerms(config, count: count + 1)
            var positions = [0]
            var premises: [String] = []
            for i in 0..<count {
                let direction = random() > 0.5 ? -1 : 1
                positions.append(positions[i] - direction)
                premises.append("\(terms[i]) is \(direction < 0 ? "left of" : "right of") \(terms[i + 1])")
            }
            if positions[0] == positions[positions.count - 1], attempt < 64 { continue }
            let actualLeft = positions[0] < positions[positions.count - 1]
            let isTrue = random() > 0.5
            let conclusionLeft = isTrue ? actualLeft : !actualLeft
            return RRTTrial(mode: .linear, premises: premises,
                            conclusion: "\(terms[0]) is \(conclusionLeft ? "left of" : "right of") \(terms[terms.count - 1])",
                            isTrue: isTrue, premiseCount: count, timerSeconds: seconds)
        }
    }

    private static func spatial(_ config: RRTConfig, _ count: Int, _ seconds: Int,
                                directions: [RRTDirection], mode: RRTMode) -> RRTTrial {
        // Same walk as the site's generateSpace2dTrial / generateSpace3dTrial.
        // Where the site falls back to "north of" because the true relation has
        // no label (the walk ended on the start, or 3D's above-and-diagonal),
        // its answer key is wrong, so those walks are drawn again.
        var attempt = 0
        while true {
            attempt += 1
            let terms = createTerms(config, count: count + 1)
            var x = 0, y = 0, z = 0
            var premises: [String] = []
            for i in 0..<count {
                let direction = directions[Int(random() * Double(directions.count))]
                x -= direction.dx
                y -= direction.dy
                z -= direction.dz
                premises.append("\(terms[i]) is \(direction.label) \(terms[i + 1])")
            }
            // positions[0] is the origin, so first-minus-last is the negated walk.
            let dx = (-x).signum(), dy = (-y).signum(), dz = (-z).signum()
            let match = directions.first { $0.dx == dx && $0.dy == dy && $0.dz == dz }
            if match == nil, attempt < 64 { continue }
            let actual = match ?? directions[0]
            let isTrue = random() > 0.5
            let others = directions.filter { $0 != actual }
            let conclusion = isTrue ? actual : others[Int(random() * Double(others.count))]
            return RRTTrial(mode: mode, premises: premises,
                            conclusion: "\(terms[0]) is \(conclusion.label) \(terms[terms.count - 1])",
                            isTrue: isTrue, premiseCount: count, timerSeconds: seconds)
        }
    }

    private static func pickWeightedMode(_ config: RRTConfig) -> RRTMode {
        let enabled = RRTMode.allCases.compactMap { mode -> (RRTMode, Int)? in
            guard let setting = config.modeSettings[mode], setting.enabled else { return nil }
            return (mode, max(1, clamp(setting.priority, 1, 300)))
        }
        let pool = enabled.isEmpty ? [(RRTMode.distinction, 1)] : enabled
        let total = pool.reduce(0) { $0 + $1.1 }
        var roll = random() * Double(total)
        for (mode, weight) in pool {
            roll -= Double(weight)
            if roll <= 0 { return mode }
        }
        return pool[0].0
    }

    // MARK: Terms

    private static func createTerms(_ config: RRTConfig, count: Int) -> [String] {
        let vocabularies = config.vocabularies.isEmpty ? [.nonsense] : config.vocabularies
        let candidates = vocabularies.flatMap { candidatesFor($0, count: count, config) }
        var seen = Set<String>()
        var terms = candidates.shuffled().filter { seen.insert($0).inserted }
        terms = Array(terms.prefix(count))
        while terms.count < count {
            let vocabulary = vocabularies[Int(random() * Double(vocabularies.count))]
            let term = singleTerm(vocabulary, config)
            terms.append(terms.contains(term) ? "\(term)\(terms.count + 1)" : term)
        }
        return terms
    }

    private static func candidatesFor(_ vocabulary: RRTVocabulary, count: Int, _ config: RRTConfig) -> [String] {
        switch vocabulary {
        case .meaningful: RRTVocabulary.meaningfulWords.shuffled()
        case .emoji: RRTVocabulary.emojiWords.shuffled()
        case .nonsense, .garbage: (0..<count).map { _ in singleTerm(vocabulary, config) }
        }
    }

    private static func singleTerm(_ vocabulary: RRTVocabulary, _ config: RRTConfig) -> String {
        switch vocabulary {
        case .garbage: garbageWord(clamp(config.garbageLength, 2, 12))
        case .meaningful: RRTVocabulary.meaningfulWords.randomElement()!
        case .emoji: RRTVocabulary.emojiWords.randomElement()!
        case .nonsense: nonsenseWord(clamp(config.nonsenseLength, 2, 8))
        }
    }

    private static func nonsenseWord(_ length: Int) -> String {
        let consonants = Array("BCDFGHJKLMNPQRSTVWXYZ")
        let vowels = Array("AEIOU")
        return String((0..<length).map { i in
            let source = i % 2 == 0 ? consonants : vowels
            return source[Int(random() * Double(source.count))]
        })
    }

    private static func garbageWord(_ length: Int) -> String {
        let characters = Array("BCDFGHJKLMNPQRSTVWXYZ0123456789")
        return String((0..<length).map { _ in characters[Int(random() * Double(characters.count))] })
    }

    // MARK: Adaptivity

    /// nextRrtConfig: over the last three answers, all right adds a premise
    /// (max 6), one or none right takes one away (min 2).
    static func next(_ config: RRTConfig, results: [RRTResult]) -> RRTConfig {
        guard config.autoProgression, results.count >= 3 else { return config }
        let correct = results.suffix(3).filter(\.correct).count
        var next = config
        if correct == 3 { next.premiseCount = min(config.premiseCount + 1, 6) }
        else if correct <= 1 { next.premiseCount = max(config.premiseCount - 1, 2) }
        return next
    }

    // MARK: Scoring

    private static func roundMetric(_ value: Double) -> Double { (value * 100).rounded() / 100 }

    /// calculateRrtDifficulty: premises x mode weight x timer x vocabulary x the
    /// site's visual factor, rounded to hundredths.
    static func difficulty(_ config: RRTConfig, results: [RRTResult]) -> Double {
        let avgPremises = results.isEmpty
            ? Double(config.premiseCount)
            : Double(results.map(\.premiseCount).reduce(0, +)) / Double(results.count)
        let avgModeWeight = results.isEmpty
            ? 1
            : results.map(\.mode.difficultyWeight).reduce(0, +) / Double(results.count)
        let timerFactor = config.timerEnabled ? 30 / Double(max(5, config.timerSeconds)) : 0.85
        let vocabFactor: Double = switch config.primaryVocabulary {
        case .garbage: 1.15
        case .emoji: 1.08
        default: 1
        }
        let visualFactor = 1 + Double(config.visualNoiseSplits) / 100 + Double(config.scrambleFactor) / 500
        return roundMetric(avgPremises * avgModeWeight * timerFactor * vocabFactor * visualFactor)
    }

    /// calculateWeightedScore: accuracy (0-100) times the settings weight.
    static func weightedScore(accuracy: Double, difficulty: Double) -> Double {
        roundMetric(accuracy * 100 * max(0.25, difficulty))
    }
}
