import SwiftUI

// N-Back: port of the site's "nback" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct NBackGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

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

    var body: some View {
        ExercisePlaceholder(name: "N-Back")
    }
}
