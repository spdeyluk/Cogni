import SwiftUI

// Word Memory: port of the site's "verbal" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct WordMemoryGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Verbal memory",
        title: "Word Memory",
        steps: [
            "A word appears — decide whether you've already seen it this session.",
            "Tap SEEN if it's a repeat, NEW if it's the first time.",
            "The word list keeps growing. Three mistakes ends the run."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Word Memory")
    }
}
