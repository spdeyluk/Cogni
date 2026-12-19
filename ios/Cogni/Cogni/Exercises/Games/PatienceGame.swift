import SwiftUI

// Patience: port of the site's "patience" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct PatienceGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Focus & impulse control",
        title: "Patience",
        steps: [
            "You're given one word to hold in mind — memorise it.",
            "Then words drift by slowly, one at a time. Most are not yours.",
            "When your word reappears — and only then — press the button.",
            "A long, calm session. The reward is patience: catch your word, and don't twitch at the rest."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Patience")
    }
}
