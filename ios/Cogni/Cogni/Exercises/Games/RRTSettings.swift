import SwiftUI

// The RRT settings sheet (the site's .rrt-controls: Difficulty, then Advanced
// with time, objects, modes, timer, premises, auto progression), drawn as a
// calm card list. Choices persist under "ex.rrt.*".

enum RRTKeys {
    static let lengthMode = "ex.rrt.lengthMode"
    static let trials = "ex.rrt.trials"
    static let minutes = "ex.rrt.minutes"
    static let premises = "ex.rrt.premises"
    static let timerOn = "ex.rrt.timerOn"
    static let timerSeconds = "ex.rrt.timerSeconds"
    static let vocabularies = "ex.rrt.vocabularies"
    static let modes = "ex.rrt.modes"
    static let autoProgression = "ex.rrt.autoProgression"
    static let nonsenseLength = "ex.rrt.nonsenseLength"
    static let garbageLength = "ex.rrt.garbageLength"
    static let showAdvanced = "ex.rrt.showAdvanced"
}

/// How a session's length is set: a number of trials, or a real clock.
/// One or the other, never both (owner, 2026-12-23: "12 trials is not 6
/// minutes"). The site turns minutes into a trial count at one trial per
/// timer length, which overstates the time for anyone who answers early.
enum RRTLength: String, CaseIterable, Identifiable {
    case trials, minutes

    var id: String { rawValue }
    var title: String { rawValue.capitalized }
}

/// The saved settings, read once when a run starts.
struct RRTSettings {
    // Defaults: the sheet opens on Medium, the site's highlighted level, and
    // the site's default session of 12 trials.
    static let defaultTrials = 12
    static let defaultMinutes = 6
    static let defaultVocabularies = RRTVocabulary.meaningful.rawValue
    static let defaultModes = "\(RRTMode.distinction.rawValue),\(RRTMode.linear.rawValue)"

    var lengthMode = RRTLength.trials
    var trials = defaultTrials
    var minutes = defaultMinutes
    var premises = 2
    var timerOn = true
    var timerSeconds = 30
    var vocabularies: [RRTVocabulary] = [.meaningful]
    var modes: Set<RRTMode> = [.distinction, .linear]
    var autoProgression = true
    var nonsenseLength = 3
    var garbageLength = 3

    static func load(_ defaults: UserDefaults = .standard) -> RRTSettings {
        var s = RRTSettings()
        func int(_ key: String, _ fallback: Int) -> Int {
            defaults.object(forKey: key) == nil ? fallback : defaults.integer(forKey: key)
        }
        func bool(_ key: String, _ fallback: Bool) -> Bool {
            defaults.object(forKey: key) == nil ? fallback : defaults.bool(forKey: key)
        }
        s.lengthMode = RRTLength(rawValue: defaults.string(forKey: RRTKeys.lengthMode) ?? "") ?? .trials
        s.trials = min(max(int(RRTKeys.trials, defaultTrials), 1), 60)
        s.minutes = min(max(int(RRTKeys.minutes, defaultMinutes), 1), 30)
        s.premises = min(max(int(RRTKeys.premises, 2), 2), 6)
        s.timerOn = bool(RRTKeys.timerOn, true)
        s.timerSeconds = min(max(int(RRTKeys.timerSeconds, 30), 5), 90)
        s.vocabularies = RRTSettings.vocabularies(from: defaults.string(forKey: RRTKeys.vocabularies) ?? defaultVocabularies)
        s.modes = RRTSettings.modes(from: defaults.string(forKey: RRTKeys.modes) ?? defaultModes)
        s.autoProgression = bool(RRTKeys.autoProgression, true)
        s.nonsenseLength = min(max(int(RRTKeys.nonsenseLength, 3), 2), 8)
        s.garbageLength = min(max(int(RRTKeys.garbageLength, 3), 2), 12)
        return s
    }

    /// Ticked vocabularies in the site's order; never empty (emoji, like
    /// ensureRrtHasActiveObject).
    static func vocabularies(from raw: String) -> [RRTVocabulary] {
        let picked = Set(raw.split(separator: ",").compactMap { RRTVocabulary(rawValue: String($0)) })
        let ordered = RRTVocabulary.allCases.filter { picked.contains($0) }
        return ordered.isEmpty ? [.emoji] : ordered
    }

