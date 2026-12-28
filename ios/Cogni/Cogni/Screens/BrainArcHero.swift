import SwiftUI

// The brain age arc (owner, 2026-12-26: "test a design like this", a level
// gauge): a thick half arc that fills with today's training against the
// 20-minute daily goal, the brain age large inside it (the number once a
// measurement and an age band exist, otherwise blurred rolling digits), and a
// badge at each end: the start ticks once you have trained today, the far end
// carries the bonus screen time a full arc pays. It opened Home until
// 2026-12-28, when Home became the Shop and the owner moved it to My brain
// ("the brain age thing doesnt really make sense in home").
//
// Nothing here repeats forever. The ring this replaced turned its dots with a
// 40 s `repeatForever` animation started in `onAppear`; coming back from
// another tab, that animation caught the caption's layout and drew the text
// twice, one copy drifting (owner's screenshot, 2026-12-26). Continuous
// motion belongs in a TimelineView, and the texts below refuse stray
// animations outright.
struct BrainArcHero: View {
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
            endBadge.position(x: centre.x + endX + 8, y: badgeY)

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
        // Celebrate a full arc once the page is on screen again (the run
        // that filled it ends in the full-screen player).
        .onAppear { celebrateIfOwed() }
        .onChange(of: model.activePlay == nil) { _, home in if home { celebrateIfOwed() } }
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
        Text(verbatim: "+\(AppModel.dailyGoalBonusMinutes) min")
            .font(.system(size: 12, weight: .semibold).monospacedDigit())
            .foregroundStyle(closed ? Color.cogniOnAccent : Color.cogniMuted)
            .padding(.horizontal, 9)
            .frame(height: Self.badge)
            .background(closed ? Color.cogniAccent : Color.cogniRaised, in: .capsule)
            .scaleEffect(pulse ? 1.12 : 1)
            .accessibilityLabel(closed ? "\(AppModel.dailyGoalBonusMinutes) bonus minutes of screen time earned today"
                                       : "\(AppModel.dailyGoalBonusMinutes) bonus minutes of screen time for \(Int(goal)) minutes of training")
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
