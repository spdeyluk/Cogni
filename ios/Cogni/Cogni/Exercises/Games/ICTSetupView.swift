import SwiftUI

// The ICT settings sheet (public/index.html .ict-controls, main.js
// applyIctDifficulty, updateIctTrialCountFromSessionTime, readIctConfig) as
// calm cards: difficulty, the session's size and cues, then the stop-signal
// mechanics under Advanced. Choices persist in ex.ict.*. The stop delay
// carries over between sessions, like the site's Initial SSD field, which the
// staircase rewrites after every stop trial.

enum ICTSettings {
    static let blocksKey = "ex.ict.blocks"
    static let trialsPerBlockKey = "ex.ict.trialsPerBlock"
    static let stopProbabilityKey = "ex.ict.stopProbability"
    static let cueTypeKey = "ex.ict.cueType"
    static let calibrationTrialsKey = "ex.ict.calibrationTrials"
    static let fixationMsKey = "ex.ict.fixationMs"
    static let ssdKey = "ex.ict.ssd"
    static let ssdStepKey = "ex.ict.ssdStep"
    static let stopSignalKey = "ex.ict.stopSignal"
    static let softDeadlineEnabledKey = "ex.ict.softDeadlineEnabled"
    static let softDeadlineMsKey = "ex.ict.softDeadlineMs"

    // The sheet opens on Medium; the rest are the site sheet's own defaults.
    static let blocks = 1
    static let trialsPerBlock = 36
    static let stopProbability = 25
    static let cueType = "arrows"
    static let calibrationTrials = 8
    static let fixationMs = 1000
    static let ssd = 0
    static let ssdStep = 50
    static let stopSignal = "triangle"
    static let softDeadlineEnabled = true
    static let softDeadlineMs = 1200

    struct Preset {
        let id: String
        let label: String
        let trials: Int
        let stopProbability: Int
        let cue: String
        let text: String
    }

    // main.js ictDifficultyPresets: rarer stops and conflicting cues are harder.
    static let presets = [
        Preset(id: "easy", label: "Easy", trials: 24, stopProbability: 30, cue: "arrows",
               text: "24 trials, frequent stops, arrow cues. Easier to inhibit."),
        Preset(id: "medium", label: "Medium", trials: 36, stopProbability: 25, cue: "arrows",
               text: "36 trials, a standard stop rate. The standard challenge."),
        Preset(id: "hard", label: "Hard", trials: 48, stopProbability: 15, cue: "food",
               text: "48 trials, rare stops, conflicting cues. Serious load.")
    ]

    /// updateIctTrialCountFromSessionTime: minutes → blocks of at most 80 trials.
    static func blocksAndTrials(minutes: Double, secondsPerTrial: Double = 1.8) -> (blocks: Int, trials: Int) {
        let total = min(640, max(8, Int((minutes * 60 / secondsPerTrial).rounded())))
        let blocks = min(8, max(1, Int((Double(total) / 80).rounded(.up))))
        let trials = min(80, max(8, Int((Double(total) / Double(blocks)).rounded(.up))))
        return (blocks, trials)
    }

