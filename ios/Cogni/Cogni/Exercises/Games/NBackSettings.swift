import SwiftUI

// N-Back settings: the site's settings sheet (public/index.html,
// .nback-workbench > .controls) with the same defaults, ranges and presets,
// stored per setting under "ex.nback.<name>".

enum NBackKey {
    static let n = "ex.nback.n"
    static let modalities = "ex.nback.modalities"
    static let minutes = "ex.nback.minutes"
    static let noLimit = "ex.nback.noLimit"
    static let trialTimeMs = "ex.nback.trialTimeMs"
    static let matchChance = "ex.nback.matchChance"
    static let interference = "ex.nback.interference"
    static let feedback = "ex.nback.feedback"
    static let autoProgression = "ex.nback.autoProgression"
    static let advanceThreshold = "ex.nback.advanceThreshold"
    static let advanceStreak = "ex.nback.advanceStreak"
    static let dropThreshold = "ex.nback.dropThreshold"
    static let dropStreak = "ex.nback.dropStreak"
    static let winStreak = "ex.nback.winStreak"
    static let loseStreak = "ex.nback.loseStreak"

    static let all = [n, modalities, minutes, noLimit, trialTimeMs, matchChance, interference, feedback,
                      autoProgression, advanceThreshold, advanceStreak, dropThreshold, dropStreak]
}

struct NBackSettings {
    var n = 2
    var modalities: [NBackModality] = [.position, .audio]
    var minutes = 5
    var noLimit = false
    var trialTimeMs = 3000
    /// Percent, 5...60.
    var matchChance = 25
    /// Percent, 0...60.
    var interference = 20
    /// Show right/wrong on the buttons.
    var feedback = true
    var autoProgression = true
    var advanceThreshold = 80
    var advanceStreak = 1
    var dropThreshold = 50
    var dropStreak = 3

    static let trialTimeRange = 1500...5000
    static let minutesRange = 1...60
    static let defaults = NBackSettings()

    /// updateTrialCountFromSessionTimer: minutes ÷ cue time, 12...2400.
    var trialCount: Int {
        let count = Int((Double(minutes) * 60_000 / Double(trialTimeMs)).rounded())
        return min(max(count, 12), 2400)
    }

    var config: NBackConfig {
        NBackConfig(n: n, activeModalities: modalities,
                    matchChance: Double(matchChance) / 100,
                    interferenceChance: Double(interference) / 100)
    }

    /// "Dual 2-back", "Position 1-back".
    var title: String { NBackSettings.title(n: n, modalities: modalities) }

    static func title(n: Int, modalities: [NBackModality]) -> String {
        let mode = switch modalities.count {
        case 1: modalities[0].name
        case 2: "Dual"
        case 3: "Triple"
        default: "Quad"
        }
        return "\(mode) \(n)-back"
    }

    static func load(_ defaults: UserDefaults = .standard) -> NBackSettings {
        func int(_ key: String, _ fallback: Int) -> Int { defaults.object(forKey: key) as? Int ?? fallback }
        func bool(_ key: String, _ fallback: Bool) -> Bool { defaults.object(forKey: key) as? Bool ?? fallback }
        let base = NBackSettings.defaults
        var s = NBackSettings()
        s.n = min(max(int(NBackKey.n, base.n), NBackProgression.levels.lowerBound), NBackProgression.levels.upperBound)
        s.modalities = NBackModality.list(defaults.string(forKey: NBackKey.modalities) ?? NBackModality.raw(base.modalities))
        s.minutes = min(max(int(NBackKey.minutes, base.minutes), minutesRange.lowerBound), minutesRange.upperBound)
        s.noLimit = bool(NBackKey.noLimit, base.noLimit)
        s.trialTimeMs = min(max(int(NBackKey.trialTimeMs, base.trialTimeMs), trialTimeRange.lowerBound), trialTimeRange.upperBound)
        s.matchChance = min(max(int(NBackKey.matchChance, base.matchChance), 5), 60)
        s.interference = min(max(int(NBackKey.interference, base.interference), 0), 60)
        s.feedback = bool(NBackKey.feedback, base.feedback)
        s.autoProgression = bool(NBackKey.autoProgression, base.autoProgression)
        s.advanceThreshold = int(NBackKey.advanceThreshold, base.advanceThreshold)
        s.advanceStreak = int(NBackKey.advanceStreak, base.advanceStreak)
        s.dropThreshold = int(NBackKey.dropThreshold, base.dropThreshold)
        s.dropStreak = int(NBackKey.dropStreak, base.dropStreak)
        return s
    }
}

