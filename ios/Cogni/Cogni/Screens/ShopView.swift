import FamilyControls
import SwiftUI

// The Shop, the first tab (owner, 2026-12-28: "home could be renamed to shop
// and its full purpose is now the shop to buy screen time and stuff"). One
// number, the screen time you have to spend, inside the daily training
// meter (owner, same day: "the daily training meter should exist in the shop
// in some form"); the three unlocks; the apps that are locked. Training pays
// in minutes of screen time, three for each minute trained. There are no
// points (owner, same day), so a price is simply the minutes it unlocks. The
// brain age and the streak are on My brain.
struct ShopView: View {
    @Environment(AppModel.self) private var model
    @State private var picking = false
    @State private var draft = FamilyActivitySelection()
    @State private var confirm: Int?
    @State private var pendingBuy: Int?
    /// The scroll view's visible height, between the bars.
    @State private var visibleHeight: CGFloat = 600

    private static let topPadding: CGFloat = 4
    private static let bottomPadding: CGFloat = 14

    private var st: ScreenTimeModel { model.screenTime }
    private var balance: Int { model.minutesBalance }

    var body: some View {
        NavigationStack {
            ScrollView {
                // The page is as tall as the screen: the meter sits in the
                // middle of the room above, the unlocks rest at the bottom
                // by the thumb (owner, 2026-12-28, of everything stacked
                // under the status bar: "the whole thing is too high"). On a
                // small phone or at large text it grows and scrolls.
                MinHeightLayout(minHeight: max(0, visibleHeight - Self.topPadding - Self.bottomPadding)) {
                    VStack(spacing: 0) {
                        Spacer(minLength: 8)
                        balanceHero
                        Spacer(minLength: 28)
                        VStack(alignment: .leading, spacing: 10) {
                            Text("Unlock your apps for")
                                .font(.subheadline)
                                .foregroundStyle(.muted)
                                .padding(.leading, 4)
                            HStack(spacing: 8) {
                                ForEach(ScreenTimeModel.unlockOptions, id: \.self) { m in buyTile(m) }
                            }
                            statusRow.cogniCard(padding: 14)
                            if let problem = st.problem {
                                Text(problem)
                                    .font(.caption)
                                    .foregroundStyle(.muted)
                                    .fixedSize(horizontal: false, vertical: true)
                                    .padding(.horizontal, 4)
                            }
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, Self.topPadding)
                .padding(.bottom, Self.bottomPadding)
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { visibleHeight = $0 }
            .scrollBounceBehavior(.basedOnSize)
            .background(Color.screen.ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
        }
        .sheet(isPresented: $picking, onDismiss: {
            // A buy that started the setup goes on once apps are chosen.
            if let m = pendingBuy, st.isSetUp { confirm = m }
            pendingBuy = nil
        }) { pickerSheet }
        .confirmationDialog(confirm.map { "Unlock \($0) minutes?" } ?? "",
                            isPresented: Binding(get: { confirm != nil }, set: { if !$0 { confirm = nil } }),
                            titleVisibility: .visible) {
            if let m = confirm {
                Button("Unlock") {
                    if st.unlock(minutes: m, earned: model.minutesEarned) {
                        UINotificationFeedbackGenerator().notificationOccurred(.success)
                    }
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Your locked apps open for that long, then lock again by themselves.")
        }
    }

    // What you have, inside today's training meter, and how to get more.
    private var balanceHero: some View {
        VStack(spacing: 16) {
            TrainingArc(minutes: model.trainedMinutesToday, goal: AppModel.dailyGoalMinutes) {
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text(verbatim: "\(balance)")
                        .font(.system(size: 64, weight: .light).monospacedDigit())
                        .foregroundStyle(.ink)
                    Text("min").font(.system(size: 19)).foregroundStyle(.muted)
                }
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .frame(height: 76)
                .padding(.horizontal, 30)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(balance) minutes of screen time to spend")
                Text("Screen time")
                    .font(.system(size: 19, weight: .medium))
                    .foregroundStyle(.ink)
                    .padding(.top, 4)
            }
            Text("Each minute you train earns \(ScreenTimeModel.earnedPerTrainedMinute).")
                .font(.subheadline)
                .foregroundStyle(.muted)
            Button("Train") { model.openExercises = true }
                .buttonStyle(.cogniPill)
        }
        .frame(maxWidth: .infinity)
    }

    // An unlock: lit once the balance covers it, with a bar that fills as you
    // earn toward it until then. Before any apps are chosen a tap starts the
    // setup and then asks.
    private func buyTile(_ m: Int) -> some View {
        let progress = min(1, Double(balance) / Double(m))
        let ok = balance >= m && m <= st.remainingMinutesToday
        return Button { buy(m) } label: {
            VStack(spacing: 9) {
                Text(st.isUnlocked ? "+\(m) min" : "\(m) min")
                    .font(.system(size: 17, weight: .medium))
                    .foregroundStyle(ok ? Color.cogniInk : Color.cogniFaint)
                Capsule()
                    .fill(Color.cogniLine)
                    .frame(height: 3)
                    .overlay(alignment: .leading) {
                        GeometryReader { g in
                            Capsule()
                                .fill(Color.cogniMuted)
                                .frame(width: g.size.width * progress)
                        }
                    }
                    .padding(.horizontal, 18)
                    // Only while still earning toward it; space kept so the
                    // three tiles stay one height.
                    .opacity(progress >= 1 ? 0 : 1)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 18)
            .padding(.bottom, 12)
            .background(Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(!ok)
        .animation(.smooth, value: progress)
        .accessibilityLabel(ok ? "Unlock your apps for \(m) minutes"
                               : "\(m) minutes. You have \(balance).")
    }

    private func buy(_ m: Int) {
        if st.isSetUp { confirm = m; return }
        pendingBuy = m
        startSetup()
    }

    private func startSetup() {
        Task {
            let ok = st.authorized ? true : await st.requestAuthorization()
            if ok { openPicker() } else { pendingBuy = nil }
        }
    }

    // What is locked, or the unlock running, or the setup.
    @ViewBuilder private var statusRow: some View {
        HStack(spacing: 10) {
            Image(systemName: st.isUnlocked ? "lock.open.fill" : "lock.fill")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(.ink)
                .frame(width: 30, height: 30)
                .background(Color.cogniRaised, in: .circle)
            if let until = st.unlockUntil, st.isUnlocked {
                VStack(alignment: .leading, spacing: 1) {
                    Text("Unlocked").font(.subheadline.weight(.medium)).foregroundStyle(.ink)
                    Text(timerInterval: Date.now...until, countsDown: true)
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.muted)
                }
                Spacer()
                Button("Lock now") { st.lockNow() }
                    .buttonStyle(.cogniQuiet(.compact))
            } else if st.isSetUp {
                VStack(alignment: .leading, spacing: 1) {
                    Text("\(st.selectionCount) app\(st.selectionCount == 1 ? "" : "s") locked")
                        .font(.subheadline.weight(.medium)).foregroundStyle(.ink)
                    Text("\(st.remainingMinutesToday) of \(ScreenTimeModel.dailyCapMinutes) min left to unlock today")
                        .font(.caption)
                        .foregroundStyle(.muted)
                }
                Spacer()
                Button("Edit") { openPicker() }
                    .buttonStyle(.cogniQuiet(.compact))
            } else {
                VStack(alignment: .leading, spacing: 1) {
                    Text("No apps locked yet").font(.subheadline.weight(.medium)).foregroundStyle(.ink)
                    Text("Pick your distractions")
                        .font(.caption)
                        .foregroundStyle(.muted)
                }
                Spacer()
                Button("Choose apps") { startSetup() }
                    .buttonStyle(.cogniQuiet(.compact))
            }
        }
    }

    private func openPicker() {
        draft = st.selection
        picking = true
    }

    private var pickerSheet: some View {
        NavigationStack {
            FamilyActivityPicker(selection: $draft)
                .navigationTitle("Apps to lock")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel", role: .cancel) { pendingBuy = nil; picking = false }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done") {
                            st.save(draft)
                            picking = false
                        }
                    }
                }
        }
    }
}

#Preview {
    ShopView()
        .environment(AppModel())
}
