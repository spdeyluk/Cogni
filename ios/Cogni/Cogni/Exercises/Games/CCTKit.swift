import SwiftUI
import AVFoundation

// Shared pieces for the two control trainers, Cognitive Control (CCT) and
// Inhibitory Control (ICT): an interruptible sleep for the game loops, the
// spoken cues, the right/wrong colours of the site's in-play screens, a
// touch-down pad for timed answers, and the settings card grammar both setup
// sheets are built from. Everything is prefixed CCT so it can't collide with
// the other games' files.

// MARK: - Colours

extension Color {
    /// The site's --success (luxe.css): sage on dark, forest on light.
    nonisolated static var cctRight: Color {
        Color(uiColor: UIColor { $0.userInterfaceStyle == .dark
            ? UIColor(red: 181 / 255, green: 205 / 255, blue: 185 / 255, alpha: 1)
            : UIColor(red: 47 / 255, green: 110 / 255, blue: 69 / 255, alpha: 1) })
    }
    /// The site's --error (luxe.css): clay on dark, brick on light.
    nonisolated static var cctWrong: Color {
        Color(uiColor: UIColor { $0.userInterfaceStyle == .dark
            ? UIColor(red: 214 / 255, green: 163 / 255, blue: 155 / 255, alpha: 1)
            : UIColor(red: 168 / 255, green: 70 / 255, blue: 59 / 255, alpha: 1) })
    }
}

// MARK: - Maths shared with the site's scoring

enum CCTMath {
    /// main.js `mean`: nil for an empty list.
    static func mean(_ values: [Double]) -> Double? {
        values.isEmpty ? nil : values.reduce(0, +) / Double(values.count)
    }

    /// main.js `roundMetric`: two decimals.
    static func round2(_ value: Double) -> Double {
        (value * 100).rounded() / 100
    }

    /// main.js `calculateWeightedScore`.
    static func weightedScore(accuracy: Double, difficulty: Double) -> Double {
        round2(accuracy * 100 * max(0.25, difficulty))
    }

    static func ms(_ duration: Duration) -> Double {
        let parts = duration.components
        return Double(parts.seconds) * 1000 + Double(parts.attoseconds) / 1e15
    }

    /// Reads a stored setting, falling back to `fallback` when unset. Accepts
    /// launch-argument strings too (`-ex.cct.minutes 1`).
    static func double(_ key: String, _ fallback: Double) -> Double {
        let defaults = UserDefaults.standard
        return defaults.object(forKey: key) == nil ? fallback : defaults.double(forKey: key)
    }

    static func int(_ key: String, _ fallback: Int) -> Int {
        let defaults = UserDefaults.standard
        return defaults.object(forKey: key) == nil ? fallback : defaults.integer(forKey: key)
    }

    static func bool(_ key: String, _ fallback: Bool) -> Bool {
        let defaults = UserDefaults.standard
        return defaults.object(forKey: key) == nil ? fallback : defaults.bool(forKey: key)
    }

    static func string(_ key: String, _ fallback: String) -> String {
        UserDefaults.standard.string(forKey: key) ?? fallback
    }
}

// MARK: - Interruptible sleep

/// A sleep for game loops that a tap can cut short: `sleep(for:)` returns when
/// the time is up, when `wake()` is called, or when the task is cancelled
/// (the view went away). No Timers; everything dies with the view's `.task`.
final class CCTWaker {
    private var continuation: CheckedContinuation<Void, Never>?
    private var timer: Task<Void, Never>?

    func sleep(for duration: Duration) async {
        guard duration > .zero, !Task.isCancelled else { return }
        await withTaskCancellationHandler {
            await withCheckedContinuation { continuation in
                self.continuation = continuation
                timer = Task { [weak self] in
                    do { try await Task.sleep(for: duration) } catch { return }
                    self?.wake()
                }
            }
        } onCancel: {
            Task { @MainActor [weak self] in self?.wake() }
        }
    }

    func wake() {
        timer?.cancel()
        timer = nil
        continuation?.resume()
        continuation = nil
    }
}

// MARK: - Spoken cues