/// nbackDifficultyPresets: one tap sets level, cues, length, feedback and
/// interference. Match chance and cue time stay as they are.
enum NBackPreset: String, CaseIterable, Identifiable {
    case easy, medium, hard

    var id: String { rawValue }
    var label: String { rawValue.capitalized }

    var n: Int { switch self { case .easy: 1; case .medium: 2; case .hard: 3 } }
    var modalities: [NBackModality] {
        switch self {
        case .easy: [.position]
        case .medium: [.position, .audio]
        case .hard: [.position, .color, .audio]
        }
    }
    var minutes: Int { self == .easy ? 5 : 10 }
    var feedback: Bool { self != .hard }
    var interference: Int { switch self { case .easy: 0; case .medium: 20; case .hard: 40 } }

    var text: String {
        switch self {
        case .easy: "1-back, one cue, feedback on. A gentle warm-up."
        case .medium: "2-back, position + sound. The standard challenge."
        case .hard: "3-back, three cues, no feedback. Serious cognitive load."
        }
    }

    /// Which preset the current settings are, ignoring length (a preset
    /// sets a length, but changing it afterwards keeps the difficulty).
    static func matching(n: Int, modalities: [NBackModality], feedback: Bool, interference: Int) -> NBackPreset? {
        allCases.first {
            $0.n == n && Set($0.modalities) == Set(modalities) && $0.feedback == feedback && $0.interference == interference
        }
    }
}

// MARK: - Setup sheet

struct NBackSetupView: View {
    let begin: () -> Void

    @AppStorage(NBackKey.n) private var n = NBackSettings.defaults.n
    @AppStorage(NBackKey.modalities) private var modalitiesRaw = NBackModality.raw(NBackSettings.defaults.modalities)
    @AppStorage(NBackKey.minutes) private var minutes = NBackSettings.defaults.minutes
    @AppStorage(NBackKey.noLimit) private var noLimit = NBackSettings.defaults.noLimit
    @AppStorage(NBackKey.trialTimeMs) private var trialTimeMs = NBackSettings.defaults.trialTimeMs
    @AppStorage(NBackKey.matchChance) private var matchChance = NBackSettings.defaults.matchChance
    @AppStorage(NBackKey.interference) private var interference = NBackSettings.defaults.interference
    @AppStorage(NBackKey.feedback) private var feedback = NBackSettings.defaults.feedback
    @AppStorage(NBackKey.autoProgression) private var autoProgression = NBackSettings.defaults.autoProgression
    @AppStorage(NBackKey.advanceThreshold) private var advanceThreshold = NBackSettings.defaults.advanceThreshold
    @AppStorage(NBackKey.advanceStreak) private var advanceStreak = NBackSettings.defaults.advanceStreak
    @AppStorage(NBackKey.dropThreshold) private var dropThreshold = NBackSettings.defaults.dropThreshold
    @AppStorage(NBackKey.dropStreak) private var dropStreak = NBackSettings.defaults.dropStreak
    @State private var showAdvanced = false

