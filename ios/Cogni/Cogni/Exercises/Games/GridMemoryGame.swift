import SwiftUI

// Grid Memory: port of the site's "gridmemory" exercise (src/app/main.js). Placeholder
// body until the port lands.
struct GridMemoryGame: ExerciseGame {
    let context: ExerciseContext

    init(context: ExerciseContext) { self.context = context }

    static let intro = ExerciseIntro(
        tag: "Spatial memory",
        title: "Grid Memory",
        steps: [
            "A pattern of tiles lights up on the grid.",
            "When it fades, tap the tiles that were lit — in any order.",
            "Clear it and the pattern grows by one tile. Three misses ends the run."
        ]
    )

    var body: some View {
        ExercisePlaceholder(name: "Grid Memory")
    }
}
