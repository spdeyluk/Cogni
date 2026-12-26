import FamilyControls
import SwiftUI

// Home, the first tab: what to do today (owner, 2026-12-19: "a cool visual
// like ring thing and the brain age in the middle", then "the system where you
// get points to unlock more screen time"). A half-arc gauge of today's minutes
// against the site's 20-minute goal, the screen-time points card, the
// measurement reminder when a retest is due. No exercise picks here (owner,
// 2026-12-21: the Recommended list and the Start button both left Home);
// the catalogue is the Exercises tab, the person and their history My brain.
struct HomeView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    BrainArcHero(
                        minutes: model.trainedMinutesToday,
                        goal: AppModel.dailyGoalMinutes
                    )
                    .padding(.bottom, 12)
                    ScreenTimeCard()
                    // First-timers get "Find out yours" under the arc instead.
                    if model.latest != nil, model.testDueThisMonth {
                        MeasurementDueCard(firstTime: false)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            // `-homeBottom 1` opens scrolled to the end (screenshots of the
            // shop's status row).
            .defaultScrollAnchor(UserDefaults.standard.bool(forKey: "homeBottom") ? .bottom : .top)
            .background(Color.screen.ignoresSafeArea())
            // No date or greeting (owner, 2026-12-21): the arc opens the
            // page; the bar only carries the streak.
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    // Plain, like the date: iOS squeezes a label into a small
                    // circle of glass, which cut the flame off.
                    HStack(spacing: 4) {
                        Image(systemName: "flame.fill")
                        Text(verbatim: "\(model.dayStreak)")
                    }
                    .font(.subheadline.weight(.medium).monospacedDigit())
                    .foregroundStyle(model.dayStreak > 0 ? Color.cogniInk : Color.cogniMuted)
                    .fixedSize()
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(model.dayStreak) day streak")
                }
                .sharedBackgroundVisibility(.hidden)
            }
        }
    }
}

// The hero (owner, 2026-12-26: "test a design like this for the home page",
// a level gauge): a thick half arc that fills with today's training against
// the site's 20-minute daily goal, the brain age large inside it (the number
// once a measurement and an age band exist, otherwise blurred rolling
// digits), and a badge at each end: the start ticks once you have trained
// today, the far end carries the +100 a full arc pays.
//
// Nothing here repeats forever. The ring this replaced turned its dots with a
// 40 s `repeatForever` animation started in `onAppear`; coming back to Home
// from another tab, that animation caught the caption's layout and drew the
// text twice, one copy drifting (owner's screenshot, 2026-12-26). Continuous
// motion belongs in a TimelineView, and the texts below refuse stray
// animations outright.
private struct BrainArcHero: View {
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let minutes: Double
    let goal: Double

    @State private var shown = 0.0
    @State private var pulse = false      // the closing celebration

    private var fraction: Double { min(1, minutes / goal) }
    private var closed: Bool { minutes >= goal }

    private static let radius: CGFloat = 118      // to the middle of the stroke
    private static let stroke: CGFloat = 24
    private static let dip = 6.0                  // degrees the ends run below the centre line
    private static let badge: CGFloat = 28

    var body: some View {
        let side = Self.radius * 2 + Self.stroke
        let centre = CGPoint(x: side / 2, y: Self.stroke / 2 + Self.radius)
        let endX = Self.radius * cos(Self.dip * .pi / 180)
        let endY = centre.y + Self.radius * sin(Self.dip * .pi / 180)
        let badgeY = endY + Self.stroke / 2 + 8 + Self.badge / 2
        let height = badgeY + Self.badge / 2
        VStack(spacing: 14) {
            ZStack(alignment: .topLeading) {
                ZStack {
                    GaugeArc(progress: 1, dip: Self.dip)
                        .stroke(Color.cogniRaised, style: StrokeStyle(lineWidth: Self.stroke, lineCap: .round))
                    GaugeArc(progress: shown, dip: Self.dip)
                        .stroke(AngularGradient(colors: [.cogniSwitch, .cogniAccent], center: .center,
                                                startAngle: .degrees(180 - Self.dip), endAngle: .degrees(360 + Self.dip)),
                                style: StrokeStyle(lineWidth: Self.stroke, lineCap: .round))
                        .opacity(shown > 0.001 ? 1 : 0)
                        .shadow(color: Color.cogniAccent.opacity(pulse ? 0.5 : 0), radius: pulse ? 14 : 0)
                }
                .frame(width: side, height: side)
                .scaleEffect(pulse ? 1.03 : 1, anchor: UnitPoint(x: 0.5, y: centre.y / side))
                .accessibilityHidden(true)

                startBadge.position(x: centre.x - endX, y: badgeY)
                endBadge.position(x: centre.x + endX, y: badgeY)

                center
                    .frame(width: side)
                    .position(x: centre.x, y: 46 + 64)
            }
            .frame(width: side, height: height, alignment: .topLeading)
            .frame(maxWidth: .infinity)
            .onAppear {
                withAnimation(.easeOut(duration: reduceMotion ? 0 : 1.1).delay(0.15)) { shown = fraction }
            }
            .onChange(of: fraction) { _, f in withAnimation(.easeOut(duration: 0.6)) { shown = f } }
            // Celebrate a full arc once Home is on screen again (the run
            // that filled it ends in the full-screen player).
            .onAppear { celebrateIfOwed() }
            .onChange(of: model.activePlay == nil) { _, home in if home { celebrateIfOwed() } }

            if model.brainAge == nil {
                Button("Find out yours") { model.openMeasure = true }
                    .buttonStyle(.cogniGlowPill(height: 40))
            }
        }
        .padding(.top, 10)
        .accessibilityElement(children: .contain)
    }