    /// The saved settings as a run's config (readIctConfig, with its clamps).
    /// A playlist block sizes the run from its minutes, as applyRoutineIctSettings does.
    static func config(minutesOverride: Int?) -> ICTConfig {
        let fixation = Double(min(2000, max(100, CCTMath.int(fixationMsKey, fixationMs))))
        let deadlineOn = CCTMath.bool(softDeadlineEnabledKey, softDeadlineEnabled)
        let deadline = Double(min(3000, max(350, CCTMath.int(softDeadlineMsKey, softDeadlineMs))))
        var blocks = min(8, max(1, CCTMath.int(blocksKey, Self.blocks)))
        var trials = min(80, max(8, CCTMath.int(trialsPerBlockKey, trialsPerBlock)))
        if let minutes = minutesOverride {
            // routineSecondsPerTrial: fixation + deadline per trial, 8...320 trials.
            let perTrial = max(0.45, (fixation + deadline) / 1000)
            let total = min(320, max(8, Int((Double(minutes) * 60 / perTrial).rounded())))
            blocks = min(8, max(1, Int((Double(total) / 80).rounded(.up))))
            trials = min(80, max(8, Int((Double(total) / Double(blocks)).rounded(.up))))
        }
        let signal = CCTMath.string(stopSignalKey, stopSignal)
        return ICTConfig(
            food: CCTMath.string(cueTypeKey, cueType) == "food",
            blocks: blocks,
            trialsPerBlock: trials,
            calibrationTrials: min(40, max(0, CCTMath.int(calibrationTrialsKey, calibrationTrials))),
            fixationMs: fixation,
            stopProbability: Double(min(50, max(5, CCTMath.int(stopProbabilityKey, stopProbability)))) / 100,
            stopSignalDelayMs: Double(min(900, max(0, CCTMath.int(ssdKey, ssd)))),
            stopSignalStepMs: Double(min(150, max(10, CCTMath.int(ssdStepKey, ssdStep)))),
            minStopSignalDelayMs: 0,
            maxStopSignalDelayMs: 900,
            stopSignal: ICTStopSignal(rawValue: signal) ?? .triangle,
            softDeadlineEnabled: deadlineOn,
            softDeadlineMs: deadline
        )
    }
}

struct ICTSetupView: View {
    let begin: () -> Void

    @AppStorage(ICTSettings.blocksKey) private var blocks = ICTSettings.blocks
    @AppStorage(ICTSettings.trialsPerBlockKey) private var trialsPerBlock = ICTSettings.trialsPerBlock
    @AppStorage(ICTSettings.stopProbabilityKey) private var stopProbability = ICTSettings.stopProbability
    @AppStorage(ICTSettings.cueTypeKey) private var cueType = ICTSettings.cueType
    @AppStorage(ICTSettings.calibrationTrialsKey) private var calibrationTrials = ICTSettings.calibrationTrials
    @AppStorage(ICTSettings.fixationMsKey) private var fixationMs = ICTSettings.fixationMs
    @AppStorage(ICTSettings.ssdKey) private var ssd = ICTSettings.ssd
    @AppStorage(ICTSettings.ssdStepKey) private var ssdStep = ICTSettings.ssdStep
    @AppStorage(ICTSettings.stopSignalKey) private var stopSignal = ICTSettings.stopSignal
    @AppStorage(ICTSettings.softDeadlineEnabledKey) private var softDeadlineEnabled = ICTSettings.softDeadlineEnabled
    @AppStorage(ICTSettings.softDeadlineMsKey) private var softDeadlineMs = ICTSettings.softDeadlineMs
    @State private var showAdvanced = false

    private var preset: ICTSettings.Preset? {
        ICTSettings.presets.first {
            $0.trials == trialsPerBlock && $0.stopProbability == stopProbability && $0.cue == cueType
        }
    }

    private var explainer: String {
        preset?.text ?? "Custom: \(trialsPerBlock) trials per block, \(stopProbability)% stops, \(cueType == "food" ? "food" : "arrow") cues."
    }

    private var timePreset: Double? {
        [5.0, 10.0, 15.0].first {
            let fit = ICTSettings.blocksAndTrials(minutes: $0)
            return fit.blocks == blocks && fit.trials == trialsPerBlock
        }
    }

    private var totalTrials: Int { calibrationTrials + blocks * trialsPerBlock }

