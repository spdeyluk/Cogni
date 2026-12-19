import Foundation

// N-Back rules, a straight port of the site's logic:
// src/core/exercises/quadNBack.js (trial generation with matches and lures,
// per-modality signal-detection scoring), src/core/scoring.js + math.js
// (adjusted rates, d′), and the difficulty / weighted score / auto
// progression helpers in src/app/main.js (calculateNBackDifficulty,
// calculateWeightedScore, progressionResult).

/// The four cue channels, in the site's MODALITIES order.
enum NBackModality: String, CaseIterable, Identifiable, Hashable {
    case position, color, shape, audio

    var id: String { rawValue }

    /// formatModalityName on the site: audio reads "Sound" everywhere.
    var name: String {
        switch self {
        case .position: "Position"
        case .color: "Color"
        case .shape: "Shape"
        case .audio: "Sound"
        }
    }

    /// The order the settings sheet lists its toggles (Position, Sound, Color, Shape).
    static let settingsOrder: [NBackModality] = [.position, .audio, .color, .shape]

    /// Parses the stored "position,audio" list; unknown names are dropped and
    /// an empty list falls back to position, like normalizeConfig.
    static func list(_ raw: String) -> [NBackModality] {
        let picked = Set(raw.split(separator: ",").compactMap { NBackModality(rawValue: String($0)) })
        let ordered = allCases.filter(picked.contains)
        return ordered.isEmpty ? [.position] : ordered
    }

    static func raw(_ list: [NBackModality]) -> String {
        allCases.filter(list.contains).map(\.rawValue).joined(separator: ",")
    }
}

/// The default stimulus sets (STIMULUS_SETS positions, colorsBasic,
/// shapesBasic, audioLetters1). The centre square (4) never holds a cue.
enum NBackStimuli {
    static let positions = ["0", "1", "2", "3", "5", "6", "7", "8"]
    static let colors = ["#ff4d6d", "#40c057", "#4dabf7", "#ffd43b", "#845ef7", "#ff922b"]
    static let shapes = ["circle", "square", "triangle", "diamond", "cross", "ring"]
    static let letters = ["B", "K", "M", "R", "S", "T"]

    static func values(_ modality: NBackModality) -> [String] {
        switch modality {
        case .position: positions
        case .color: colors
        case .shape: shapes
        case .audio: letters
        }
    }
}

struct NBackTrial: Hashable {
    let index: Int
    let n: Int
    /// Every channel gets a cue; only the active ones are shown or scored.
    var cues: [NBackModality: String]
    var targets: Set<NBackModality>
    var lures: Set<NBackModality>

    func cue(_ modality: NBackModality) -> String { cues[modality] ?? "" }
}

struct NBackResult {
    let trial: NBackTrial
    /// Reaction time in ms per modality the player marked this trial.
    let reactionTimesMs: [NBackModality: Int]

    func responded(_ modality: NBackModality) -> Bool { reactionTimesMs[modality] != nil }
}

struct NBackConfig {
    var n: Int
    var activeModalities: [NBackModality]
    /// 0...1, the site's matchChance / 100.
    var matchChance: Double
    /// 0...1, the site's interference / 100.
    var interferenceChance: Double
}