    // The number, what it is, and today's progress in words.
    private var center: some View {
        VStack(spacing: 0) {
            Group {
                if let estimate = model.brainAge {
                    Text(verbatim: "\(estimate.age)")
                        .font(.system(size: 64, weight: .light).monospacedDigit())
                        .foregroundStyle(.ink)
                } else {
                    RollingDigits(size: 64, blur: 7.7)
                }
            }
            .frame(height: 76)
            Text("Brain age")
                .font(.system(size: 19, weight: .medium))
                .foregroundStyle(.ink)
                .padding(.top, 4)
            Text(progressLine)
                .font(.subheadline.monospacedDigit())
                .foregroundStyle(.muted)
                .padding(.top, 5)
                .contentTransition(.opacity)
                .animation(.easeOut(duration: 0.25), value: progressLine)
        }
        // Only the line above animates, and only when its words change.
        .transaction { $0.animation = nil }
        .accessibilityElement(children: .combine)
    }

    private var progressLine: String {
        if closed { return "Goal reached today" }
        if minutes == 0 { return "Train \(Int(goal)) minutes today" }
        return "\(Int((goal - minutes).rounded(.up))) minutes to go today"
    }

    private var startBadge: some View {
        let started = minutes > 0
        return Image(systemName: "checkmark")
            .font(.system(size: 12, weight: .bold))
            .foregroundStyle(started ? Color.cogniOnAccent : Color.cogniFaint)
            .frame(width: Self.badge, height: Self.badge)
            .background(started ? Color.cogniSwitch : Color.cogniRaised, in: .circle)
            .accessibilityLabel(started ? "Trained today" : "Not trained yet today")
    }

    private var endBadge: some View {
        Text(verbatim: "+\(AppModel.dailyGoalBonus)")
            .font(.system(size: 12, weight: .semibold).monospacedDigit())
            .foregroundStyle(closed ? Color.cogniOnAccent : Color.cogniMuted)
            .padding(.horizontal, 9)
            .frame(height: Self.badge)
            .background(closed ? Color.cogniAccent : Color.cogniRaised, in: .capsule)
            .scaleEffect(pulse ? 1.12 : 1)
            .accessibilityLabel(closed ? "\(AppModel.dailyGoalBonus) bonus points earned today"
                                       : "\(AppModel.dailyGoalBonus) bonus points for \(Int(goal)) minutes")
    }

    private func celebrateIfOwed() {
        guard model.celebrateGoal, model.activePlay == nil else { return }
        model.celebrateGoal = false
        Task {
            // Let the arc finish filling first.
            try? await Task.sleep(for: .milliseconds(reduceMotion ? 100 : 900))
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            withAnimation(.spring(response: 0.45, dampingFraction: 0.6)) { pulse = true }
            try? await Task.sleep(for: .milliseconds(650))
            withAnimation(.easeOut(duration: 0.9)) { pulse = false }
        }
    }
}

/// The gauge's arc: from just below the centre line on the left, over the
/// top, to just below it on the right. `progress` is how much of it to draw.
private struct GaugeArc: Shape {
    var progress: Double
    var dip: Double

    var animatableData: Double {
        get { progress }
        set { progress = newValue }
    }

    func path(in rect: CGRect) -> Path {
        var path = Path()
        let start = 180 - dip
        let sweep = (180 + 2 * dip) * min(max(progress, 0), 1)
        path.addArc(center: CGPoint(x: rect.midX, y: rect.midY), radius: min(rect.width, rect.height) / 2,
                    startAngle: .degrees(start), endAngle: .degrees(start + sweep), clockwise: false)
        return path
    }
}

// Screen time bought with points (ScreenTimeModel): set up once by picking the
// apps to lock, then spend points on 15 / 30 / 60 minutes.
private struct ScreenTimeCard: View {
    @Environment(AppModel.self) private var model
    @State private var picking = false
    @State private var draft = FamilyActivitySelection()
    @State private var confirm: Int?
    @State private var pendingBuy: Int?