    private var summary: String {
        // Fixation, a typical answer and the pause after it, per trial.
        let seconds = Double(totalTrials) * (Double(fixationMs) + 450 + 560) / 1000
        let minutes = max(0.5, (seconds / 30).rounded() / 2)
        return "\(totalTrials) trials · about \(cctMinutes(minutes)) · \(stopProbability)% stops"
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                CCTSetupHeader(
                    tag: "Inhibition",
                    title: "Inhibitory Control Training",
                    lede: "Respond quickly to go cues, but withhold your response when the stop signal appears."
                )

                CCTSettingsGroup(title: "Difficulty") {
                    VStack(alignment: .leading, spacing: 12) {
                        CCTChoices(
                            options: ICTSettings.presets.map { (value: $0.id, label: $0.label) },
                            selection: preset?.id
                        ) { id in
                            guard let p = ICTSettings.presets.first(where: { $0.id == id }) else { return }
                            withAnimation(.snappy(duration: 0.2)) {
                                trialsPerBlock = p.trials
                                stopProbability = p.stopProbability
                                cueType = p.cue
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
                        CCTSettingRow(title: "Time", detail: "Sets the blocks and trials below.") { EmptyView() }
                        CCTChoices(
                            options: [(value: 5.0, label: "5 min"), (value: 10.0, label: "10 min"), (value: 15.0, label: "15 min")],
                            selection: timePreset
                        ) { minutes in
                            let fit = ICTSettings.blocksAndTrials(minutes: minutes)
                            withAnimation(.snappy(duration: 0.2)) {
                                blocks = fit.blocks
                                trialsPerBlock = fit.trials
                            }
                        }
                        .padding(.bottom, 10)
                    }
                    CCTRowDivider()
                    CCTSettingRow(title: "Trials per block") {
                        CCTStepper(value: $trialsPerBlock.cctDouble, range: 8...80, step: 1) { "\(Int($0))" }
                    }
                    CCTRowDivider()
                    CCTSettingRow(title: "Blocks") {
                        CCTStepper(value: $blocks.cctDouble, range: 1...8, step: 1) { "\(Int($0))" }
                    }
                    CCTRowDivider()
                    CCTSettingRow(title: "Stop probability", detail: "Share of trials with a stop signal.") {
                        CCTStepper(value: $stopProbability.cctDouble, range: 5...50, step: 5) { "\(Int($0))%" }
                    }
                    CCTRowDivider()
                    VStack(alignment: .leading, spacing: 10) {
                        CCTSettingRow(title: "Cues", detail: cueType == "food"
                                      ? "Left for junk food, right for healthy. Stops come on junk food."
                                      : "Press the side the arrow points to.") { EmptyView() }
                        CCTChoices(
                            options: [(value: "arrows", label: "Arrows"), (value: "food", label: "Food cues")],
                            selection: cueType
                        ) { cueType = $0 }
                        .padding(.bottom, 10)
                    }
                }

                VStack(alignment: .leading, spacing: 10) {
                    CCTAdvancedToggle(open: $showAdvanced)
                    if showAdvanced {
                        CCTSettingsGroup {
                            CCTSettingRow(title: "Calibration trials", detail: "Warm-up go trials, never a stop.") {
                                CCTStepper(value: $calibrationTrials.cctDouble, range: 0...40, step: 1) { "\(Int($0))" }
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Fixation", detail: "The + before each cue.") {
                                CCTStepper(value: $fixationMs.cctDouble, range: 100...2000, step: 50) { "\(Int($0)) ms" }
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Stop delay", detail: "When the signal follows the cue. Adapts as you play.") {
                                CCTStepper(value: $ssd.cctDouble, range: 0...900, step: 10) { "\(Int($0)) ms" }
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Stop delay step", detail: "Later after a stop, earlier after a miss.") {
                                CCTStepper(value: $ssdStep.cctDouble, range: 10...150, step: 10) { "\(Int($0)) ms" }
                            }
                            CCTRowDivider()
                            VStack(alignment: .leading, spacing: 10) {
                                CCTSettingRow(title: "Stop signal") { EmptyView() }
                                CCTChoices(
                                    options: [(value: "triangle", label: "Triangle"), (value: "text", label: "STOP text"), (value: "sound", label: "Sound")],
                                    selection: stopSignal
                                ) { stopSignal = $0 }
                                .padding(.bottom, 10)
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Soft deadline", detail: "A right answer after it counts as too slow.") {
                                Toggle("Soft deadline", isOn: $softDeadlineEnabled)
                                    .labelsHidden()
                                    .tint(.cogniSwitch)
                            }
                            CCTRowDivider()
                            CCTSettingRow(title: "Deadline") {
                                CCTStepper(value: $softDeadlineMs.cctDouble, range: 350...3000, step: 50,
                                           enabled: softDeadlineEnabled) { "\(Int($0)) ms" }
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
