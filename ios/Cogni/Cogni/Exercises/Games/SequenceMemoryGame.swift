import SwiftUI

// Sequence Memory: port of the site's "seqrecall" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct SequenceMemoryGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Spatial memory",
        title: "Sequence Memory",
        steps: [
            "Numbers appear in squares across the board.",
            "Tap the squares in order, starting from 1.",
            "After your first tap the numbers vanish — recall their spots from memory. It grows each level."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Sequence Memory")
    }
}
