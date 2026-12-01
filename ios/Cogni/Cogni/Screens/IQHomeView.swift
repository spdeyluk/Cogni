import SwiftUI

// The IQ tab: the test card (due nudge + Full / Mini choice), the latest
// score, the six abilities, history.
struct IQHomeView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("iqBattery") private var batteryRaw = Battery.full.rawValue
    @State private var showBrief = false
    @State private var dueDismissed = false

    private var battery: Battery { Battery(rawValue: batteryRaw) ?? .full }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    TestCard(batteryRaw: $batteryRaw,
                             due: model.testDueThisMonth && !dueDismissed,
                             onTake: { showBrief = true },
                             onLater: { withAnimation(.snappy) { dueDismissed = true } })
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
                TestBriefSheet(battery: battery)
                    .presentationDetents([.medium])
                    .presentationDragIndicator(.visible)
            }
        }
    }
}

// The site's measure hub on one card: the monthly nudge when a sitting is due,
// the Full / Mini choice always, one teal action.
private struct TestCard: View {
    @Environment(AppModel.self) private var model
    @Binding var batteryRaw: String
    var due: Bool
    var onTake: () -> Void
    var onLater: () -> Void

    private var battery: Battery { Battery(rawValue: batteryRaw) ?? .full }

    var body: some View {
        let first = model.sittings.isEmpty
        VStack(spacing: 10) {
            if due {
                TealOrb(symbol: "brain.head.profile")
                    .padding(.bottom, 2)
                Eyebrow(first ? "Your first sitting" : "\(Date.now.monthName) sitting", tint: .cogniTeal)
                Text(first ? "You haven't taken your IQ test yet" : "Your \(Date.now.monthName) IQ test is due")
                    .font(.title3.weight(.semibold))
                    .multilineTextAlignment(.center)
                Text(first
                     ? "Six abilities, one score, and the plan tunes itself to the result."
                     : "One sitting a month keeps your score and your plan honest.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: 300)
            } else {
                Eyebrow("Next sitting")
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text("Six abilities, one score. The Full test, or the Mini in about \(Battery.mini.minutes) minutes.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            BatteryPicker(selection: $batteryRaw)
                .padding(.top, due ? 8 : 4)
            Text(battery.blurb)
                .font(.caption)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .contentTransition(.opacity)
                .animation(.easeInOut(duration: 0.2), value: batteryRaw)
            Button(action: onTake) {
                Label("Take the \(battery.name)", systemImage: "arrow.right")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.cogniPill)
            .padding(.top, 4)
            if due {
                Button("Not now", action: onLater)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .padding(.top, 2)
            }
        }
        .frame(maxWidth: .infinity)
        .cogniCard(padding: 20)
    }
}

// The site's sliding segmented control: two options, the white thumb slides.
private struct BatteryPicker: View {
    @Binding var selection: String
    @Namespace private var thumb
    @Environment(\.colorScheme) private var scheme

    // White on the light card; one step lighter than the card in the dark.
    private var thumbFill: Color {
        scheme == .dark ? Color(.tertiarySystemGroupedBackground) : Color(.secondarySystemGroupedBackground)
    }

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Battery.allCases) { b in
                let active = selection == b.rawValue
                Button {
                    withAnimation(.snappy(duration: 0.28)) { selection = b.rawValue }
                } label: {
                    VStack(spacing: 2) {
                        Text(b.name)
                            .font(.subheadline.weight(.semibold))
                        Text("\(b.subtests) subtests · ~\(b.minutes) min")
                            .font(.caption2)
                            .foregroundStyle(active ? .secondary : .tertiary)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 9)
                    .background {
                        if active {
                            Capsule()
                                .fill(thumbFill)
                                .shadow(color: .black.opacity(scheme == .dark ? 0.3 : 0.08), radius: 6, y: 2)
                                .matchedGeometryEffect(id: "thumb", in: thumb)
                        }
                    }
                    .foregroundStyle(active ? .primary : .secondary)
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(active ? .isSelected : [])
            }
        }
        .padding(4)
        .background(.primary.opacity(0.06), in: Capsule())
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Which test")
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
                HStack(alignment: .center, spacing: 14) {
                    if model.hasPass {
                        Text(verbatim: "\(latest.score)")
                            .font(.system(size: 64, weight: .bold, design: .rounded))
                            .monospacedDigit()
                            .accessibilityLabel("IQ \(latest.score)")
                    } else {
                        DecoyScore(fontSize: 64, blur: 9)
                            .accessibilityElement()
                            .accessibilityLabel("IQ score hidden until Cogni Pass")
                    }
                    VStack(alignment: .leading, spacing: 3) {
                        Text(model.hasPass ? latest.descriptor : "Score with Cogni Pass")
                            .font(.headline)
                        Text(model.hasPass ? "\(latest.percentile)th percentile" : "Taken · six abilities measured")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                }
                HStack(spacing: 10) {
                    Button {
                    } label: {
                        Label("View breakdown", systemImage: "arrow.right")
                    }
                    .buttonStyle(.cogniPill(.compact))
                    Button("Retake", action: onTake)
                        .buttonStyle(.cogniQuiet(.compact))
                    Spacer(minLength: 0)
                }
                .padding(.top, 2)
            } else {
                Eyebrow("No sitting yet")
                Text("Your score lands here")
                    .font(.title3.weight(.semibold))
                Text("One number, six ability indices and a percentile, after your first test.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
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
                        if model.hasPass || model.latest == nil {
                            Text(model.latest == nil ? "—" : "\(value)")
                                .monospacedDigit()
                        } else {
                            DecoyScore(fontSize: 13, blur: 3, weight: .semibold)
                        }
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
                    if model.hasPass {
                        Text(verbatim: "\(sitting.score)")
                            .font(.subheadline.weight(.semibold))
                            .monospacedDigit()
                    } else {
                        DecoyScore(fontSize: 15, blur: 3.5, weight: .semibold)
                    }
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

// The test brief, as a native half sheet instead of a centred dialog.
struct TestBriefSheet: View {
    @Environment(\.dismiss) private var dismiss
    var battery: Battery = .full

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    TealOrb(symbol: "brain.head.profile", size: 52)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Cogni \(battery.name)").font(.title3.weight(.semibold))
                        Text("\(battery.subtests) subtests · about \(battery.minutes) minutes · six abilities")
                            .foregroundStyle(.secondary)
                            .font(.subheadline)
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
                    Label("Start the \(battery.name)", systemImage: "arrow.right")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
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
