import SwiftUI

// The IQ tab: the test card (due nudge + Full / Mini choice), the latest
// score, the six abilities, history.
struct IQHomeView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("iqBattery") private var batteryRaw = Battery.full.rawValue
    @State private var showBrief = false
    @State private var dueDismissed = false
    @State private var runningBattery: Battery?
    @State private var shownReport: SittingReport?

    private var battery: Battery { Battery(rawValue: batteryRaw) ?? .full }

    private func start(after ms: Int) {
        let b = battery
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(ms))
            runningBattery = b
        }
    }

    private func consumePendingTest() {
        guard let pending = model.pendingTest else { return }
        model.pendingTest = nil
        batteryRaw = pending.rawValue
        start(after: 350)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    TestCard(batteryRaw: $batteryRaw,
                             due: model.testDueThisMonth && !dueDismissed,
                             onTake: { showBrief = true },
                             onLater: { withAnimation(.snappy) { dueDismissed = true } })
                    ScoreCard(onTake: { showBrief = true }, onBreakdown: { shownReport = model.latest?.report })
                    AbilitiesCard()
                    HistoryCard(onOpen: { shownReport = $0 })
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            .background {
                ZStack(alignment: .top) {
                    Color.screen
                    DotMatrix().frame(height: 340)
                }
                .ignoresSafeArea()
            }
            .navigationTitle("Measure")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("About the test", systemImage: "info.circle") {}
                }
            }
            .sheet(isPresented: $showBrief) {
                TestBriefSheet(battery: battery) { start(after: 450) }
                    .presentationDetents([.medium])
                    .presentationDragIndicator(.visible)
            }
            .fullScreenCover(item: $runningBattery) { b in
                TestRunnerView(battery: b, avoidIds: model.avoidIds) { report in
                    runningBattery = nil
                    guard let report else { return }
                    model.record(report)
                    dueDismissed = false
                    Task { @MainActor in
                        try? await Task.sleep(for: .milliseconds(500))
                        shownReport = report
                    }
                }
            }
            .sheet(item: $shownReport) { report in
                NavigationStack {
                    TestResultView(report: report)
                        .navigationTitle("Your report")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .confirmationAction) { Button("Done") { shownReport = nil } }
                        }
                }
            }
            .onAppear { consumePendingTest() }
            .onChange(of: model.pendingTest) { _, _ in consumePendingTest() }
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
                Orb(symbol: "brain.head.profile")
                    .padding(.bottom, 2)
                Eyebrow(first ? "Your first sitting" : "\(Date.now.monthName) sitting", tint: .cogniAccent)
                Text(first ? "Your baseline isn't measured yet" : "Your \(Date.now.monthName) sitting is due")
                    .font(.labTitle)
                    .multilineTextAlignment(.center)
                Text(first
                     ? "Six abilities, one score, and the plan tunes itself to the result."
                     : "One sitting a month keeps your score and your plan honest.")
                    .font(.subheadline)
                    .foregroundStyle(.muted)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: 300)
            } else {
                Eyebrow("Next sitting")
                    .frame(maxWidth: .infinity, alignment: .leading)
                Text("Six abilities, one score. The Full test, or the Mini in about \(Battery.mini.minutes) minutes.")
                    .font(.subheadline)
                    .foregroundStyle(.muted)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            BatteryPicker(selection: $batteryRaw)
                .padding(.top, due ? 8 : 4)
            Text(battery.blurb)
                .font(.caption)
                .foregroundStyle(.muted)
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
                    .foregroundStyle(.muted)
                    .padding(.top, 2)
            }
        }
        .frame(maxWidth: .infinity)
        .cogniCard(padding: 20)
    }
}

// The site's sliding segmented control: two options, the white thumb slides.
struct BatteryPicker: View {
    @Binding var selection: String
    @Namespace private var thumb
    @Environment(\.colorScheme) private var scheme

    // White on the light card; one step lighter than the card in the dark.
    private var thumbFill: Color { scheme == .dark ? .cogniRaised : .cogniScreen }

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Battery.allCases) { b in
                let active = selection == b.rawValue
                Button {
                    withAnimation(.snappy(duration: 0.28)) { selection = b.rawValue }
                } label: {
                    VStack(spacing: 2) {
                        Text(b.name)
                            .font(.subheadline.weight(.medium))
                        Text("\(b.subtests) subtests · ~\(b.minutes) min")
                            .font(.caption2)
                            .foregroundStyle(active ? .secondary : .tertiary)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 9)
                    .background {
                        if active {
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .fill(thumbFill)
                                .matchedGeometryEffect(id: "thumb", in: thumb)
                        }
                    }
                    .foregroundStyle(active ? .primary : .secondary)
                    .contentShape(.rect(cornerRadius: 8, style: .continuous))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(active ? .isSelected : [])
            }
        }
        .padding(4)
        .background(.raised, in: .rect(cornerRadius: 10, style: .continuous))
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Which test")
    }
}

