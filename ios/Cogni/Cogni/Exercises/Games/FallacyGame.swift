import SwiftUI

// Spot the Fallacy: port of the site's "fallacy" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct FallacyGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Verbal reasoning",
        title: "Spot the Fallacy",
        steps: [
            "Read a short everyday argument, then pick what's wrong with it.",
            "Answer fast — the score bonus fades over ~15 seconds, but it never runs out.",
            "Some arguments are actually fine: pick \"Nothing — the argument is valid\" when nothing's wrong.",
            "Keep it up and harder arguments unlock; slip and it eases off."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Spot the Fallacy")
    }
}
