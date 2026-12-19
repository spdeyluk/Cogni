import SwiftUI

// Cognitive Control Training (CCT): port of the site's "cct" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct CognitiveControlGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Cognitive control",
        title: "Cognitive Control Training (CCT)",
        steps: [
            "Numbers appear one after another with a short gap.",
            "Add each new number to the one just before it and give that sum.",
            "As you keep up, the pace speeds up — stay focused and don't lose the last number.",
            "It trains sustained attention and mental stamina under pressure."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Cognitive Control Training (CCT)")
    }
}
