import FamilyControls
import SwiftUI

// The Shop, the first tab (owner, 2026-12-28: "its full purpose is now the
// shop to buy screen time and stuff"). Coins and streak in the top corners,
// today's training as a % in the arc and Train, then the three unlocks, Buy,
// and the apps that are locked. The brain age is on My brain.
struct ShopView: View {
    @Environment(AppModel.self) private var model
    @State private var picking = false
    @State private var draft = FamilyActivitySelection()
    /// The unlock that is picked, in minutes; none at first, and a second tap
    /// lets go of it (owner, 2026-12-29). `-buy 5|15|60` (screenshots).
    @State private var picked: Int? = {
        let m = UserDefaults.standard.integer(forKey: "buy")
        return ScreenTimeModel.unlockOptions.contains(m) ? m : nil
    }()
    /// The scroll view's visible height, between the bars.
    @State private var visibleHeight: CGFloat = 600

    /// A red with a little orange in it (owner: "more red", after the coin's gold).
    private static let flame = Color(red: 1, green: 0.27, blue: 0.13)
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
                        hero
                        // The spare height is shared above, between and below,
                        // so the cards sit lower (owner, 2026-12-29: "shorter
                        // in height and more down").
                        Spacer(minLength: 30)
                        priceList
                        Spacer(minLength: 0)
                    }
                }
                .overlay(alignment: .top) { corners }
                .padding(.horizontal, 16)
                .padding(.top, Self.topPadding)
                .padding(.bottom, Self.bottomPadding)
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { visibleHeight = $0 }
            .scrollBounceBehavior(.basedOnSize)
            // A tap on nothing lets go of the picked card.
            .contentShape(.rect)
            .onTapGesture { withAnimation(.snappy(duration: 0.25)) { picked = nil } }
            .background(Color.screen.ignoresSafeArea())
            // Nothing to show in a bar here; the room goes to the page.
            .toolbar(.hidden, for: .navigationBar)
        }
        .sheet(isPresented: $picking) { pickerSheet }
        .sensoryFeedback(.selection, trigger: picked)
    }

    // Today's training, the way to more, and the tokens you have up in the
    // corner, clear of the arc.
    private var hero: some View {
        VStack(spacing: 16) {
            TrainingArc(share: model.trainedShareToday)
            Button("Train") { model.openExercises = true }
                // Quiet: Buy is this page's one white button.
                .buttonStyle(.cogniQuiet)
        }
        .frame(maxWidth: .infinity)
    }

    // Plain figures in the page's top corners: coins left, streak right
    // (owner, 2026-12-29). The flame is lit once you have trained today.
    private var corners: some View {
        let streak = model.dayStreak
        let today = model.activeDays.contains(Calendar.current.startOfDay(for: .now))
        return HStack(spacing: 0) {
            HStack(spacing: 6) {
                Token(size: 22)
                Text(verbatim: balance.formatted())
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(balance) tokens")
            Spacer()
            HStack(spacing: 5) {
                Image(systemName: "flame.fill")
                    .font(.system(size: 18))
                    .foregroundStyle(today ? Self.flame : Color.cogniFaint)
                Text(verbatim: "\(streak)")
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(streak) day streak")
        }
        .font(.system(size: 18, weight: .bold).monospacedDigit())
        .foregroundStyle(.ink)
        .padding(.horizontal, 4)
    }

    // The unlocks and their prices, then what is locked.
    private var priceList: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 10) {
                ForEach(Array(ScreenTimeModel.unlockOptions.enumerated()), id: \.element) { index, m in
                    unlockCard(m, level: index)
                }
            }
            .frame(height: 152)   // room for the picked card, so nothing below moves
            Button(action: buy) {
                HStack(spacing: 8) {
                    Token(size: 20).opacity(canBuy ? 1 : 0.5)
                    Text("Buy screen time")
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.cogniPill)
            .disabled(!canBuy)
            .accessibilityLabel(picked.map { "Buy \($0) minutes of screen time for \(ScreenTimeModel.cost($0)) tokens" } ?? "Buy screen time. Pick an amount first.")
            .padding(.bottom, 4)
            VStack(alignment: .leading, spacing: 14) {
                statusRow
                if st.isSetUp { LockedApps(selection: st.selection, demo: st.demo, unlocked: st.isUnlocked) }
            }
            .cogniCard(padding: 14)
            if let problem = st.problem {
                Text(problem)
                    .font(.caption)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 4)
            }
        }
    }

    // One unlock as a card: its pile of coins, its price, and the minutes on
    // a strip along the bottom (owner, 2026-12-28, with a picture of such
    // cards: "can you do design like this for buying the time"). Lit once the
    // balance covers it. A tap picks a card, which stands taller with a white
    // strip; the Buy button under them buys it (owner's second picture,
    // 2026-12-29). A white card that could not be moved was "always
    // selected", and a question popping out of each card came before this.
    private func unlockCard(_ m: Int, level: Int) -> some View {
        let cost = ScreenTimeModel.cost(m)
        let ok = affordable(m)
        let isPicked = picked == m
        return Button {
            withAnimation(.snappy(duration: 0.25)) { picked = isPicked ? nil : m }
        } label: {
            VStack(spacing: 0) {
                VStack(spacing: 0) {
                    TokenPile(level: level)
                        .frame(height: isPicked ? 78 : 66)
                        .padding(.horizontal, 6)
                        .padding(.top, 8)
                    TokenAmount(amount: cost, size: 15)
                        .foregroundStyle(.ink)
                        .padding(.top, 3)
                        .padding(.bottom, 7)
                        .opacity(ok ? 1 : 0.45)
                }
                .frame(maxWidth: .infinity)
                .background { SunRays(strength: isPicked ? 1 : ok ? 0.6 : 0.4) }
                Text(st.isUnlocked ? "+\(m) min" : "\(m) min")
                    .font(.system(size: 16, weight: .semibold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .foregroundStyle(isPicked ? Color.cogniOnAccent : ok ? Color.cogniInk : Color.cogniFaint)
                    .frame(maxWidth: .infinity)
                    .frame(height: isPicked ? 38 : 34)
                    .background(isPicked ? Color.cogniAccent : Color.cogniRaised)
            }
            .background(Color.cogniCard)
            .clipShape(.rect(cornerRadius: 16, style: .continuous))
            .contentShape(.rect)
        }
        .buttonStyle(UnlockCardStyle())
        .accessibilityLabel("\(m) minutes, \(cost) tokens\(ok ? "" : ". You have \(balance).")")
        .accessibilityAddTraits(isPicked ? .isSelected : [])
    }

    private func affordable(_ m: Int) -> Bool {
        balance >= ScreenTimeModel.cost(m) && m <= st.remainingMinutesToday
    }
    private var canBuy: Bool { picked.map(affordable) ?? false }

    // Before any apps are chosen there is nothing to unlock: choose first.
    private func buy() {
        guard let minutes = picked else { return }
        guard st.isSetUp else { startSetup(); return }
        if st.unlock(minutes: minutes, earned: model.tokensEarned) {
            withAnimation(.snappy(duration: 0.25)) { picked = nil }
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }

    private func startSetup() {
        Task {
            let ok = st.authorized ? true : await st.requestAuthorization()
            if ok { openPicker() }
        }
    }

    // What is locked, or the unlock running, or the setup.
    @ViewBuilder private var statusRow: some View {
        HStack(spacing: 10) {
            // Once apps are chosen their own icons carry the lock.
            if !st.isSetUp {
                Image(systemName: "lock.fill")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(.ink)
                    .frame(width: 30, height: 30)
                    .background(Color.cogniRaised, in: .circle)
            }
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
                        Button("Cancel", role: .cancel) { picking = false }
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

/// The apps that are locked, as their own icons: darkened with a small lock
/// while blocked, in full colour while unlocked (owner, 2026-12-29: "like a
/// blocked apps visibility thing"). iOS draws the icons from the tokens the
/// picker hands over; the app never learns which apps they are.
private struct LockedApps: View {
    let selection: FamilyActivitySelection
    let demo: Bool
    let unlocked: Bool

    private static let most = 6
    private static let size: CGFloat = 42

    private var icons: [AnyView] {
        if demo {   // the simulator has no Screen Time: two stand-ins
            return ["play.rectangle.fill", "camera.fill"].map { name in
                AnyView(Image(systemName: name).font(.system(size: 18)).foregroundStyle(.ink)
                    .frame(width: Self.size, height: Self.size).background(Color.cogniSwitch.opacity(0.6)))
            }
        }
        // The system draws these at about 28 pt whatever the font.
        return selection.applicationTokens.map { AnyView(Label($0).labelStyle(.iconOnly).scaleEffect(1.5)) }
            + selection.categoryTokens.map { AnyView(Label($0).labelStyle(.iconOnly).scaleEffect(1.3)) }
            + selection.webDomainTokens.map { AnyView(Label($0).labelStyle(.iconOnly).scaleEffect(1.3)) }
    }

    var body: some View {
        let all = icons
        let shown = all.count > Self.most ? Self.most - 1 : all.count
        HStack(spacing: 10) {
            ForEach(0..<shown, id: \.self) { i in
                all[i]
                    .frame(width: Self.size, height: Self.size)
                    .overlay(Color.black.opacity(unlocked ? 0 : 0.5))
                    .clipShape(.rect(cornerRadius: 10, style: .continuous))
                    .overlay(alignment: .bottomTrailing) {
                        if !unlocked {
                            Image(systemName: "lock.fill")
                                .font(.system(size: 9, weight: .bold))
                                .foregroundStyle(Color.cogniOnAccent)
                                .frame(width: 18, height: 18)
                                .background(Color.cogniAccent, in: .circle)
                                .overlay { Circle().stroke(Color.cogniCard, lineWidth: 2) }
                                .offset(x: 5, y: 5)
                        }
                    }
            }
            if all.count > shown {
                Text(verbatim: "+\(all.count - shown)")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(.muted)
                    .frame(width: Self.size, height: Self.size)
                    .background(Color.cogniRaised, in: .rect(cornerRadius: 10, style: .continuous))
            }
        }
        .animation(.easeOut(duration: 0.25), value: unlocked)
        .accessibilityHidden(true)   // the line above says how many
    }
}

/// Gives a little under the finger.
private struct UnlockCardStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

#Preview {
    ShopView()
        .environment(AppModel())
}