    private var modalities: [NBackModality] { NBackModality.list(modalitiesRaw) }
    private var trialCount: Int { NBackSettings(minutes: minutes, trialTimeMs: trialTimeMs).trialCount }
    /// Discrete choices only: sliders don't tick.
    private var hapticSignature: String {
        "\(n)|\(modalitiesRaw)|\(minutes)|\(noLimit)|\(feedback)|\(autoProgression)|\(advanceStreak)|\(dropStreak)"
    }
    private var preset: NBackPreset? {
        NBackPreset.matching(n: n, modalities: modalities, feedback: feedback, interference: interference)
    }
    private static let lengths = [5, 10, 15]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                header
                    .padding(.bottom, 12)
                difficultyCard
                levelCard
                cuesCard
                lengthCard
                advancedCard
            }
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom) {
            Button(action: begin) { Text("Start").frame(maxWidth: .infinity) }
                .buttonStyle(.cogniPill)
                .padding(.horizontal, 20)
                .padding(.bottom, CogniLayout.bottomBar)
                .background(Color.cogniScreen)
        }
        .sensoryFeedback(.selection, trigger: hapticSignature)
    }

    // MARK: Sections

    private var header: some View {
        VStack(alignment: .leading, spacing: 10) {
            Eyebrow("Working memory")
            Text(NBackSettings.title(n: n, modalities: modalities))
                .font(.labHero)
                .foregroundStyle(.ink)
                .contentTransition(.numericText())
                .animation(.snappy, value: n)
            Text(summary)
                .font(.labSmall)
                .monospacedDigit()
                .foregroundStyle(.muted)
        }
    }

    private var summary: String {
        let cues = modalities.map(\.name).joined(separator: ", ")
        let length = noLimit ? "no time limit" : "\(minutes) min"
        return "\(cues) · \(length)"
    }

    private var difficultyCard: some View {
        NBackCard("Difficulty") {
            NBackSegmented(options: NBackPreset.allCases.map { ($0, $0.label) }, selection: preset) { apply($0) }
            Text(preset?.text ?? "Custom settings. Pick a preset to reset level, cues and feedback.")
                .font(.labSmall)
                .foregroundStyle(.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var levelCard: some View {
        NBackCard("Level") {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(n)-back")
                        .font(.labTitle)
                        .monospacedDigit()
                        .foregroundStyle(.ink)
                        .contentTransition(.numericText())
                        .animation(.snappy, value: n)
                    Text(n == 1 ? "Match the cue just before." : "Match the cue \(n) steps back.")
                        .font(.labSmall)
                        .foregroundStyle(.muted)
                }
                Spacer(minLength: 0)
                NBackStepper(value: $n, range: NBackProgression.levels, label: "Level")
            }
        }
    }

    private var cuesCard: some View {
        NBackCard("Cues") {
            Grid(horizontalSpacing: 8, verticalSpacing: 8) {
                GridRow {
                    cueChip(.position)
                    cueChip(.audio)
                }
                GridRow {
                    cueChip(.color)
                    cueChip(.shape)
                }
            }
            Text("Each cue gets its own match button. At least one stays on.")
                .font(.labSmall)
                .foregroundStyle(.muted)
        }
    }

    private func cueChip(_ modality: NBackModality) -> some View {
        let on = modalities.contains(modality)
        return Button {
            toggle(modality)
        } label: {
            HStack(spacing: 8) {
                Image(systemName: NBackSetupView.symbol(modality))
                    .font(.system(size: 14, weight: .medium))
                    .frame(width: 18)
                Text(modality.name)
                Spacer(minLength: 0)
                Image(systemName: on ? "checkmark" : "plus")
                    .font(.system(size: 12, weight: .semibold))
                    .opacity(on ? 1 : 0.55)
            }
            .font(.system(size: 15, weight: .medium))
            .padding(.horizontal, 14)
            .frame(maxWidth: .infinity, minHeight: 44)
            .foregroundStyle(on ? Color.cogniOnAccent : Color.cogniInkStrong)
            .background(on ? Color.cogniAccent : Color.cogniRaised, in: .rect(cornerRadius: 10, style: .continuous))
            .contentShape(.rect(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(NBackPressStyle())
        .accessibilityAddTraits(on ? .isSelected : [])
        .accessibilityHint(on && modalities.count == 1 ? "At least one cue stays on." : "")
    }

    private static func symbol(_ modality: NBackModality) -> String {
        switch modality {
        case .position: "square.grid.3x3"
        case .audio: "speaker.wave.2"
        case .color: "paintpalette"
        case .shape: "triangle"
        }
    }

    private var lengthCard: some View {
        NBackCard("Length") {
            NBackSegmented(options: NBackSetupView.lengths.map { (NBackLength.minutes($0), "\($0) min") } + [(.noLimit, "No limit")],
                           selection: length) { choice in
                switch choice {
                case .minutes(let m):
                    minutes = m
                    noLimit = false
                case .noLimit:
                    noLimit = true
                }
            }
            Text(lengthCaption)
                .font(.labSmall)
                .monospacedDigit()
                .foregroundStyle(.muted)
        }
    }

    private enum NBackLength: Hashable { case minutes(Int), noLimit }

    /// nil when a custom length (Advanced) is set.
    private var length: NBackLength? {
        if noLimit { return .noLimit }
        return NBackSetupView.lengths.contains(minutes) ? .minutes(minutes) : nil
    }

    private var lengthCaption: String {
        let cue = NBackSetupView.seconds(trialTimeMs)
        if noLimit { return "Runs until you tap Finish. \(cue) per cue." }
        let custom = NBackSetupView.lengths.contains(minutes) ? "" : "\(minutes) min. "
        return "\(custom)\(trialCount) cues, \(cue) each."
    }

    // MARK: Advanced

    private var advancedCard: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button {
                withAnimation(.snappy(duration: 0.28)) { showAdvanced.toggle() }
            } label: {
                HStack {
                    Eyebrow("Advanced")
                    Spacer()
                    Image(systemName: "chevron.down")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(.muted)
                        .rotationEffect(.degrees(showAdvanced ? 180 : 0))
                }
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(showAdvanced ? "Hide advanced settings" : "Show advanced settings")

            if showAdvanced {
                VStack(alignment: .leading, spacing: 18) {
                    NBackSliderRow(title: "Cue time", value: NBackSetupView.seconds(trialTimeMs),
                                   number: $trialTimeMs, range: NBackSettings.trialTimeRange, step: 100,
                                   caption: "How long each cue stays up.")
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Custom length").font(.labBody).foregroundStyle(.ink)
                            Text(noLimit ? "No limit is on." : "\(minutes) min").font(.labSmall).monospacedDigit().foregroundStyle(.muted)
                        }
                        Spacer()
                        NBackStepper(value: Binding(get: { minutes }, set: { minutes = $0; noLimit = false }),
                                     range: NBackSettings.minutesRange, label: "Minutes")
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Right and wrong").font(.labBody).foregroundStyle(.ink)
                        NBackSegmented(options: [(true, "Show"), (false, "Hide")], selection: feedback) { feedback = $0 }
                    }
                    NBackSliderRow(title: "Match chance", value: "\(matchChance)%",
                                   number: $matchChance, range: 5...60, step: 1,
                                   caption: "How often a cue repeats from N back.")
                    NBackSliderRow(title: "Interference", value: "\(interference)%",
                                   number: $interference, range: 0...60, step: 1,
                                   caption: "Near misses: repeats from one step off, which feel like matches but aren't.")
                    Rectangle().fill(.line).frame(height: 1)
                    progressionSettings
                    Button("Reset to defaults", action: resetDefaults)
                        .buttonStyle(.cogniQuiet(.compact))
                }
                .padding(.top, 8)
                .padding(.bottom, 4)
                .transition(.opacity)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(.card, in: .rect(cornerRadius: 16, style: .continuous))
    }

    @ViewBuilder
    private var progressionSettings: some View {
        Toggle(isOn: $autoProgression) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Auto progression").font(.labBody).foregroundStyle(.ink)
                Text("Moves the level after each finished round.").font(.labSmall).foregroundStyle(.muted)
            }
        }
        .tint(.cogniSwitch)
        if autoProgression {
            NBackSliderRow(title: "Move up at", value: "\(advanceThreshold)%",
                           number: $advanceThreshold, range: 55...100, step: 1, caption: nil)
            streakRow("after", value: $advanceStreak)
            NBackSliderRow(title: "Move down below", value: "\(dropThreshold)%",
                           number: $dropThreshold, range: 0...75, step: 1, caption: nil)
            streakRow("after", value: $dropStreak)
        }
    }

    private func streakRow(_ title: String, value: Binding<Int>) -> some View {
        HStack {
            Text("\(value.wrappedValue) \(value.wrappedValue == 1 ? "round" : "rounds") in a row")
                .font(.labSmall)
                .monospacedDigit()
                .foregroundStyle(.muted)
            Spacer()
            NBackStepper(value: value, range: 1...5, label: "Rounds in a row")
        }
    }

    // MARK: Actions

    private func apply(_ preset: NBackPreset) {
        n = preset.n
        modalitiesRaw = NBackModality.raw(preset.modalities)
        minutes = preset.minutes
        noLimit = false
        feedback = preset.feedback
        interference = preset.interference
    }

    /// toggleNBackModality: the last cue can't be switched off.
    private func toggle(_ modality: NBackModality) {
        var list = modalities
        if let i = list.firstIndex(of: modality) {
            guard list.count > 1 else { return }
            list.remove(at: i)
        } else {
            list.append(modality)
        }
        modalitiesRaw = NBackModality.raw(list)
    }

    private func resetDefaults() {
        NBackKey.all.forEach { UserDefaults.standard.removeObject(forKey: $0) }
        let d = NBackSettings.defaults
        n = d.n
        modalitiesRaw = NBackModality.raw(d.modalities)
        minutes = d.minutes
        noLimit = d.noLimit
        trialTimeMs = d.trialTimeMs
        matchChance = d.matchChance
        interference = d.interference
        feedback = d.feedback
        autoProgression = d.autoProgression
        advanceThreshold = d.advanceThreshold
        advanceStreak = d.advanceStreak
        dropThreshold = d.dropThreshold
        dropStreak = d.dropStreak
    }

    static func seconds(_ ms: Int) -> String {
        (Double(ms) / 1000).formatted(.number.precision(.fractionLength(1))) + " s"
    }
}