    /// Enabled modes; never empty (distinction, like ensureRrtHasActiveMode).
    static func modes(from raw: String) -> Set<RRTMode> {
        let picked = Set(raw.split(separator: ",").compactMap { RRTMode(rawValue: String($0)) })
        return picked.isEmpty ? [.distinction] : picked
    }

    /// Stored form: raw values in declaration order, comma-joined.
    static func raw<T: RawRepresentable & CaseIterable & Hashable>(_ values: Set<T>) -> String where T.RawValue == String {
        T.allCases.filter { values.contains($0) }.map(\.rawValue).joined(separator: ",")
    }

    /// Seconds a run lasts when it ends on the clock; nil when it ends on a
    /// trial count. A playlist block always runs for its own minutes.
    func timeLimit(block blockMinutes: Int?) -> Double? {
        if let blockMinutes { return Double(blockMinutes) * 60 }
        return lengthMode == .minutes ? Double(minutes) * 60 : nil
    }

    /// readRrtConfig for a run.
    func config() -> RRTConfig {
        var config = RRTConfig()
        config.premiseCount = premises
        config.trialCount = trials
        config.timerEnabled = timerOn
        config.timerSeconds = timerSeconds
        config.vocabularies = vocabularies
        config.nonsenseLength = nonsenseLength
        config.garbageLength = garbageLength
        config.autoProgression = autoProgression
        for mode in RRTMode.allCases {
            let on = modes.contains(mode)
            // setRrtMode: switching a mode on sets its stack priority.
            config.modeSettings[mode] = RRTModeSetting(enabled: on, priority: on ? mode.stackPriority : 100)
        }
        return config
    }
}

/// rrtDifficultyPresets.
enum RRTDifficulty: String, CaseIterable, Identifiable {
    case easy, medium, hard

    var id: String { rawValue }
    var title: String { rawValue.capitalized }

    var vocabulary: RRTVocabulary {
        switch self {
        case .easy: .emoji
        case .medium: .meaningful
        case .hard: .garbage
        }
    }

    var modes: Set<RRTMode> {
        switch self {
        case .easy: [.distinction]
        case .medium: [.distinction, .linear]
        case .hard: [.distinction, .linear, .space2d]
        }
    }

    var premises: Int { self == .hard ? 3 : 2 }

    var timerSeconds: Int {
        switch self {
        case .easy: 45
        case .medium: 30
        case .hard: 20
        }
    }

    var explainer: String {
        switch self {
        case .easy: "Emojis, distinction only, generous timer. A gentle intro."
        case .medium: "Real words, distinction + linear. The standard challenge."
        case .hard: "Nonsense words, spatial modes, tight timer. Serious load."
        }
    }
}

// MARK: - Setup view

struct RRTSetupView: View {
    let begin: () -> Void

    @AppStorage(RRTKeys.lengthMode) private var lengthModeRaw = RRTLength.trials.rawValue
    @AppStorage(RRTKeys.trials) private var trials = RRTSettings.defaultTrials
    @AppStorage(RRTKeys.minutes) private var minutes = RRTSettings.defaultMinutes
    @AppStorage(RRTKeys.premises) private var premises = 2
    @AppStorage(RRTKeys.timerOn) private var timerOn = true
    @AppStorage(RRTKeys.timerSeconds) private var timerSeconds = 30
    @AppStorage(RRTKeys.vocabularies) private var vocabulariesRaw = RRTSettings.defaultVocabularies
    @AppStorage(RRTKeys.modes) private var modesRaw = RRTSettings.defaultModes
    @AppStorage(RRTKeys.autoProgression) private var autoProgression = true
    @AppStorage(RRTKeys.nonsenseLength) private var nonsenseLength = 3
    @AppStorage(RRTKeys.garbageLength) private var garbageLength = 3
    @AppStorage(RRTKeys.showAdvanced) private var showAdvanced = false
    @State private var taps = 0

    private var vocabularies: [RRTVocabulary] { RRTSettings.vocabularies(from: vocabulariesRaw) }
    private var modes: Set<RRTMode> { RRTSettings.modes(from: modesRaw) }
    private var lengthMode: RRTLength { RRTLength(rawValue: lengthModeRaw) ?? .trials }

