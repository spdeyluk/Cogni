import Foundation

// The cognitive measurement as the site runs it since 2026-12-15 (owner: "move
// away from the mini test and full test format"): one measurement made of
// About you (first time only), the lifestyle questions and the IQ test's six
// subtests, taken in any order. Each subtest is one sitting: it can be stopped
// early (and is scored on what was answered) but never resumed or retaken in
// the same attempt. When every subtest is done, "Get results" scores the lot.

// MARK: - The attempt in progress

struct MeasurementAttempt: Codable, Hashable {
    var id = UUID()
    var startedAt = Date.now
    var results: [SubtestResult] = []
    var responses: [ItemResponse] = []
    var activeMs = 0
    var lifestyleAt: Date?

    func result(for subtestId: String) -> SubtestResult? {
        results.first { $0.subtestId == subtestId }
    }
}

enum AttemptStore {
    private static var url: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("attempt.json")
    }

    static func load() -> MeasurementAttempt? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(MeasurementAttempt.self, from: data)
    }

    static func save(_ attempt: MeasurementAttempt?) {
        guard let attempt else { try? FileManager.default.removeItem(at: url); return }
        if let data = try? JSONEncoder().encode(attempt) { try? data.write(to: url, options: .atomic) }
    }
}

// The measurement is the six-subtest battery (the site's MINI_SUBTESTS).
enum Measurement {
    static let battery: Battery = .mini

    static var subtests: [SubtestSpec] { AssessmentBank.shared.subtests(for: battery) }

    /// measurement.js subtestMinutes: people answer well inside the per-item
    /// limit, so an item subtest is estimated at half its maximum.
    static func minutes(_ s: SubtestSpec) -> Int {
        if s.isSpan {
            let conditions = s.spanConditions?.count ?? 3
            return conditions >= 3 ? 5 : conditions == 2 ? 3 : 2
        }
        if s.isSpeed { return max(1, Int((Double(s.windowMs ?? 120_000) / 60_000).rounded())) }
        let seconds = Double((s.questions ?? 0) * (s.secondsPerQuestion ?? 45))
        return max(2, Int((seconds / 2 / 60).rounded()))
    }

    static var totalMinutes: Int { subtests.reduce(0) { $0 + minutes($1) } }

    /// The CHC code the site prints beside each index.
    static func chc(_ ability: Ability) -> String {
        switch ability {
        case .vci: "Gc"
        case .fri: "Gf"
        case .vsi: "Gv"
        case .qri: "Gq"
        case .wmi: "Gsm"
        case .psi: "Gs"
        }
    }
}

// MARK: - Questionnaires (src/app/survey.js)

struct SurveyOption: Hashable {
    let id: String
    let label: String
}

struct SurveyQuestion: Identifiable, Hashable {
    let id: String
    let eyebrow: String
    let title: String
    var body: String?
    let options: [SurveyOption]
    var multi = false
    var exclusive: [String] = []
    var required = false
}

enum SurveyKind: String, Identifiable {
    case about, lifestyle
    var id: String { rawValue }
}

enum Survey {
    private static func options(_ pairs: [(String, String)]) -> [SurveyOption] {
        pairs.map { SurveyOption(id: $0.0, label: $0.1) }
    }

    // The site's fourth About-you step asks for an email to tie the report to an
    // account; the app has no accounts yet, so it stops at three.
    static let aboutYou: [SurveyQuestion] = [
        SurveyQuestion(id: "age", eyebrow: "About you", title: "How old are you?",
                       options: options([("u18", "Under 18"), ("18-24", "18–24"), ("25-34", "25–34"), ("35-44", "35–44"),
                                         ("45-54", "45–54"), ("55-64", "55–64"), ("65+", "65+")]), required: true),
        SurveyQuestion(id: "gender", eyebrow: "About you", title: "How do you identify?",
                       options: options([("woman", "Woman"), ("man", "Man"), ("nonbinary", "Non-binary"), ("na", "Prefer not to say")]),
                       required: true),
        SurveyQuestion(id: "education", eyebrow: "About you", title: "Your education so far?",
                       body: "The highest level you have finished or are in now.",
                       options: options([("school", "Still in school"), ("highschool", "High school"), ("college", "Some college"),
                                         ("bachelor", "Bachelor's"), ("master", "Master's"), ("doctorate", "Doctorate"), ("other", "Other")]),
                       required: true)
    ]