// MARK: - Pieces

/// A settings card: mono eyebrow, then the controls.
private struct NBackCard<Content: View>: View {
    let title: String
    @ViewBuilder var content: Content

    init(_ title: String, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Eyebrow(title)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard(padding: 16)
    }
}

/// One choice from a few: a raised track with the picked segment in slate.
private struct NBackSegmented<Value: Hashable>: View {
    let options: [(Value, String)]
    let selection: Value?
    let onSelect: (Value) -> Void

    var body: some View {
        HStack(spacing: 4) {
            ForEach(Array(options.enumerated()), id: \.offset) { _, option in
                let picked = option.0 == selection
                Button {
                    onSelect(option.0)
                } label: {
                    Text(option.1)
                        .font(.system(size: 14, weight: .medium))
                        .lineLimit(1)
                        .minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity, minHeight: 38)
                        .foregroundStyle(picked ? Color.cogniOnAccent : Color.cogniInkStrong)
                        .background(picked ? Color.cogniAccent : .clear, in: .rect(cornerRadius: 8, style: .continuous))
                        .contentShape(.rect(cornerRadius: 8, style: .continuous))
                }
                .buttonStyle(NBackPressStyle())
                .accessibilityAddTraits(picked ? .isSelected : [])
            }
        }
        .padding(3)
        .background(.raised, in: .rect(cornerRadius: 11, style: .continuous))
        .animation(.snappy(duration: 0.22), value: selection)
    }
}

