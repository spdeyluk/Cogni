import SwiftUI

// The CCT settings sheet (public/index.html .cct-controls, main.js
// syncCctSettingLabels / wireDifficultyGroup("cct-difficulty")) as calm cards:
// difficulty up top, the session's length and cue mode, then the pacing rules
// under Advanced. Choices persist in ex.cct.* and apply to playlist runs too.

enum CCTSettings {
    static let minutesKey = "ex.cct.minutes"
    static let cueModeKey = "ex.cct.cueMode"
    static let startIntervalKey = "ex.cct.startInterval"
    static let minIntervalKey = "ex.cct.minInterval"
    static let adaptiveKey = "ex.cct.adaptive"
    static let correctStepKey = "ex.cct.correctStep"
    static let wrongStepKey = "ex.cct.wrongStep"

    // The sheet opens on Medium, so its values are the defaults.
    static let minutes = 5.0
    static let cueMode = "voice"
    static let startInterval = 2.5
    static let minInterval = 1.0
    static let adaptive = true
    static let correctStep = 120
    static let wrongStep = 220

    struct Preset {
        let id: String
        let label: String
        let start: Double
        let min: Double
        let text: String
    }

    // main.js wireDifficultyGroup("cct-difficulty"): a faster interval is harder.
    static let presets = [
        Preset(id: "easy", label: "Easy", start: 3, min: 2, text: "Slower pace (3 s → 2 s). A gentle warm-up."),
        Preset(id: "medium", label: "Medium", start: 2.5, min: 1, text: "Standard pace (2.5 s → 1 s). The standard challenge."),
        Preset(id: "hard", label: "Hard", start: 1.5, min: 0.5, text: "Fast pace (1.5 s → 0.5 s). Serious load.")
    ]

    /// The saved settings as a run's config (main.js readCctConfig, with its clamps).
    static func config(minutesOverride: Int?) -> CCTConfig {
        let length = minutesOverride.map { Double($0) } ?? CCTMath.double(minutesKey, Self.minutes)
        return CCTConfig(
            durationSeconds: min(60, max(0.5, length)) * 60,
            startingIntervalMs: min(10, max(0.5, CCTMath.double(startIntervalKey, startInterval))) * 1000,
            minimumIntervalMs: min(10, max(0.5, CCTMath.double(minIntervalKey, minInterval))) * 1000,
            adaptive: CCTMath.bool(adaptiveKey, adaptive),
            correctStepMs: Double(min(1000, max(0, CCTMath.int(correctStepKey, correctStep)))),
            wrongStepMs: Double(min(1500, max(0, CCTMath.int(wrongStepKey, wrongStep)))),
            voice: CCTMath.string(cueModeKey, cueMode) != "text"
        )
    }
}

struct CCTSetupView: View {
    let begin: () -> Void

    @AppStorage(CCTSettings.minutesKey) private var minutes = CCTSettings.minutes
    @AppStorage(CCTSettings.cueModeKey) private var cueMode = CCTSettings.cueMode
    @AppStorage(CCTSettings.startIntervalKey) private var startInterval = CCTSettings.startInterval
    @AppStorage(CCTSettings.minIntervalKey) private var minInterval = CCTSettings.minInterval
    @AppStorage(CCTSettings.adaptiveKey) private var adaptive = CCTSettings.adaptive
    @AppStorage(CCTSettings.correctStepKey) private var correctStep = CCTSettings.correctStep
    @AppStorage(CCTSettings.wrongStepKey) private var wrongStep = CCTSettings.wrongStep
    @State private var showAdvanced = false

    private var preset: CCTSettings.Preset? {
        CCTSettings.presets.first { $0.start == startInterval && $0.min == minInterval }
    }

    private var explainer: String {
        preset?.text ?? "Custom pace (\(cctSeconds(startInterval)) → \(cctSeconds(minInterval)))."
    }

    private var summary: String {
        let pace = adaptive
            ? "\(cctSeconds(startInterval)) → \(cctSeconds(minInterval))"
            : "\(cctSeconds(startInterval)) fixed"
        return "\(cctMinutes(minutes)) · \(cueMode == "text" ? "Text" : "Voice") · \(pace)"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                CCTSetupHeader(
                    tag: "Cognitive control",
                    title: "Cognitive Control Training",
                    lede: "Hear or see each digit, then enter the sum of that digit and the one immediately before it."
                )

                CCTSettingsGroup(title: "Difficulty") {
                    VStack(alignment: .leading, spacing: 12) {
                        CCTChoices(
                            options: CCTSettings.presets.map { (value: $0.id, label: $0.label) },
                            selection: preset?.id
                        ) { id in
                            guard let p = CCTSettings.presets.first(where: { $0.id == id }) else { return }
                            withAnimation(.snappy(duration: 0.2)) {
                                startInterval = p.start
                                minInterval = p.min
                            }
                        }
                        Text(explainer)
                            .font(.labSmall)
                            .foregroundStyle(.muted)
                            .contentTransition(.opacity)
                    }
                    .padding(.vertical, 10)
                }

                CCTSettingsGroup(title: "Session") {
                    VStack(alignment: .leading, spacing: 10) {
                        CCTSettingRow(title: "Time") {
                            CCTStepper(value: $minutes, range: 0.5...60, step: 0.5, format: cctMinutes)
                        }
                        CCTChoices(
                            options: [(value: 5.0, label: "5 min"), (value: 10.0, label: "10 min"), (value: 15.0, label: "15 min")],
                            selection: [5.0, 10.0, 15.0].contains(minutes) ? minutes : nil
                        ) { minutes = $0 }
                        .padding(.bottom, 10)
                    }
                    CCTRowDivider()
                    VStack(alignment: .leading, spacing: 10) {
                        CCTSettingRow(title: "Numbers", detail: cueMode == "text"
                                      ? "Each digit is shown on screen."
                                      : "Each digit is spoken; the screen stays blank.") { EmptyView() }
                        CCTChoices(
                            options: [(value: "voice", label: "Voice"), (value: "text", label: "Text")],
                            selection: cueMode
                        ) { cueMode = $0 }
                        .padding(.bottom, 10)
                    }
                }

                VStack(alignment: .leading, spacing: 10) {
                    CCTAdvancedToggle(open: $showAdvanced)
                    if showAdvanced {
                        CCTSettingsGroup {
                            CCTSettingRow(title: "Starting interval", detail: "Time per digit at the start.") {
                                CCTStepper(value: $startInterval, range: 0.5...10, step: 0.5, format: cctSeconds)
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Minimum interval", detail: "The fastest it can get.") {
                                CCTStepper(value: $minInterval, range: 0.5...10, step: 0.5, format: cctSeconds)
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Adaptive interval", detail: "Speeds up when you're right, slows when you're not.") {
                                Toggle("Adaptive interval", isOn: $adaptive)
                                    .labelsHidden()
                                    .tint(.cogniSwitch)
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Correct step", detail: "Faster after a right answer.") {
                                CCTStepper(value: $correctStep.cctDouble, range: 0...1000, step: 20, enabled: adaptive) {
                                    "\(Int($0)) ms"
                                }
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Wrong step", detail: "Slower after a miss.") {
                                CCTStepper(value: $wrongStep.cctDouble, range: 0...1500, step: 20, enabled: adaptive) {
                                    "\(Int($0)) ms"
                                }
                            }
                        }
                        .transition(.opacity.combined(with: .move(edge: .top)))
                    }
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 24)
        }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom) {
            CCTStartBar(summary: summary, begin: begin)
        }
    }
}
