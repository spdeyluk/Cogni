import SwiftUI

// 1v1 ranked: rating card, the match button, the ladder.
struct BattleView: View {
    @Environment(AppModel.self) private var model

    private let ladder: [(handle: String, rating: Int)] = [
        ("nora.k", 1488), ("tomasz", 1431), ("mina", 1402), ("jdx", 1377), ("elliot", 1350)
    ]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Eyebrow("Your rating")
                            Spacer()
                            Pill(model.battleRecord.wins + model.battleRecord.losses == 0 ? "Unranked" : "Ranked")
                        }
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(verbatim: "\(model.battleRating)")
                                .font(.system(size: 56, weight: .bold, design: .rounded))
                                .monospacedDigit()
                            Text("\(model.battleRecord.wins)W · \(model.battleRecord.losses)L")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        Text("Five quick items, same seed for both players. Rating moves after every duel.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                        HStack(spacing: 10) {
                            Button {
                            } label: {
                                Label("Find a match", systemImage: "bolt.fill")
                                    .font(.subheadline.weight(.semibold))
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 4)
                            }
                            .buttonStyle(.glassProminent)
                            Button("Practice") {}
                                .buttonStyle(.glass)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cogniCard()

                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("Leaderboard").font(.headline)
                            Spacer()
                            Text("This week").font(.caption).foregroundStyle(.secondary)
                        }
                        ForEach(Array(ladder.enumerated()), id: \.offset) { i, row in
                            HStack(spacing: 12) {
                                Text("\(i + 1)")
                                    .font(.caption.weight(.bold))
                                    .monospacedDigit()
                                    .foregroundStyle(i == 0 ? Color.cogniTeal : .secondary)
                                    .frame(width: 18)
                                Circle()
                                    .fill(.primary.opacity(0.08))
                                    .frame(width: 30, height: 30)
                                    .overlay(Text(String(row.handle.prefix(1)).uppercased()).font(.caption.weight(.bold)))
                                Text(row.handle).font(.subheadline.weight(.medium))
                                Spacer()
                                Text(verbatim: "\(row.rating)").font(.subheadline.weight(.semibold)).monospacedDigit()
                            }
                            .padding(.vertical, 4)
                        }
                    }
                    .cogniCard()

                    VStack(alignment: .leading, spacing: 8) {
                        Text("Recent duels").font(.headline)
                        Text("No duels yet. Your first match sets your rating.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cogniCard()
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            .background(.screen)
            .navigationTitle("Battle")
        }
    }
}

#Preview {
    BattleView()
        .environment(AppModel())
        .tint(.cogniTeal)
}
