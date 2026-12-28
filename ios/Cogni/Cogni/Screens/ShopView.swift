import FamilyControls
import SwiftUI

// The Shop, the first tab (owner, 2026-12-28: "home could be renamed to shop
// and its full purpose is now the shop to buy screen time and stuff"). Top to
// bottom: the token balance inside the daily training meter ("the daily
// training meter should exist in the shop in some form"), the earning rule
// and Train, then the price list ("have the prices listed so you can buy 5
// minutes, 15 minutes and 60 minutes") and the apps that are locked. Every
// amount is in tokens and wears the token: the owner asked what a bare "1 min /
// Screen time" and "earns 3" meant. The brain age and the streak are on My
// brain.
struct ShopView: View {
    @Environment(AppModel.self) private var model
    @State private var picking = false
    @State private var draft = FamilyActivitySelection()
    @State private var confirm: Int?
    @State private var pendingBuy: Int?
    /// The scroll view's visible height, between the bars.
    @State private var visibleHeight: CGFloat = 600

    private static let topPadding: CGFloat = 8
    private static let bottomPadding: CGFloat = 20

    private var st: ScreenTimeModel { model.screenTime }
    private var balance: Int { model.tokensBalance }

    var body: some View {
        NavigationStack {
            ScrollView {
                // One block in the middle of the screen (owner, 2026-12-28:
                // stacked under the status bar it was "too high", with the
                // unlocks resting on the tab bar "too low"). On a small phone
                // or at large text it grows and scrolls.
                MinHeightLayout(minHeight: max(0, visibleHeight - Self.topPadding - Self.bottomPadding)) {
                    VStack(spacing: 0) {
                        Spacer(minLength: 0)
                        balanceHero
                        priceList.padding(.top, 30)
                        Spacer(minLength: 0)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, Self.topPadding)
                .padding(.bottom, Self.bottomPadding)
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { visibleHeight = $0 }
            .scrollBounceBehavior(.basedOnSize)
            .background(Color.screen.ignoresSafeArea())
            // Nothing to show in a bar here; the room goes to the page.
            .toolbar(.hidden, for: .navigationBar)
        }
        .sheet(isPresented: $picking, onDismiss: {
            // A buy that started the setup goes on once apps are chosen.
            if let m = pendingBuy, st.isSetUp { confirm = m }
            pendingBuy = nil
        }) { pickerSheet }
        .confirmationDialog(confirm.map { "Unlock your apps for \($0) minutes?" } ?? "",
                            isPresented: Binding(get: { confirm != nil }, set: { if !$0 { confirm = nil } }),
                            titleVisibility: .visible) {
            if let m = confirm {
                Button("Unlock") {
                    if st.unlock(minutes: m, earned: model.tokensEarned) {
                        UINotificationFeedbackGenerator().notificationOccurred(.success)
                    }
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Costs \(ScreenTimeModel.cost(confirm ?? 0)) tokens. They lock again by themselves.")
        }
    }

    // The tokens you have, inside today's training meter, and how to get more.
    private var balanceHero: some View {
        VStack(spacing: 16) {
            TrainingArc(minutes: model.trainedMinutesToday, goal: AppModel.dailyGoalMinutes) {
                HStack(alignment: .center, spacing: 10) {
                    Token(size: 36)
                    Text(verbatim: "\(balance)")
                        .font(.system(size: 64, weight: .light).monospacedDigit())
                        .foregroundStyle(.ink)
                }
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .frame(height: 76)
                .padding(.horizontal, 30)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(balance) tokens")
                Text(balance == 1 ? "token" : "tokens")
                    .font(.system(size: 19, weight: .medium))
                    .foregroundStyle(.ink)
                    .padding(.top, 4)
            }
            HStack(spacing: 6) {
                Text("1 minute of training =")
                TokenAmount(amount: ScreenTimeModel.tokensPerTrainedMinute, size: 15)
            }
            .font(.subheadline)
            .foregroundStyle(.muted)
            .accessibilityElement(children: .combine)
            Button("Train") { model.openExercises = true }
                .buttonStyle(.cogniPill)
        }
        .frame(maxWidth: .infinity)
    }

    // The price list, then what is locked.
    private var priceList: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Unlock your apps")
                .font(.subheadline)
                .foregroundStyle(.muted)
                .padding(.leading, 4)
            VStack(spacing: 0) {
                ForEach(ScreenTimeModel.unlockOptions, id: \.self) { m in
                    priceRow(m)
                    if m != ScreenTimeModel.unlockOptions.last {
                        Rectangle().fill(Color.cogniLine).frame(height: 1).padding(.leading, 16)
                    }
                }
            }
            .background(Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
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

    // One unlock and its price: lit once the balance covers it. Before any
    // apps are chosen a tap starts the setup and then asks.
    private func priceRow(_ m: Int) -> some View {
        let cost = ScreenTimeModel.cost(m)
        let ok = balance >= cost && m <= st.remainingMinutesToday
        return Button { buy(m) } label: {
            HStack {
                Text(st.isUnlocked ? "\(m) more minutes" : "\(m) minutes")
                    .font(.system(size: 17, weight: .medium))
                    .foregroundStyle(ok ? Color.cogniInk : Color.cogniFaint)
                Spacer()
                TokenAmount(amount: cost, size: 15)
                    .foregroundStyle(ok ? Color.cogniInk : Color.cogniFaint)
                    .padding(.horizontal, 12)
                    .frame(height: 32)
                    .background(Color.cogniRaised, in: .capsule)
                    .opacity(ok ? 1 : 0.55)
            }
            .padding(.horizontal, 16)
            .frame(height: 54)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(!ok)
        .accessibilityLabel(ok ? "Unlock your apps for \(m) minutes, \(cost) tokens"
                               : "\(m) minutes, \(cost) tokens. You have \(balance).")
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