    private var st: ScreenTimeModel { model.screenTime }
    private var balance: Int { model.pointsBalance }

    // A small shop (owner, 2026-12-21: "under that you can buy screen time,
    // with points you get from doing the exercises"): balance, then the three
    // buys always on show, each with a bar that fills as you earn toward it.
    // Before any apps are chosen a buy starts the setup and then asks.
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Eyebrow("Get screen time")
                Spacer()
                if st.isSetUp {
                    Button("Edit apps") { openPicker() }
                        .font(.subheadline)
                        .foregroundStyle(.muted)
                }
            }

            VStack(alignment: .leading, spacing: 2) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text(verbatim: "\(balance)")
                        .font(.system(size: 40, weight: .light).monospacedDigit())
                        .foregroundStyle(.ink)
                        .contentTransition(.numericText())
                    Text(balance == 1 ? "point" : "points").font(.subheadline).foregroundStyle(.muted)
                }
                Text(balance < ScreenTimeModel.cost(ScreenTimeModel.unlockOptions[0])
                     ? "Earn points by training. A 5-minute exercise pays about 60."
                     : "Worth up to \(balance / ScreenTimeModel.pointsPerMinute) minutes of screen time.")
                    .font(.subheadline)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }

            HStack(spacing: 8) {
                ForEach(ScreenTimeModel.unlockOptions, id: \.self) { m in buyTile(m) }
            }

            statusRow

            if let problem = st.problem {
                Text(problem)
                    .font(.caption)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .cogniCard()
        .sheet(isPresented: $picking, onDismiss: {
            // A buy that started the setup goes on once apps are chosen.
            if let m = pendingBuy, st.isSetUp { confirm = m }
            pendingBuy = nil
        }) { pickerSheet }
        .confirmationDialog(confirmTitle, isPresented: Binding(get: { confirm != nil }, set: { if !$0 { confirm = nil } }),
                            titleVisibility: .visible) {
            if let m = confirm {
                Button("Unlock \(m) minutes") {
                    if st.unlock(minutes: m, earned: model.pointsEarned) {
                        UINotificationFeedbackGenerator().notificationOccurred(.success)
                    }
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Your locked apps open for that long, then lock again by themselves.")
        }
    }

    private var confirmTitle: String {
        guard let m = confirm else { return "" }
        return "Spend \(ScreenTimeModel.cost(m)) points?"
    }

    private func buyTile(_ m: Int) -> some View {
        let cost = ScreenTimeModel.cost(m)
        let progress = min(1, Double(balance) / Double(cost))
        let ok = balance >= cost && m <= st.remainingMinutesToday
        return Button { buy(m) } label: {
            VStack(spacing: 8) {
                VStack(spacing: 2) {
                    Text(st.isUnlocked ? "+\(m) min" : "\(m) min")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(ok ? Color.cogniInk : Color.cogniMuted)
                    Text(verbatim: "\(cost) pts")
                        .font(.caption2.monospacedDigit())
                        .foregroundStyle(.muted)
                }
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
                    .padding(.horizontal, 16)
                    // Only while still earning toward it; space kept so the
                    // three tiles stay one height.
                    .opacity(progress >= 1 ? 0 : 1)
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 11)
            .padding(.bottom, 10)
            .background(Color.cogniRaised, in: .rect(cornerRadius: 12, style: .continuous))
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(!ok)
        .animation(.smooth, value: progress)
        .accessibilityLabel(ok ? "Unlock \(m) minutes for \(cost) points"
                               : "\(m) minutes, \(cost) points. You have \(balance).")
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

    // Under the shop: what is locked, or the unlock running, or the setup.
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

// This month's measurement: shown until it's taken, like the site's due card.
private struct MeasurementDueCard: View {
    @Environment(AppModel.self) private var model
    let firstTime: Bool

    var body: some View {
        Button { model.openMeasure = true } label: {
            HStack(spacing: 14) {
                Image(systemName: "brain.head.profile")
                    .font(.system(size: 18, weight: .medium))
                    .foregroundStyle(Color.cogniOnAccent)
                    .frame(width: 44, height: 44)
                    .background(Color.cogniAccent, in: .rect(cornerRadius: 12, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(firstTime ? "Take your first measurement" : "Your \(Date.now.monthName) measurement is due")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.ink)
                        .multilineTextAlignment(.leading)
                    Text(firstTime ? "Find your IQ and your brain age." : "Same test, one sitting. See what changed.")
                        .font(.caption)
                        .foregroundStyle(.muted)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.faint)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .cogniCard(padding: 14)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}

#Preview {
    HomeView()
        .environment(AppModel())
}