/// − value + with 44pt squares, for small integer ranges.
private struct NBackStepper: View {
    @Binding var value: Int
    let range: ClosedRange<Int>
    let label: String

    var body: some View {
        HStack(spacing: 8) {
            step("minus", enabled: value > range.lowerBound) { value = max(range.lowerBound, value - 1) }
            step("plus", enabled: value < range.upperBound) { value = min(range.upperBound, value + 1) }
        }
        .accessibilityElement()
        .accessibilityLabel(label)
        .accessibilityValue("\(value)")
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: value = min(range.upperBound, value + 1)
            case .decrement: value = max(range.lowerBound, value - 1)
            @unknown default: break
            }
        }
    }

    private func step(_ symbol: String, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Color.cogniInkStrong)
                .frame(width: 44, height: 44)
                .background(.raised, in: .rect(cornerRadius: 10, style: .continuous))
                .contentShape(.rect(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(NBackPressStyle())
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.4)
    }
}

/// Title, live value, slider, optional caption.
private struct NBackSliderRow: View {
    let title: String
    let value: String
    @Binding var number: Int
    let range: ClosedRange<Int>
    let step: Int
    let caption: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).font(.labBody).foregroundStyle(.ink)
                Spacer()
                Text(value)
                    .font(.system(size: 15, weight: .medium))
                    .monospacedDigit()
                    .foregroundStyle(.ink)
                    .contentTransition(.numericText())
            }
            Slider(value: Binding(get: { Double(number) },
                                  set: { number = Int(($0 / Double(step)).rounded()) * step }),
                   in: Double(range.lowerBound)...Double(range.upperBound),
                   step: Double(step))
                .tint(.cogniAccent)
                .accessibilityLabel(title)
                .accessibilityValue(value)
            if let caption {
                Text(caption)
                    .font(.labSmall)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

/// A quiet press: a touch of dimming and scale, nothing else.
struct NBackPressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .opacity(configuration.isPressed ? 0.78 : 1)
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.easeOut(duration: 0.14), value: configuration.isPressed)
    }
}
