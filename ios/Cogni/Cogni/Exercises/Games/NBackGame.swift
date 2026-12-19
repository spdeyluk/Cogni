import SwiftUI

// N-Back: port of the site's "nback" exercise (src/app/main.js startSession /
// showTrial / markModality / finishTrial / finishSession, logic in
// src/core/exercises/quadNBack.js). A cue shows for the whole cue time, the
// board clears for 360 ms (80 ms with feedback hidden), next cue. Tap a cue's
// button when it matches the one N back. Auto progression moves N between
// rounds. Rules live in NBackEngine, the surface in NBackBoard, settings in
// NBackSettings, the run loop in NBackSession.
struct NBackGame: ExerciseGame {
    let context: ExerciseContext
    @State private var session: NBackSession

    init(context: ExerciseContext) {
        self.context = context
        _session = State(initialValue: NBackSession(context: context))
    }

    static let intro = ExerciseIntro(
        tag: "Working memory",
        title: "N-Back",
        steps: [
            "A stream of cues plays one at a time — a square lights up, a color, a shape, a sound.",
            "Your job: is the current cue the same as the one N steps back? At 2-back, compare to two cues ago.",
            "Tap the matching buttons when a cue repeats from N back. Say nothing if it doesn't.",
            "It's meant to feel hard — that mental strain is the training."
        ]
    )

    static func setup(begin: @escaping () -> Void) -> AnyView? {
        AnyView(NBackSetupView(begin: begin))
    }

    var body: some View {
        GeometryReader { proxy in
            let width = proxy.size.width - 40
            let side = min(320, proxy.size.width - 56, proxy.size.height * 0.48)
            let buttons = session.buttonOrder
            let diameter = min(96, (width - CGFloat(buttons.count - 1) * 12) / CGFloat(max(1, buttons.count)))

            VStack(spacing: 0) {
                Spacer(minLength: 12)
                NBackBoard(trial: session.current, active: Set(session.settings.modalities), side: side)
                Spacer(minLength: 28)
                    .frame(maxHeight: 52)
                HStack(spacing: 12) {
                    ForEach(buttons) { modality in
                        NBackMatchButton(modality: modality,
                                         mark: session.marks[modality],
                                         flashing: session.flashing.contains(modality),
                                         diameter: diameter,
                                         enabled: session.accepting) {
                            session.press(modality)
                        }
                    }
                }
                if session.isOpenEnded {
                    Button("Finish") { session.finishNow() }
                        .buttonStyle(.cogniQuiet(.compact))
                        .padding(.top, 28)
                        .disabled(session.results.isEmpty)
                }
                Spacer(minLength: 12)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .padding(.bottom, 8)
        .task { await session.run() }
        .onDisappear { session.stop() }
        .sensoryFeedback(trigger: session.haptic) { _, new in new?.feedback }
    }
}