/// The site's speakCueWithBrowserVoice: cancel what's playing, say the cue a
/// touch faster than normal at 85% volume. Plays through the silent switch,
/// since a spoken digit is the whole stimulus.
final class CCTVoice {
    // Lazy: the game view (and so this) is rebuilt on every parent redraw;
    // the synthesizer only spins up when a cue is actually spoken.
    private lazy var synthesizer = AVSpeechSynthesizer()
    private lazy var voice = AVSpeechSynthesisVoice(language: "en-US")
    private var active = false

    func prepare() {
        guard !active else { return }
        active = true
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
        try? session.setActive(true)
        // A silent utterance loads the voice, so the first cue isn't late.
        let warm = AVSpeechUtterance(string: " ")
        warm.volume = 0
        synthesizer.speak(warm)
    }

    func say(_ text: String) {
        if !active { prepare() }
        synthesizer.stopSpeaking(at: .immediate)
        let utterance = AVSpeechUtterance(string: text)
        utterance.voice = voice
        utterance.rate = min(AVSpeechUtteranceMaximumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * 1.15)
        utterance.volume = 0.85
        synthesizer.speak(utterance)
    }

    func stop() {
        guard active else { return }
        active = false
        synthesizer.stopSpeaking(at: .immediate)
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}

// MARK: - Touch-down pad

/// A tap target that fires on touch-down, like a key, so reaction times stop
/// on the press rather than the release. `label` gets the pressed state.
struct CCTPressPad<Label: View>: View {
    var enabled = true
    var accessibilityName: String
    let action: () -> Void
    @ViewBuilder let label: (_ pressed: Bool) -> Label

    @GestureState private var pressed = false

    var body: some View {
        label(pressed)
            .contentShape(.rect)
            .gesture(
                DragGesture(minimumDistance: 0)
                    .updating($pressed) { _, state, _ in state = true }
            )
            .onChange(of: pressed) { _, isDown in
                if isDown, enabled { action() }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(accessibilityName)
            .accessibilityAddTraits(.isButton)
            .accessibilityAction { if enabled { action() } }
    }
}

// MARK: - Settings grammar

/// One group of settings: a mono eyebrow, then the rows on a 16pt card.
struct CCTSettingsGroup<Content: View>: View {
    var title: String?
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let title {
                Eyebrow(title).padding(.leading, 2)
            }
            VStack(alignment: .leading, spacing: 0) { content }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16)
                .padding(.vertical, 6)
                .background(.card, in: .rect(cornerRadius: 16, style: .continuous))
        }
    }
}

struct CCTRowDivider: View {
    var body: some View {
        Rectangle().fill(Color.cogniLine).frame(height: 1)
    }
}

/// A row: the setting's name (and a quiet line under it) on the left, the
/// control on the right.
struct CCTSettingRow<Trailing: View>: View {
    let title: String
    var detail: String?
    @ViewBuilder var trailing: Trailing

    var body: some View {
        HStack(spacing: 12) {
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
            Spacer(minLength: 8)
            trailing
        }
        .frame(minHeight: 56)
        .padding(.vertical, 4)
    }
}

/// A full-width row of equal options. `selection` nil = none picked (a custom
/// mix of values that matches no preset).
struct CCTChoices<Value: Hashable>: View {
    let options: [(value: Value, label: String)]
    let selection: Value?
    let pick: (Value) -> Void

    var body: some View {
        HStack(spacing: 8) {
            ForEach(options.indices, id: \.self) { i in
                let option = options[i]
                Button { pick(option.value) } label: {
                    Text(option.label).frame(maxWidth: .infinity)
                }
                .buttonStyle(CCTChoiceStyle(selected: option.value == selection))
            }
        }
        .sensoryFeedback(.selection, trigger: selection)
    }
}

/// kled's quiet button as a picker cell: raised grey, slate when picked.
struct CCTChoiceStyle: ButtonStyle {
    var selected: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 15, weight: .medium))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .padding(.horizontal, 8)
            .frame(minHeight: 44)
            .foregroundStyle(selected ? Color.cogniOnAccent : Color.cogniInkStrong)
            .background(selected ? Color.cogniAccent : configuration.isPressed ? Color.cogniLine : Color.cogniRaised,
                        in: .rect(cornerRadius: 10, style: .continuous))
            .contentShape(.rect(cornerRadius: 10, style: .continuous))
            .animation(.easeOut(duration: 0.15), value: selected)
            .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// − value + in one raised capsule; 44pt targets, VoiceOver adjustable.
