import SwiftUI

// Exercise id (the site's trainingCatalog ids) → its game view. One file per
// game in Exercises/Games/. A missing id means the exercise can't be played.
enum ExerciseRegistry {
    static func game(_ id: String) -> (any ExerciseGame.Type)? {
        switch id {
        case "nback": NBackGame.self
        case "rrt": RelationalReasoningGame.self
        case "cct": CognitiveControlGame.self
        case "ict": InhibitoryControlGame.self
        case "gridmemory": GridMemoryGame.self
        case "seqrecall": SequenceMemoryGame.self
        case "numrecall": NumberRecallGame.self
        case "verbal": WordMemoryGame.self
        case "reaction": ReactionTimeGame.self
        case "mentalmath": MentalMathGame.self
        case "fallacy": FallacyGame.self
        case "patience": PatienceGame.self
        default: nil
        }
    }
}

/// Stand-in body for a game whose port hasn't landed yet.
struct ExercisePlaceholder: View {
    let name: String

    var body: some View {
        ContentUnavailableView(name, systemImage: "hammer", description: Text("This exercise is being built."))
    }
}