enum NBackGenerator {
    /// generateQuadNBackTrials, continuing an existing stream so a no-limit
    /// session can keep growing without a seam.
    static func extend(_ trials: inout [NBackTrial], by count: Int, config: NBackConfig) {
        let n = config.n
        let start = trials.count
        for trialIndex in start..<(start + count) {
            var cues: [NBackModality: String] = [:]
            var targets: Set<NBackModality> = []
            var lures: Set<NBackModality> = []

            for modality in NBackModality.allCases {
                let values = NBackStimuli.values(modality)
                let canTarget = trialIndex >= n
                let shouldTarget = config.activeModalities.contains(modality) && canTarget && random() < config.matchChance
                let shouldLure = !shouldTarget && canTarget && random() < config.interferenceChance
                let targetValue = canTarget ? trials[trialIndex - n].cues[modality] : nil
                let lureValue = pickLureValue(trials, trialIndex, n, modality, targetValue)

                let cue: String
                if shouldTarget, let targetValue {
                    cue = targetValue
                } else if shouldLure, canBeLure(targetValue, lureValue), let lureValue {
                    cue = lureValue
                } else {
                    let options = values.filter { $0 != targetValue }
                    cue = options.randomElement() ?? values[0]
                }

                cues[modality] = cue
                if shouldTarget { targets.insert(modality) }
                if !shouldTarget, cue == lureValue, canBeLure(targetValue, lureValue) { lures.insert(modality) }
            }

            trials.append(NBackTrial(index: trialIndex, n: n, cues: cues, targets: targets, lures: lures))
        }
    }

    private static func random() -> Double { Double.random(in: 0..<1) }

    /// A lure repeats the cue from n-1, n+1 or 2n back: it feels like a match
    /// but isn't one.
    private static func pickLureValue(_ trials: [NBackTrial], _ trialIndex: Int, _ n: Int,
                                      _ modality: NBackModality, _ targetValue: String?) -> String? {
        let offsets = [n - 1, n + 1, n * 2].filter { $0 > 0 && trialIndex - $0 >= 0 }
        let candidates = offsets
            .compactMap { trials[trialIndex - $0].cues[modality] }
            .filter { canBeLure(targetValue, $0) }
        return candidates.randomElement()
    }

    private static func canBeLure(_ targetValue: String?, _ lureValue: String?) -> Bool {
        guard let lureValue else { return false }
        return lureValue != targetValue
    }
}

struct NBackCounts {
    var hits = 0
    var misses = 0
    var falseAlarms = 0
    var correctRejections = 0

    var total: Int { hits + misses + falseAlarms + correctRejections }
    var targets: Int { hits + misses }
}

struct NBackScore {
    var counts: NBackCounts
    /// 0...1, rounded to two places like the site.
    var accuracy: Double
    var dPrime: Double
    var meanReactionTimeMs: Double?
    var byModality: [NBackModality: NBackCounts]
}

enum NBackScoring {
    /// scoreQuadNBackSession: every trial counts for every active modality;
    /// a response is a hit or a false alarm, silence a miss or a correct
    /// rejection.
    static func score(_ results: [NBackResult], active: [NBackModality]) -> NBackScore {
        var totals = NBackCounts()
        var byModality: [NBackModality: NBackCounts] = [:]
        var times: [Int] = []

        for modality in active {
            var counts = NBackCounts()
            for result in results {
                let isTarget = result.trial.targets.contains(modality)
                let responded = result.responded(modality)
                switch (isTarget, responded) {
                case (true, true): counts.hits += 1
                case (true, false): counts.misses += 1
                case (false, true): counts.falseAlarms += 1
                case (false, false): counts.correctRejections += 1
                }
                if let rt = result.reactionTimesMs[modality] { times.append(rt) }
            }
            byModality[modality] = counts
            totals.hits += counts.hits
            totals.misses += counts.misses
            totals.falseAlarms += counts.falseAlarms
            totals.correctRejections += counts.correctRejections
        }

        let correct = totals.hits + totals.correctRejections
        let accuracy = totals.total > 0 ? round2(Double(correct) / Double(totals.total)) : 0
        let mean = times.isEmpty ? nil : (Double(times.reduce(0, +)) / Double(times.count)).rounded()
        return NBackScore(counts: totals, accuracy: accuracy, dPrime: dPrime(totals),
                          meanReactionTimeMs: mean, byModality: byModality)
    }