struct CCTStepper: View {
    @Binding var value: Double
    let range: ClosedRange<Double>
    let step: Double
    var enabled = true
    let format: (Double) -> String

    var body: some View {
        HStack(spacing: 0) {
            stepButton("minus", disabled: value <= range.lowerBound) { nudge(-1) }
            Text(format(value))
                .font(.system(size: 15, weight: .medium))
                .monospacedDigit()
                .foregroundStyle(.ink)
                .lineLimit(1)
                .contentTransition(.numericText(value: value))
                .animation(.snappy(duration: 0.2), value: value)
                .frame(minWidth: 66)
            stepButton("plus", disabled: value >= range.upperBound) { nudge(1) }
        }
        .frame(height: 44)
        .background(Color.cogniRaised, in: .rect(cornerRadius: 10, style: .continuous))
        .opacity(enabled ? 1 : 0.4)
        .disabled(!enabled)
        .sensoryFeedback(.selection, trigger: value)
        .accessibilityElement(children: .ignore)
        .accessibilityValue(format(value))
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: nudge(1)
            case .decrement: nudge(-1)
            @unknown default: break
            }
        }
    }

    private func stepButton(_ symbol: String, disabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 13, weight: .semibold))
                .frame(width: 44, height: 44)
                .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color.cogniInkStrong)
        .opacity(disabled ? 0.3 : 1)
        .disabled(disabled)
    }

    private func nudge(_ direction: Double) {
        let next = ((value + direction * step) / step).rounded() * step
        value = min(range.upperBound, max(range.lowerBound, next))
    }
}

extension Binding where Value == Int {
    /// An Int setting driven by a Double control (the stepper).
    var cctDouble: Binding<Double> {
        let base = self
        return Binding<Double>(get: { Double(base.wrappedValue) }, set: { base.wrappedValue = Int($0.rounded()) })
    }
}

/// The header every setup sheet opens with.
struct CCTSetupHeader: View {
    let tag: String
    let title: String
    let lede: String

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Eyebrow(tag)
            Text(title)
                .font(.labTitle)
                .foregroundStyle(.ink)
            Text(lede)
                .font(.labSmall)
                .foregroundStyle(.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// "Advanced" as a quiet disclosure row that opens a card below it.
struct CCTAdvancedToggle: View {
    @Binding var open: Bool

    var body: some View {
        Button {
            withAnimation(.snappy(duration: 0.28)) { open.toggle() }
        } label: {
            HStack {
                Eyebrow("Advanced")
                Spacer()
                Image(systemName: "chevron.down")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(.muted)
                    .rotationEffect(.degrees(open ? 180 : 0))
            }
            .padding(.horizontal, 2)
            .frame(minHeight: 44)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(open ? "Hide advanced settings" : "Show advanced settings")
    }
}

/// The Start bar pinned under a setup sheet: a summary line, then Start.
struct CCTStartBar: View {
    let summary: String
    let begin: () -> Void

    var body: some View {
        VStack(spacing: 10) {
            Text(summary)
                .font(.labSmall)
                .monospacedDigit()
                .foregroundStyle(.muted)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            Button(action: begin) {
                Text("Start").frame(maxWidth: .infinity)
            }
            .buttonStyle(.cogniPill)
        }
        .padding(.horizontal, 20)
        .padding(.top, 10)
        .padding(.bottom, CogniLayout.bottomBar)
        .background(Color.cogniScreen)
    }
}

/// "2.5 s", "0.5 s", "10 s".
func cctSeconds(_ value: Double) -> String {
    value == value.rounded() ? "\(Int(value)) s" : String(format: "%.1f s", value)
}

/// "5 min", "1.5 min", "30 s".
func cctMinutes(_ value: Double) -> String {
    if value < 1 { return "\(Int((value * 60).rounded())) s" }
    return value == value.rounded() ? "\(Int(value)) min" : String(format: "%.1f min", value)
}
