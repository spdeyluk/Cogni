import FamilyControls
import SwiftUI

// Home, the first tab: what to do today (owner, 2026-12-19: "a cool visual
// like ring thing and the brain age in the middle", then "the system where you
// get points to unlock more screen time"). Ring hero with today's minutes
// against the site's 20-minute goal, the screen-time points card, the
// measurement reminder when a retest is due, and the site's Recommended
// shortlist (homeRecommendedIds), done-today rows sinking. The person and
// their history live on My brain; the full catalogue on Exercises.
struct HomeView: View {
    @Environment(AppModel.self) private var model

    private let recommendedIds = ["nback", "rrt", "mentalmath", "fallacy"]

    private var greeting: String {
        let hour = Calendar.current.component(.hour, from: .now)
        let part = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
        return model.displayName == "Guest" ? part : "\(part), \(model.displayName)"
    }

    private var todayRecords: [ExerciseRecord] {
        model.exerciseSessions.filter { Calendar.current.isDateInToday($0.date) }
    }

    private var recommendations: [(exercise: Exercise, doneToday: Bool)] {
        let done = Set(todayRecords.map(\.exerciseId))
        return recommendedIds
            .compactMap { AppModel.exercise($0) }
            .map { ($0, done.contains($0.id)) }
            .sorted { !$0.doneToday && $1.doneToday }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    BrainRingHero(
                        minutes: model.trainedMinutesToday,
                        goal: AppModel.dailyGoalMinutes,
                        next: recommendations.first { !$0.doneToday }?.exercise ?? recommendations.first?.exercise
                    )
                    .padding(.bottom, 10)
                    ScreenTimeCard()
                    // First-timers get "Find out yours" in the ring instead.
                    if model.latest != nil, model.testDueThisMonth {
                        MeasurementDueCard(firstTime: false)
                    }
                    RecommendedList(items: recommendations)
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            // `-homeBottom 1` opens scrolled to the end (screenshots of the
            // shop's status row and the Recommended list).
            .defaultScrollAnchor(UserDefaults.standard.bool(forKey: "homeBottom") ? .bottom : .top)
            .background(Color.screen.ignoresSafeArea())
            .navigationTitle(greeting)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Text(Date.now.formatted(.dateTime.weekday(.wide).day().month(.wide)))
                        .font(.subheadline)
                        .foregroundStyle(.muted)
                        .fixedSize()
                }
                .sharedBackgroundVisibility(.hidden)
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

// The hero: a ring of ticks that fills with today's training (against the
// site's 20-minute daily goal), a slow orbit of dots inside it, and the brain
// age in the middle: the number once a measurement and an age band exist,
// otherwise blurred rolling digits and "Find out yours" (the site's promo).
private struct BrainRingHero: View {
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let minutes: Double
    let goal: Double
    let next: Exercise?

    @State private var shown = 0.0
    @State private var spin = false
    @State private var pulse = false      // the closing celebration
    @State private var showBonus = false

    private var fraction: Double { min(1, minutes / goal) }
    private static let size: CGFloat = 256

