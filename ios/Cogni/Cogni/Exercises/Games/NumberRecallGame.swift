import SwiftUI

// Number Recall: port of the site's "numrecall" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct NumberRecallGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Working memory",
        title: "Number Recall",
        steps: [
            "A number flashes on the screen, then disappears.",
            "Type it back on the keypad and press ✓.",
            "Every correct answer adds one more digit."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Number Recall")
    }
}
