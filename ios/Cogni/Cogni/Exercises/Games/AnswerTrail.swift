import SwiftUI

/// The latest answers of a run as solid discs, a tick or a cross in each, the
/// one being answered as an open ring. Shared by CCT and RRT. It replaced a
/// strip of 24 thin outlined pills (owner, 2026-12-29: "could be better and
/// more clean and bigger and important").
struct AnswerTrail: View {
    let answers: [Bool]
    /// Whether an answer is awaited right now.
    let waiting: Bool

    private static let slots = 8

    var body: some View {
        let room = Self.slots - 1
        let first = max(0, answers.count - room)
        HStack(spacing: 10) {
            ForEach(first..<(first + Self.slots), id: \.self) { i in
                disc(i)
                    .frame(width: 28, height: 28)
                    .transition(.asymmetric(insertion: .opacity, removal: .scale(scale: 0.5).combined(with: .opacity)))
            }
        }
        .frame(maxWidth: .infinity)
        .animation(.spring(response: 0.32, dampingFraction: 0.75), value: answers.count)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(answers.filter { $0 }.count) right, \(answers.filter { !$0 }.count) wrong")
    }

    @ViewBuilder private func disc(_ i: Int) -> some View {
        if i < answers.count {
            Image(systemName: answers[i] ? "checkmark" : "xmark")
                .font(.system(size: 13, weight: .heavy))
                .foregroundStyle(.black)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(answers[i] ? Color.cogniHigh : .cogniLow, in: .circle)
                .transition(.scale(scale: 0.3).combined(with: .opacity))
        } else if i == answers.count, waiting {
            Circle().strokeBorder(Color.cogniInk, lineWidth: 2.5)
        } else {
            Circle().fill(Color.cogniRaised)
        }
    }
}
