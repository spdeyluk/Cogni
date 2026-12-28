import SwiftUI

// The daily training meter (owner, 2026-12-26: "test a design like this", a
// level gauge): a thick half arc that fills with today's training against the
// 20-minute daily goal, with a badge at each end: the start ticks once you
// have trained today, the far end carries the bonus tokens a full arc
// pays. Whatever it measures toward goes inside it. It opened Home round the
// brain age until 2026-12-28; that day Home became the Shop, and the owner
// split the two: "the brain age thing i want in my brain, but the daily
// training meter should exist in the shop in some form". So the arc is on
// the Shop round the screen time balance, and the brain age stands alone in
// My brain.
//
// Nothing here repeats forever. The ring this replaced turned its dots with a
// 40 s `repeatForever` animation started in `onAppear`; coming back from
// another tab, that animation caught the caption's layout and drew the text
// twice, one copy drifting (owner's screenshot, 2026-12-26). Continuous
// motion belongs in a TimelineView, and the texts below refuse stray
// animations outright.
struct TrainingArc<Content: View>: View {
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let minutes: Double
    let goal: Double
    /// The number the arc sits round and its name, about 100pt tall.
    @ViewBuilder var content: Content

    @State private var shown = 0.0
    @State private var pulse = false      // the closing celebration

    private var fraction: Double { min(1, minutes / goal) }
    private var closed: Bool { minutes >= goal }

    // Computed: a generic type cannot hold stored statics.
    private static var radius: CGFloat { 118 }    // to the middle of the stroke
    private static var stroke: CGFloat { 24 }
    private static var dip: Double { 6 }          // degrees the ends run below the centre line
    private static var badge: CGFloat { 28 }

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
                // The way to the bonus coin: the empty track warms to a faint
                // gold at its far end, and the fill goes grey, white, gold
                // (owner, 2026-12-29: "add like a gradient effect like as it
                // reaches the end").
                GaugeArc(progress: 1, dip: Self.dip)
                    .stroke(gradient([.init(color: Token.mid.opacity(0), location: 0.5),
                                      .init(color: Token.mid.opacity(0.16), location: 0.78),
                                      .init(color: Token.mid.opacity(0.5), location: 1)]),
                            style: StrokeStyle(lineWidth: Self.stroke, lineCap: .round))
                GaugeArc(progress: shown, dip: Self.dip)
                    .stroke(gradient([.init(color: .cogniSwitch, location: 0),
                                      .init(color: .cogniAccent, location: 0.55),
                                      .init(color: Token.light, location: 0.8),
                                      .init(color: Token.mid, location: 1)]),
                            style: StrokeStyle(lineWidth: Self.stroke, lineCap: .round))
                    .opacity(shown > 0.001 ? 1 : 0)
                    .shadow(color: Token.mid.opacity(pulse ? 0.6 : 0), radius: pulse ? 14 : 0)
            }
            .frame(width: side, height: side)
            .scaleEffect(pulse ? 1.03 : 1, anchor: UnitPoint(x: 0.5, y: centre.y / side))
            .accessibilityHidden(true)

            startBadge.position(x: centre.x - endX - 6, y: badgeY)
            endBadge.position(x: centre.x + endX + 12, y: badgeY)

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

    /// Along the arc, from its start on the left to its end on the right.
    private func gradient(_ stops: [Gradient.Stop]) -> AngularGradient {
        AngularGradient(stops: stops, center: .center,
                        startAngle: .degrees(180 - Self.dip), endAngle: .degrees(360 + Self.dip))
    }

    // What the arc sits round, and today's progress in words.
    private var center: some View {
        VStack(spacing: 0) {
            content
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
        // A meter's label, not an instruction: the owner asked what "Train
        // 20 minutes today" under the balance meant (2026-12-28).
        if closed { return "Daily goal reached" }
        // Short enough to sit between the two badges.
        return "Trained \(Int(minutes.rounded(.down))) of \(Int(goal)) min today"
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
        HStack(spacing: 4) {
            Text(verbatim: "+\(AppModel.dailyGoalBonusTokens)")
                .font(.system(size: 12, weight: .semibold).monospacedDigit())
                .foregroundStyle(closed ? Color.cogniOnAccent : Color.cogniMuted)
            Token(size: 13)
                .opacity(closed ? 1 : 0.6)
        }
            .padding(.horizontal, 9)
            .frame(height: Self.badge)
            .background(closed ? Color.cogniAccent : Color.cogniRaised, in: .capsule)
            .scaleEffect(pulse ? 1.12 : 1)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(closed ? "\(AppModel.dailyGoalBonusTokens) bonus tokens earned today"
                                       : "\(AppModel.dailyGoalBonusTokens) bonus tokens for \(Int(goal)) minutes of training")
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