private struct ScoreCard: View {
    @Environment(AppModel.self) private var model
    var onTake: () -> Void
    var onBreakdown: () -> Void = {}

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let latest = model.latest {
                Eyebrow("Latest · \(latest.battery) · \(latest.date.shortDay)")
                HStack(alignment: .center, spacing: 14) {
                    Text(verbatim: "\(latest.score)")
                        .font(.labNumber)
                        .monospacedDigit()
                        .accessibilityLabel("IQ \(latest.score)")
                    VStack(alignment: .leading, spacing: 3) {
                        Text(latest.descriptor)
                            .font(.labHeading)
                        Text("\(latest.percentile)th percentile")
                            .font(.subheadline)
                            .foregroundStyle(.muted)
                    }
                    Spacer(minLength: 0)
                }
                HStack(spacing: 10) {
                    if latest.report != nil {
                        Button(action: onBreakdown) {
                            Label("View breakdown", systemImage: "arrow.right")
                        }
                        .buttonStyle(.cogniPill(.compact))
                    }
                    Button("Retake", action: onTake)
                        .buttonStyle(.cogniQuiet(.compact))
                    Spacer(minLength: 0)
                }
                .padding(.top, 2)
            } else {
                Eyebrow("No sitting yet")
                Text("Your score lands here")
                    .font(.labTitle)
                Text("One number, six ability indices and a percentile, after your first test.")
                    .font(.subheadline)
                    .foregroundStyle(.muted)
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
                Text("Six abilities").font(.labHeading)
                Spacer()
                Text("Index scores").font(.caption).foregroundStyle(.muted)
            }
            ForEach(Ability.allCases) { ability in
                let value = model.latest?.indices[ability] ?? 100
                HStack(spacing: 12) {
                    Image(systemName: ability.symbol)
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.cogniAccent)
                        .frame(width: 26)
                    Gauge(value: Double(value), in: 55...145) {
                        Text(ability.title)
                    } currentValueLabel: {
                        Text(model.latest == nil ? "—" : "\(value)")
                            .monospacedDigit()
                    }
                    .gaugeStyle(.accessoryLinearCapacity)
                    .tint(Color.cogniAccent)
                }
            }
        }
        .cogniCard()
    }
}

private struct HistoryCard: View {
    @Environment(AppModel.self) private var model
    var onOpen: (SittingReport) -> Void = { _ in }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("History").font(.labHeading)
            if model.sittings.isEmpty {
                Text("Your sittings will show up here, one a month.")
                    .font(.subheadline)
                    .foregroundStyle(.muted)
            }
            ForEach(model.sittings.sorted { $0.date > $1.date }) { sitting in
                Button { if let r = sitting.report { onOpen(r) } } label: {
                HStack {
                    Image(systemName: "checkmark.seal.fill")
                        .foregroundStyle(Color.cogniAccent)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("IQ \(sitting.battery)").font(.subheadline.weight(.medium))
                        Text("6 of 6 abilities · \(sitting.date.shortDay)")
                            .font(.caption).foregroundStyle(.muted)
                    }
                    Spacer()
                    Text(verbatim: "\(sitting.score)")
                        .font(.subheadline.weight(.medium))
                        .monospacedDigit()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(.faint)
                        .opacity(sitting.report == nil ? 0 : 1)
                }
                .padding(.vertical, 4)
                .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .cogniCard()
    }
}

// The test brief, as a native half sheet instead of a centred dialog.
struct TestBriefSheet: View {
    @Environment(\.dismiss) private var dismiss
    var battery: Battery = .full
    var onStart: () -> Void = {}

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    Orb(symbol: "brain.head.profile", size: 52)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Cogni \(battery.name)").font(.labTitle)
                        Text("\(battery.subtests) subtests · about \(battery.minutes) minutes · six abilities")
                            .foregroundStyle(.muted)
                            .font(.subheadline)
                    }
                }
                VStack(alignment: .leading, spacing: 10) {
                    briefRow("timer", "Adaptive. Items get harder as you get them right.")
                    briefRow("iphone.slash", "Quiet room, phone on Do Not Disturb, no breaks.")
                    briefRow("chart.bar.xaxis", "Your score, six indices and the breakdown, right after.")
                }
                Spacer()
                Button {
                    dismiss()
                    onStart()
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
                .foregroundStyle(Color.cogniAccent)
                .frame(width: 22)
            Text(text).font(.subheadline)
        }
    }
}

#Preview {
    IQHomeView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
