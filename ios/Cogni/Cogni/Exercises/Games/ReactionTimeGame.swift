import SwiftUI

// Reaction Time: port of the site's "reaction" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct ReactionTimeGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Processing speed",
        title: "Reaction Time",
        steps: [
            "The screen starts red — wait for it.",
            "The instant it turns green, tap as fast as you can.",
            "Tap too early and the trial restarts. Five trials, then your average."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Reaction Time")
    }
}