    var body: some View {
        VStack(spacing: 18) {
            ZStack {
                TickRing(fraction: 1, ticks: 72).fill(Color.cogniRaised)
                TickRing(fraction: shown, ticks: 72).fill(Color.cogniAccent)
                    .shadow(color: Color.cogniAccent.opacity(pulse ? 0.55 : 0), radius: pulse ? 14 : 0)
                    .scaleEffect(pulse ? 1.035 : 1)
                OrbitDots()
                    .frame(width: Self.size - 58, height: Self.size - 58)
                    .rotationEffect(.degrees(spin ? 360 : 0))
                    .accessibilityHidden(true)
                center
            }
            .frame(width: Self.size, height: Self.size)
            .frame(maxWidth: .infinity)
            .onAppear {
                withAnimation(.easeOut(duration: reduceMotion ? 0 : 1.1).delay(0.15)) { shown = fraction }
                guard !reduceMotion else { return }
                withAnimation(.linear(duration: 40).repeatForever(autoreverses: false)) { spin = true }
            }
            .onChange(of: fraction) { _, f in withAnimation(.easeOut(duration: 0.6)) { shown = f } }
            // Celebrate a closed ring once Home is on screen again (the run
            // that closed it ends in the full-screen player).
            .onAppear { celebrateIfOwed() }
            .onChange(of: model.activePlay == nil) { _, home in if home { celebrateIfOwed() } }

            VStack(spacing: 4) {
                Text(headline).font(.labHeading).foregroundStyle(.ink)
                    .contentTransition(.opacity)
                Text(subline)
                    .font(.subheadline.monospacedDigit())
                    .foregroundStyle(.muted)
                if showBonus {
                    Label("+\(AppModel.dailyGoalBonus) bonus points", systemImage: "sparkles")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.cogniOnAccent)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(Color.cogniAccent, in: .capsule)
                        .padding(.top, 6)
                        .transition(.scale(scale: 0.85).combined(with: .opacity))
                }
            }
            .accessibilityElement(children: .combine)

            if let next {
                Button { model.activePlay = .single(next.id) } label: {
                    Text(minutes >= goal ? "Keep going: \(next.name)" : "Start \(next.name)")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
            }
        }
        .padding(.top, 6)
    }

    private var headline: String {
        if minutes >= goal { return "Ring closed" }
        if minutes == 0 { return "Train \(Int(goal)) minutes today" }
        return "\(Int((goal - minutes).rounded(.up))) minutes to go"
    }

    private var subline: String {
        let bonus = AppModel.dailyGoalBonus
        if minutes >= goal { return "+\(bonus) bonus points earned today" }
        if minutes > 0 { return "\(Int(minutes.rounded())) of \(Int(goal)) min · close the ring for +\(bonus)" }
        return "Close the ring for +\(bonus) bonus points"
    }

    private func celebrateIfOwed() {
        guard model.celebrateGoal, model.activePlay == nil else { return }
        model.celebrateGoal = false
        Task {
            // Let the ring finish filling first.
            try? await Task.sleep(for: .milliseconds(reduceMotion ? 100 : 900))
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            withAnimation(.spring(response: 0.45, dampingFraction: 0.6)) { pulse = true; showBonus = true }
            try? await Task.sleep(for: .milliseconds(650))
            withAnimation(.easeOut(duration: 0.9)) { pulse = false }
            try? await Task.sleep(for: .seconds(3))
            withAnimation(.easeInOut(duration: 0.4)) { showBonus = false }
        }
    }

    @ViewBuilder private var center: some View {
        let estimate = model.brainAge
        VStack(spacing: 2) {
            Eyebrow("Brain age")
            if let estimate {
                Text(verbatim: "\(estimate.age)")
                    .font(.system(size: 64, weight: .light).monospacedDigit())
                    .foregroundStyle(.ink)
                Text(versus(estimate))
                    .font(.caption)
                    .foregroundStyle(.muted)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: 140)
            } else {
                RollingDigits(size: 64, blur: 7)
                Button("Find out yours") { model.openMeasure = true }
                    .buttonStyle(.cogniQuiet(.compact))
                    .padding(.top, 2)
            }
        }
        .accessibilityElement(children: .contain)
    }

    private func versus(_ e: BrainAge.Estimate) -> String {
        let diff = e.age - e.mid
        if diff == 0 { return "in line with your age" }
        return "\(abs(diff)) yr\(abs(diff) == 1 ? "" : "s") \(diff < 0 ? "younger" : "older") than your age"
    }
}

/// Ticks around a circle; `fraction` of them, from 12 o'clock clockwise.
private struct TickRing: Shape {
    var fraction: Double
    let ticks: Int
    var length: CGFloat = 15
    var width: CGFloat = 3

