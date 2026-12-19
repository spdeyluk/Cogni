import SwiftUI

// Relational Reasoning (RRT): port of the site's "rrt" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct RelationalReasoningGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Fluid reasoning",
        title: "Relational Reasoning (RRT)",
        steps: [
            "You get a few premises about how items relate — bigger, smaller, left of, and so on.",
            "Hold them in your head and build the relationship in your mind.",
            "Then answer whether a new statement follows from them.",
            "The words are often nonsense on purpose, so you reason from logic, not memory."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Relational Reasoning (RRT)")
    }
}
