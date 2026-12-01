import SwiftUI

// After every session: the score, how it compares to your own history, and
// where it lands among your friends on the same exercise this week.
struct SessionResultView: View {
    @Environment(AppModel.self) private var model
    let exercise: Exercise
    let result: SessionResult
    var onDone: () -> Void

    private struct LadderRow: Identifiable {
        let id: String
        let name: String
        let handle: String
        let score: Int
        let isYou: Bool
    }

    private var ladder: [LadderRow] {
        var rows = result.friends.map { LadderRow(id: $0.id, name: $0.friend.name, handle: $0.friend.handle, score: $0.score, isYou: false) }
        rows.append(LadderRow(id: "you", name: model.displayName, handle: model.handle, score: result.score, isYou: true))
        return rows.sorted { $0.score > $1.score }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                VStack(spacing: 10) {
                    TealOrb(symbol: exercise.symbol, size: 52)
                    Eyebrow("Session complete · \(exercise.name)", tint: .cogniTeal)
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(verbatim: "\(result.score)")
                            .font(.system(size: 64, weight: .bold, design: .rounded))
                            .monospacedDigit()
                        Text("/ 100")
                            .font(.title3.weight(.semibold))
                            .foregroundStyle(.secondary)
                    }
                    Pill(result.score >= result.best ? "New personal best" : "Best \(result.best) · \(result.score - result.average >= 0 ? "+" : "")\(result.score - result.average) vs your average",
                         tint: .cogniTeal, filled: result.score >= result.best)
                    HStack(spacing: 0) {
                        stat("Level", result.level)
                        stat("Accuracy", "\(result.accuracy)%")
                        stat("Trials", "\(result.trials)")
                        stat("Time", "\(result.minutes) min")
                    }
                    .padding(.top, 6)
                }
                .frame(maxWidth: .infinity)
                .cogniCard(padding: 20)

                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("Friends on \(exercise.name)").font(.headline)
                        Spacer()
                        Text("This week").font(.caption).foregroundStyle(.secondary)
                    }
                    ForEach(Array(ladder.enumerated()), id: \.element.id) { i, row in
                        HStack(spacing: 12) {
                            Text("\(i + 1)")
                                .font(.caption.weight(.bold))
                                .monospacedDigit()
                                .foregroundStyle(row.isYou ? Color.cogniTeal : .secondary)
                                .frame(width: 18)
                            Circle()
                                .fill(row.isYou ? AnyShapeStyle(LinearGradient.cogniTeal) : AnyShapeStyle(.primary.opacity(0.08)))
                                .frame(width: 30, height: 30)
                                .overlay(Text(String(row.name.prefix(1)).uppercased()).font(.caption.weight(.bold)).foregroundStyle(row.isYou ? .white : .primary))
                            VStack(alignment: .leading, spacing: 0) {
                                Text(row.isYou ? "You" : row.name).font(.subheadline.weight(.semibold))
                                Text("@\(row.handle)").font(.caption).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Text(verbatim: "\(row.score)")
                                .font(.subheadline.weight(.semibold))
                                .monospacedDigit()
                                .foregroundStyle(row.isYou ? Color.cogniTeal : .primary)
                        }
                        .padding(.vertical, 6)
                        .padding(.horizontal, 8)
                        .background(row.isYou ? Color.cogniTeal.opacity(0.10) : .clear, in: .rect(cornerRadius: 12, style: .continuous))
                    }
                    Text("One ladder per exercise. Resets every Monday.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .padding(.top, 2)
                }
                .cogniCard()

                HStack(spacing: 10) {
                    ShareLink(item: "I scored \(result.score) on \(exercise.name) in Cogni.") {
                        Label("Share", systemImage: "square.and.arrow.up")
                    }
                    .buttonStyle(.cogniQuiet)
                    Button(action: onDone) {
                        Label("Done", systemImage: "checkmark")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.cogniPill)
                }
                .padding(.top, 2)
            }
            .padding(16)
        }
        .background(.screen)
    }

    private func stat(_ label: String, _ value: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(.subheadline.weight(.semibold)).monospacedDigit()
            Text(label).font(.caption2).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
    }
}

#Preview {
    let e = AppModel.exercises[0]
    NavigationStack {
        SessionResultView(exercise: e, result: AppModel.sampleResult(for: e)) {}
    }
    .environment(AppModel())
    .tint(.cogniTeal)
}