    /// The preset the current settings match exactly, if any.
    private var preset: RRTDifficulty? {
        RRTDifficulty.allCases.first { level in
            vocabularies == [level.vocabulary] && modes == level.modes && premises == level.premises
                && timerOn && timerSeconds == level.timerSeconds
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                VStack(alignment: .leading, spacing: 10) {
                    Eyebrow("Fluid reasoning")
                    Text("Relational Reasoning")
                        .font(.labHero)
                        .foregroundStyle(.ink)
                    Text("Read the premises, build the relation in your head, then judge whether the conclusion is true or false.")
                        .font(.labBody)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }

                RRTSection("Difficulty") {
                    VStack(alignment: .leading, spacing: 14) {
                        HStack(spacing: 8) {
                            ForEach(RRTDifficulty.allCases) { level in
                                Button { apply(level) } label: {
                                    Text(level.title).frame(maxWidth: .infinity)
                                }
                                .buttonStyle(RRTSegmentStyle(selected: preset == level))
                            }
                        }
                        Text(preset?.explainer ?? customSummary)
                            .font(.labSmall)
                            .foregroundStyle(.muted)
                            .fixedSize(horizontal: false, vertical: true)
                            .contentTransition(.opacity)
                    }
                    .padding(16)
                }

                RRTSection("Session") {
                    // Length is a trial count or a real clock, picked here.
                    HStack(spacing: 8) {
                        ForEach(RRTLength.allCases) { mode in
                            Button { tap { lengthModeRaw = mode.rawValue } } label: {
                                Text(mode.title).frame(maxWidth: .infinity)
                            }
                            .buttonStyle(RRTSegmentStyle(selected: lengthMode == mode))
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 16)
                    .padding(.bottom, 4)
                    if lengthMode == .trials {
                        RRTStepperRow(title: "Length", detail: nil,
                                      value: "\(trials) trials",
                                      canDecrement: trials > Self.trialStops[0],
                                      canIncrement: trials < Self.trialStops[Self.trialStops.count - 1],
                                      decrement: { tap { trials = Self.step(trials, down: true, stops: Self.trialStops) } },
                                      increment: { tap { trials = Self.step(trials, down: false, stops: Self.trialStops) } })
                    } else {
                        RRTStepperRow(title: "Length", detail: nil,
                                      value: "\(minutes) min",
                                      canDecrement: minutes > 1, canIncrement: minutes < 30,
                                      decrement: { tap { minutes = Self.step(minutes, down: true, stops: Self.minuteStops) } },
                                      increment: { tap { minutes = Self.step(minutes, down: false, stops: Self.minuteStops) } })
                    }
                    RRTRowDivider()
                    RRTToggleRow(title: "Timer per trial",
                                 detail: timerOn ? "Running out counts as a miss" : "Take as long as you need",
                                 isOn: $timerOn)
                    if timerOn {
                        RRTRowDivider()
                        RRTStepperRow(title: "Seconds per trial", detail: nil,
                                      value: "\(timerSeconds) s",
                                      canDecrement: timerSeconds > 5, canIncrement: timerSeconds < 90,
                                      decrement: { tap { timerSeconds = max(5, timerSeconds - 5) } },
                                      increment: { tap { timerSeconds = min(90, timerSeconds + 5) } })
                    }
                }

                Button {
                    withAnimation(.snappy(duration: 0.25)) { showAdvanced.toggle() }
                } label: {
                    HStack {
                        Text("Advanced")
                            .font(.labBody.weight(.medium))
                            .foregroundStyle(.ink)
                        Spacer()
                        Image(systemName: "chevron.down")
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(.muted)
                            .rotationEffect(.degrees(showAdvanced ? 180 : 0))
                    }
                    .padding(.horizontal, 16)
                    .frame(minHeight: 52)
                    .background(.card, in: .rect(cornerRadius: 16, style: .continuous))
                    .contentShape(.rect(cornerRadius: 16, style: .continuous))
                }
                .buttonStyle(.plain)
                .accessibilityValue(showAdvanced ? "Expanded" : "Collapsed")

                if showAdvanced {
                    advanced
                        .transition(.opacity.combined(with: .move(edge: .top)))
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .animation(.snappy(duration: 0.22), value: timerOn)
        .animation(.snappy(duration: 0.22), value: vocabulariesRaw)
        .safeAreaInset(edge: .bottom) {
            Button(action: begin) { Text("Start").frame(maxWidth: .infinity) }
                .buttonStyle(.cogniPill)
                .padding(.horizontal, 20)
                .padding(.top, 8)
                .padding(.bottom, CogniLayout.bottomBar)
                .background(Color.cogniScreen)
        }
        .sensoryFeedback(.selection, trigger: taps)
    }

    @ViewBuilder
    private var advanced: some View {
        VStack(alignment: .leading, spacing: 28) {
            RRTSection("Objects") {
                ForEach(Array(RRTVocabulary.allCases.enumerated()), id: \.element) { index, vocabulary in
                    if index > 0 { RRTRowDivider() }
                    RRTCheckRow(title: vocabulary.title, detail: vocabulary.sample,
                                selected: vocabularies.contains(vocabulary)) { toggle(vocabulary) }
                    if vocabulary == .nonsense, vocabularies.contains(.nonsense) {
                        RRTRowDivider()
                        RRTStepperRow(title: "Word length", detail: nil, value: "\(nonsenseLength) letters",
                                      canDecrement: nonsenseLength > 2, canIncrement: nonsenseLength < 8,
                                      decrement: { tap { nonsenseLength -= 1 } }, increment: { tap { nonsenseLength += 1 } })
                            .padding(.leading, 12)
                    }
                    if vocabulary == .garbage, vocabularies.contains(.garbage) {
                        RRTRowDivider()
                        RRTStepperRow(title: "Word length", detail: nil, value: "\(garbageLength) letters",
                                      canDecrement: garbageLength > 2, canIncrement: garbageLength < 12,
                                      decrement: { tap { garbageLength -= 1 } }, increment: { tap { garbageLength += 1 } })
                            .padding(.leading, 12)
                    }
                }
            }

            RRTSection("Modes") {
                ForEach(Array(RRTMode.allCases.enumerated()), id: \.element) { index, mode in
                    if index > 0 { RRTRowDivider() }
                    RRTCheckRow(title: mode.title, detail: mode.example,
                                selected: modes.contains(mode)) { toggle(mode) }
                }
            }

            RRTSection("Progression") {
                RRTStepperRow(title: "Premises", detail: "Where the next run starts",
                              value: "\(premises)",
                              canDecrement: premises > 2, canIncrement: premises < 6,
                              decrement: { tap { premises -= 1 } }, increment: { tap { premises += 1 } })
                RRTRowDivider()
                RRTToggleRow(title: "Auto progression",
                             detail: "Three right in a row adds a premise; two misses in three takes one away",
                             isOn: $autoProgression)
            }
        }
    }

    // MARK: Actions

    /// Every setting change goes through here: one selection tick each.
    private func tap(_ change: () -> Void) {
        change()
        taps += 1
    }

    /// applyRrtDifficulty: one object type, the level's modes, premises and a
    /// running timer. Length and the rest stay as they are.
    private func apply(_ level: RRTDifficulty) {
        taps += 1
        withAnimation(.snappy(duration: 0.22)) {
            vocabulariesRaw = level.vocabulary.rawValue
            modesRaw = RRTSettings.raw(level.modes)
            premises = level.premises
            timerOn = true
            timerSeconds = level.timerSeconds
        }
    }

    /// setRrtObject: toggles one; the last one ticked stays ticked.
    private func toggle(_ vocabulary: RRTVocabulary) {
        var set = Set(vocabularies)
        if set.contains(vocabulary) {
            guard set.count > 1 else { return }
            set.remove(vocabulary)
        } else {
            set.insert(vocabulary)
        }
        tap { vocabulariesRaw = RRTSettings.raw(set) }
    }

    /// toggleRrtModeOption: same rule, at least one mode stays on.
    private func toggle(_ mode: RRTMode) {
        var set = modes
        if set.contains(mode) {
            guard set.count > 1 else { return }
            set.remove(mode)
        } else {
            set.insert(mode)
        }
        tap { modesRaw = RRTSettings.raw(set) }
    }

    private var customSummary: String {
        let objects = vocabularies.map(\.title).joined(separator: ", ")
        let modeList = RRTMode.allCases.filter { modes.contains($0) }.map { $0.title.lowercased() }.joined(separator: " + ")
        let timer = timerOn ? "\(timerSeconds) s timer" : "no timer"
        return "Custom: \(objects), \(modeList), \(premises) premises, \(timer)."
    }

    // The site's 5 / 10 / 15 min presets sit on this ladder; the custom field
    // becomes the in-between stops.
    private static let minuteStops = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30]
    private static let trialStops = [5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60]

    private static func step(_ value: Int, down: Bool, stops: [Int]) -> Int {
        if down { return stops.last { $0 < value } ?? stops[0] }
        return stops.first { $0 > value } ?? stops[stops.count - 1]
    }
}

// MARK: - Pieces

/// A muted eyebrow over a card of rows.
private struct RRTSection<Content: View>: View {
    let title: String
    let content: Content

    init(_ title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Eyebrow(title)
                .padding(.leading, 4)
            VStack(spacing: 0) { content }
                .frame(maxWidth: .infinity)
                .background(.card, in: .rect(cornerRadius: 16, style: .continuous))
        }
    }
}

private struct RRTRowDivider: View {
    var body: some View {
        Rectangle()
            .fill(.line)
            .frame(height: 1)
            .padding(.leading, 16)
    }
}

private struct RRTRowLabel: View {
    let title: String
    let detail: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
                .font(.labBody)
                .foregroundStyle(.ink)
            if let detail {
                Text(detail)
                    .font(.labSmall)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct RRTStepperRow: View {
    let title: String
    let detail: String?
    let value: String
    let canDecrement: Bool
    let canIncrement: Bool
    let decrement: () -> Void
    let increment: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            RRTRowLabel(title: title, detail: detail)
            Text(value)
                .font(.labBody)
                .monospacedDigit()
                .foregroundStyle(.ink)
                .contentTransition(.numericText())
                .animation(.snappy(duration: 0.2), value: value)
            HStack(spacing: 0) {
                stepButton("minus", enabled: canDecrement, label: "Decrease \(title.lowercased())", action: decrement)
                Rectangle().fill(.line).frame(width: 1, height: 18)
                stepButton("plus", enabled: canIncrement, label: "Increase \(title.lowercased())", action: increment)
            }
            .background(.raised, in: .rect(cornerRadius: 10, style: .continuous))
        }
        .padding(.leading, 16)
        .padding(.trailing, 12)
        .padding(.vertical, 8)
        .frame(minHeight: 60)
        .accessibilityElement(children: .contain)
    }