    static func lifestyle(answers: [String: [String]]) -> [SurveyQuestion] {
        var list: [SurveyQuestion] = [
            SurveyQuestion(id: "sleepHours", eyebrow: "Sleep", title: "How long do you usually sleep?",
                           body: "A normal night, not the best or the worst.",
                           options: options([("lt6", "Under 6 hours"), ("6-7", "6–7 hours"), ("7-8", "7–8 hours"),
                                             ("8-9", "8–9 hours"), ("9+", "More than 9 hours")]), required: true),
            SurveyQuestion(id: "sleepLatency", eyebrow: "Sleep", title: "How long does it take you to fall asleep?",
                           options: options([("lt15", "Under 15 minutes"), ("15-30", "15–30 minutes"), ("30+", "Over 30 minutes")])),
            SurveyQuestion(id: "rested", eyebrow: "Sleep", title: "How do you usually wake up?",
                           options: options([("1", "Wrecked"), ("2", "Tired"), ("3", "OK"), ("4", "Good"), ("5", "Sharp")])),
            SurveyQuestion(id: "lastMeal", eyebrow: "Food", title: "How long before bed is your last meal?",
                           options: options([("lt1", "Under an hour"), ("1-2", "1–2 hours"), ("2-3", "2–3 hours"), ("3+", "3 hours or more")])),
            SurveyQuestion(id: "diet", eyebrow: "Food", title: "What do you mostly eat?",
                           body: "Whole foods: things that were recently a plant or an animal.",
                           options: options([("whole", "Mostly whole foods"), ("mix", "A mix"), ("processed", "Mostly processed")])),
            SurveyQuestion(id: "heavyMeals", eyebrow: "Food", title: "How often are your meals heavy or greasy?",
                           options: options([("rarely", "Rarely"), ("weekly", "A few times a week"), ("daily", "Most days")])),
            SurveyQuestion(id: "brainFoods", eyebrow: "Food", title: "Which of these do you eat most weeks?", body: "Tick any.",
                           options: options([("fish", "Oily fish"), ("berries", "Berries"), ("greens", "Leafy greens"),
                                             ("nuts", "Nuts and seeds"), ("cocoa", "Dark chocolate"), ("none", "None of these")]),
                           multi: true, exclusive: ["none"]),
            SurveyQuestion(id: "water", eyebrow: "Food", title: "How much water do you drink a day?",
                           options: options([("lt1", "Under 1 litre"), ("1-2", "1–2 litres"), ("2-3", "2–3 litres"), ("3+", "3 litres or more")])),
            SurveyQuestion(id: "exerciseFreq", eyebrow: "Exercise", title: "How often do you exercise?",
                           body: "Anything that gets your heart rate up for 20 minutes or more.",
                           options: options([("rarely", "Rarely"), ("1-2", "1–2 times a week"), ("3-4", "3–4 times a week"),
                                             ("5+", "5 or more times a week")]), required: true)
        ]
        if let freq = answers["exerciseFreq"]?.first, freq != "rarely" {
            list.append(SurveyQuestion(id: "exerciseKind", eyebrow: "Exercise", title: "What kind, mostly?", body: "Tick any.",
                                       options: options([("cardio", "Cardio"), ("hiit", "HIIT or sprints"), ("weights", "Weights"),
                                                         ("sports", "Sports"), ("walking", "Walking")]), multi: true))
        }
        list.append(SurveyQuestion(id: "shorts", eyebrow: "Screens", title: "How much short-form video a day?",
                                   body: "TikTok, Reels, Shorts and the like.",
                                   options: options([("none", "None"), ("lt30", "Under 30 minutes"), ("30-60", "30–60 minutes"),
                                                     ("1-2", "1–2 hours"), ("2+", "More than 2 hours")]), required: true))
        return list
    }
}

/// Saved answers: About you once, the lifestyle questions per measurement.
struct ProfileAnswers: Codable, Hashable {
    var about: [String: String] = [:]
    var aboutAt: Date?
    var lifestyle: [String: [String]] = [:]
    var lifestyleAt: Date?

    private static let key = "cogni.profileSurvey"

    static func load() -> ProfileAnswers {
        guard let data = UserDefaults.standard.data(forKey: key),
              let answers = try? JSONDecoder().decode(ProfileAnswers.self, from: data) else { return ProfileAnswers() }
        return answers
    }

    func save() {
        if let data = try? JSONEncoder().encode(self) { UserDefaults.standard.set(data, forKey: Self.key) }
    }
}

// MARK: - Brain age (main.js brainAgeEstimate)
//
// A product choice, not a clinical scale: the age-sensitive indices (fluid,
// visual-spatial, working memory, speed) are read as an IQ-scale score where
// 100 is typical for the person's age band; every 15 points moves the estimate
// 6 years, capped at 10 years either way.
enum BrainAge {
    static let bandMid: [String: Int] = ["u18": 16, "18-24": 21, "25-34": 30, "35-44": 40, "45-54": 50, "55-64": 60, "65+": 70]
    static let bandLabel: [String: String] = ["u18": "under 18", "18-24": "18–24", "25-34": "25–34", "35-44": "35–44",
                                              "45-54": "45–54", "55-64": "55–64", "65+": "65+"]

    struct Estimate {
        let age: Int
        let band: String
        let mid: Int
        let takenAt: Date
    }

    static func estimate(latest: Sitting?, band: String?) -> Estimate? {
        guard let latest, let band, let mid = bandMid[band] else { return nil }
        let fluid = [Ability.fri, .vsi, .wmi, .psi].compactMap { latest.indices[$0] }
        let score = fluid.isEmpty ? Double(latest.score) : Double(fluid.reduce(0, +)) / Double(fluid.count)
        let shift = max(-10, min(10, -((score - 100) / 15) * 6))
        return Estimate(age: max(10, Int((Double(mid) + shift).rounded())), band: band, mid: mid, takenAt: latest.date)
    }
}