    /// scoreSignalDetection: log-linear corrected rates, then z(H) - z(FA).
    static func dPrime(_ counts: NBackCounts) -> Double {
        let hitRate = adjustedRate(counts.hits, counts.hits + counts.misses)
        let falseAlarmRate = adjustedRate(counts.falseAlarms, counts.falseAlarms + counts.correctRejections)
        return round2(inverseNormalCdf(hitRate) - inverseNormalCdf(falseAlarmRate))
    }

    /// calculateNBackDifficulty: level × cues × speed × interference × match skew.
    static func difficulty(_ settings: NBackSettings) -> Double {
        let modalities = Double(max(1, settings.modalities.count))
        let speed = 3000 / Double(max(500, settings.trialTimeMs))
        let interference = 1 + Double(settings.interference) / 100
        let match = 1 + abs(Double(settings.matchChance) / 100 - 0.25)
        return round2(Double(max(1, settings.n)) * modalities * speed * interference * match)
    }

    /// calculateWeightedScore: accuracy % scaled by how hard the settings were.
    /// The summary shows it rounded: the one number runs are compared by.
    static func weighted(accuracy: Double, difficulty: Double) -> Double {
        round2(accuracy * 100 * max(0.25, difficulty))
    }

    private static func adjustedRate(_ count: Int, _ total: Int) -> Double {
        guard total > 0 else { return 0.5 }
        return (Double(count) + 0.5) / Double(total + 1)
    }

    /// JS Math.round(x * 100) / 100 (halves round up).
    static func round2(_ value: Double) -> Double {
        guard value.isFinite else { return 0 }
        return (value * 100 + 0.5).rounded(.down) / 100
    }

    /// Acklam's rational approximation, as in src/core/math.js.
    static func inverseNormalCdf(_ probability: Double) -> Double {
        let p = min(max(probability, 0.000001), 0.999999)
        let a = [-39.69683028665376, 220.9460984245205, -275.9285104469687,
                 138.357751867269, -30.66479806614716, 2.506628277459239]
        let b = [-54.47609879822406, 161.5858368580409, -155.6989798598866,
                 66.80131188771972, -13.28068155288572]
        let c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838,
                 -2.549732539343734, 4.374664141464968, 2.938163982698783]
        let d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
        let lower = 0.02425
        let upper = 1 - lower

        if p < lower {
            let q = (-2 * log(p)).squareRoot()
            let num = ((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]
            let den = (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1
            return num / den
        }
        if p > upper {
            let q = (-2 * log(1 - p)).squareRoot()
            let num = ((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]
            let den = (((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1
            return -num / den
        }
        let q = p - 0.5
        let r = q * q
        let num = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q
        let den = ((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1
        return num / den
    }
}

/// progressionResult: a round at or above the advance threshold counts as a
/// win, one below the drop threshold as a loss, anything between resets both
/// streaks. Enough wins in a row moves N up, enough losses moves it down.
enum NBackProgression {
    static let levels = 1...8

    /// Returns the next N and updates the stored streaks.
    static func apply(accuracy: Double, settings: NBackSettings, defaults: UserDefaults = .standard) -> Int {
        let n = settings.n
        guard settings.autoProgression else { return n }
        var win = defaults.integer(forKey: NBackKey.winStreak)
        var lose = defaults.integer(forKey: NBackKey.loseStreak)
        let percent = accuracy * 100

        if percent >= Double(settings.advanceThreshold) {
            win += 1
            lose = 0
        } else if percent < Double(settings.dropThreshold) {
            lose += 1
            win = 0
        } else {
            win = 0
            lose = 0
        }

        var next = n
        if win >= settings.advanceStreak {
            win = 0
            next = min(n + 1, levels.upperBound)
        } else if lose >= settings.dropStreak {
            lose = 0
            next = max(n - 1, levels.lowerBound)
        }

        defaults.set(win, forKey: NBackKey.winStreak)
        defaults.set(lose, forKey: NBackKey.loseStreak)
        if next != n { defaults.set(next, forKey: NBackKey.n) }
        return next
    }
}