    private func stepButton(_ symbol: String, enabled: Bool, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(Color.cogniInkStrong)
                .frame(width: 44, height: 36)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.35)
        .accessibilityLabel(label)
    }
}

private struct RRTToggleRow: View {
    let title: String
    let detail: String?
    @Binding var isOn: Bool

    var body: some View {
        Toggle(isOn: $isOn) {
            RRTRowLabel(title: title, detail: detail)
        }
        .tint(Color.cogniSwitch)
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .frame(minHeight: 60)
    }
}

private struct RRTCheckRow: View {
    let title: String
    let detail: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                RRTRowLabel(title: title, detail: detail)
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 21, weight: .regular))
                    .foregroundStyle(selected ? Color.cogniAccent : Color.cogniFaint)
                    .contentTransition(.symbolEffect(.replace))
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
            .frame(minHeight: 60)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// A difficulty segment: 44pt, 10pt corners, slate when picked.
private struct RRTSegmentStyle: ButtonStyle {
    var selected: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 15, weight: .medium))
            .foregroundStyle(selected ? Color.cogniOnAccent : Color.cogniInkStrong)
            .frame(height: 44)
            .background(selected ? Color.cogniAccent : configuration.isPressed ? Color.cogniLine : Color.cogniRaised,
                        in: .rect(cornerRadius: 10, style: .continuous))
            .contentShape(.rect(cornerRadius: 10, style: .continuous))
            .animation(.easeOut(duration: 0.18), value: selected)
            .accessibilityAddTraits(selected ? .isSelected : [])
    }
}
