import SwiftUI

// The IQ tab: the due nudge, the latest score, the six abilities, history.
struct IQHomeView: View {
    @Environment(AppModel.self) private var model
    @State private var showBrief = false
    @State private var dueDismissed = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    if model.testDueThisMonth && !dueDismissed {
                        DueCard(onTake: { showBrief = true }, onLater: { dueDismissed = true })
                    }
                    ScoreCard(onTake: { showBrief = true })
                    AbilitiesCard()
                    HistoryCard()
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            .background(.screen)
            .navigationTitle("IQ Test")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("About the test", systemImage: "info.circle") {}
                }
            }
            .sheet(isPresented: $showBrief) {
                TestBriefSheet()
                    .presentationDetents([.medium])
                    .presentationDragIndicator(.visible)
            }
        }
    }
}

// Mirrors the web's due-test card: compact, centred, one teal action.
private struct DueCard: View {
    @Environment(AppModel.self) private var model
    var onTake: () -> Void
    var onLater: () -> Void

    var body: some View {
        let first = model.sittings.isEmpty
        VStack(spacing: 8) {
            TealOrb(symbol: "brain.head.profile")
                .padding(.bottom, 4)
            Eyebrow(first ? "Your first sitting" : "\(Date.now.monthName) sitting", tint: .cogniTeal)
            Text(first ? "You haven't taken your IQ test yet" : "Your \(Date.now.monthName) IQ test is due")
                .font(.title3.weight(.semibold))
                .multilineTextAlignment(.center)
            Text(first
                 ? "Six abilities, one score, and the plan tunes itself to the result."
                 : "One sitting a month keeps your score and your plan honest. The Mini takes about 15 minutes.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 300)
            Button(action: onTake) {
                Text("Take the test")
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 4)
            }
            .buttonStyle(.glassProminent)
            .padding(.top, 8)
            Button("Not now", action: onLater)
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .cogniCard(padding: 22)
    }
}

private struct ScoreCard: View {
    @Environment(AppModel.self) private var model
    var onTake: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let latest = model.latest {
                HStack {
                    Eyebrow("Latest · \(latest.battery) · \(latest.date.shortDay)")
                    Spacer()
                    Pill(model.hasPass ? "Cogni Pass" : "Free", tint: model.hasPass ? .cogniTeal : .primary)
                }
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(model.hasPass ? "\(latest.score)" : "108")
                        .font(.system(size: 68, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .blur(radius: model.hasPass ? 0 : 8)
                        .accessibilityLabel(model.hasPass ? "IQ \(latest.score)" : "IQ score hidden until Cogni Pass")
                    VStack(alignment: .leading, spacing: 2) {
                        Text(model.hasPass ? latest.descriptor : "Score with Cogni Pass")
                            .font(.headline)
                        Text(model.hasPass ? "\(latest.percentile)th percentile" : "Taken · six abilities measured")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                HStack(spacing: 10) {
                    Button {
                    } label: {
                        Label("View breakdown", systemImage: "chart.bar.fill")
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 4)
                            .padding(.vertical, 3)
                    }
                    .buttonStyle(.glassProminent)
                    Button("Retake", action: onTake)
                        .buttonStyle(.glass)
                }
            } else {
                Eyebrow("No sitting yet")
                Text("Take your baseline")
                    .font(.title2.weight(.semibold))
                Text("About 15 minutes. The plan is built from the result.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Button("Take the Mini test", action: onTake)
                    .buttonStyle(.glassProminent)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard()
    }
}

private struct AbilitiesCard: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Six abilities").font(.headline)
                Spacer()
                Text("Index scores").font(.caption).foregroundStyle(.secondary)
            }
            ForEach(Ability.allCases) { ability in
                let value = model.latest?.indices[ability] ?? 100
                HStack(spacing: 12) {
                    Image(systemName: ability.symbol)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(Color.cogniTeal)
                        .frame(width: 26)
                    Gauge(value: Double(value), in: 55...145) {
                        Text(ability.title)
                    } currentValueLabel: {
                        Text(model.hasPass ? "\(value)" : "···")
                            .monospacedDigit()
                    }
                    .gaugeStyle(.accessoryLinearCapacity)
                    .tint(Color.cogniTeal)
                }
            }
        }
        .cogniCard()
    }
}

private struct HistoryCard: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("History").font(.headline)
            if model.sittings.isEmpty {
                Text("Your sittings will show up here, one a month.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            ForEach(model.sittings.sorted { $0.date > $1.date }) { sitting in
                HStack {
                    Image(systemName: "checkmark.seal.fill")
                        .foregroundStyle(Color.cogniTeal)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("IQ \(sitting.battery)").font(.subheadline.weight(.semibold))
                        Text("6 of 6 abilities · \(sitting.date.shortDay)")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                    Text(model.hasPass ? "\(sitting.score)" : "···")
                        .font(.subheadline.weight(.semibold))
                        .monospacedDigit()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.tertiary)
                }
                .padding(.vertical, 4)
            }
        }
        .cogniCard()
    }
}

// The subtest brief, as a native half sheet instead of a centred dialog.
struct TestBriefSheet: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    TealOrb(symbol: "brain.head.profile", size: 52)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Cogni Mini").font(.title3.weight(.semibold))
                        Text("About 15 minutes · six abilities").foregroundStyle(.secondary).font(.subheadline)
                    }
                }
                VStack(alignment: .leading, spacing: 10) {
                    briefRow("timer", "Adaptive. Items get harder as you get them right.")
                    briefRow("iphone.slash", "Quiet room, phone on Do Not Disturb, no breaks.")
                    briefRow("lock.fill", "Your score and breakdown are part of Cogni Pass.")
                }
                Spacer()
                Button {
                    dismiss()
                } label: {
                    Text("Start")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                }
                .buttonStyle(.glassProminent)
            }
            .padding(20)
            .navigationTitle("Before you start")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
        }
    }

    private func briefRow(_ symbol: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol)
                .foregroundStyle(Color.cogniTeal)
                .frame(width: 22)
            Text(text).font(.subheadline)
        }
    }
}

#Preview {
    IQHomeView()
        .environment(AppModel())
        .tint(.cogniTeal)
}