    var animatableData: Double {
        get { fraction }
        set { fraction = newValue }
    }

    func path(in rect: CGRect) -> Path {
        var path = Path()
        let c = CGPoint(x: rect.midX, y: rect.midY)
        let outer = min(rect.width, rect.height) / 2
        let lit = Int((Double(ticks) * fraction).rounded(.down))
        for i in 0..<lit {
            let a = Double(i) / Double(ticks) * 2 * .pi - .pi / 2
            let dir = CGPoint(x: cos(a), y: sin(a))
            let p1 = CGPoint(x: c.x + dir.x * (outer - length), y: c.y + dir.y * (outer - length))
            let p2 = CGPoint(x: c.x + dir.x * outer, y: c.y + dir.y * outer)
            var tick = Path()
            tick.move(to: p1)
            tick.addLine(to: p2)
            path.addPath(tick.strokedPath(StrokeStyle(lineWidth: width, lineCap: .round)))
        }
        return path
    }
}

/// A ring of dots that fade like a comet's tail; the hero turns it slowly.
private struct OrbitDots: View {
    var body: some View {
        Canvas { ctx, size in
            let c = CGPoint(x: size.width / 2, y: size.height / 2)
            let r = min(size.width, size.height) / 2 - 2
            let count = 96
            for i in 0..<count {
                let t = Double(i) / Double(count)
                let a = t * 2 * .pi - .pi / 2
                let p = CGPoint(x: c.x + cos(a) * r, y: c.y + sin(a) * r)
                let d = 1.2 + t * 1.6
                ctx.opacity = 0.08 + 0.6 * pow(t, 3)
                ctx.fill(Path(ellipseIn: CGRect(x: p.x - d / 2, y: p.y - d / 2, width: d, height: d)),
                         with: .color(.cogniInk))
            }
        }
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
                Eyebrow("Buy screen time")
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

// The shortlist: four exercises with the best evidence plus mental math.
// Done today moves down and shows a check, so the list stays a stable four.
private struct RecommendedList: View {
    @Environment(AppModel.self) private var model
    let items: [(exercise: Exercise, doneToday: Bool)]

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("Recommended").font(.labHeading).foregroundStyle(.ink)
                Spacer()
                Button("All exercises") { model.openExercises = true }
                    .font(.subheadline)
                    .foregroundStyle(.muted)
            }
            .padding(.horizontal, 4)
            .padding(.top, 6)

            VStack(spacing: 0) {
                ForEach(Array(items.enumerated()), id: \.element.exercise.id) { i, item in
                    Button { model.activePlay = .single(item.exercise.id) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: item.exercise.symbol)
                                .font(.system(size: 15, weight: .medium))
                                .foregroundStyle(Color.cogniAccent)
                                .frame(width: 38, height: 38)
                                .background(Color.cogniRaised, in: .rect(cornerRadius: 10, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.exercise.name)
                                    .font(.subheadline.weight(.medium))
                                    .foregroundStyle(.ink)
                                    .lineLimit(1)
                                HStack(spacing: 6) {
                                    TierBars(lit: item.exercise.tier.bars)
                                        .accessibilityLabel(item.exercise.tier.title)
                                    Text("\(item.exercise.domain) · \(item.exercise.minutes) min")
                                        .font(.caption)
                                        .foregroundStyle(.muted)
                                }
                            }
                            Spacer(minLength: 8)
                            if item.doneToday {
                                Label("Done", systemImage: "checkmark")
                                    .labelStyle(.iconOnly)
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(.muted)
                                    .accessibilityLabel("Done today")
                            } else {
                                Image(systemName: "play.fill")
                                    .font(.system(size: 11))
                                    .foregroundStyle(.muted)
                            }
                        }
                        .padding(.vertical, 11)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    if i < items.count - 1 { Divider().padding(.leading, 50) }
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 3)
            .background(Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
        }
    }
}

#Preview {
    HomeView()
        .environment(AppModel())
}
