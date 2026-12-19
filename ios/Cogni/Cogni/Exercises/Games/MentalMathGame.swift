import SwiftUI

// Mental Math: port of the site's "mentalmath" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct MentalMathGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Numerical reasoning",
        title: "Mental Math",
        steps: [
            "Ten quick questions: arithmetic, estimation, and odd-one-out.",
            "Type your answer or tap a choice — no calculator.",
            "It gets harder as you go. You're scored on how many you get right and how fast."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Mental Math")
    }
}
