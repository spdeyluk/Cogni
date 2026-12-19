import SwiftUI

// Inhibitory Control Training (ICT): port of the site's "ict" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct InhibitoryControlGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Inhibition",
        title: "Inhibitory Control Training (ICT)",
        steps: [
            "Respond fast to the 'go' cue every time it appears.",
            "But when a stop signal shows up right after, withhold your response — don't tap.",
            "The stop signal gets trickier as you improve, training your brakes.",
            "It's the self-control muscle behind resisting impulses."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Inhibitory Control Training (ICT)")
    }
}
