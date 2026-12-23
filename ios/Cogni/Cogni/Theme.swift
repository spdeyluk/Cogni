import SwiftUI

// MARK: - Palette
//
// Measured on kled.ai (2026-12-09): a warm off-white page, light grey
// surfaces, slate for the one action colour, navy on press, bluish greys for
// secondary text, and no gradients, glows or hairlines anywhere. Dark is our
// the site's dark theme (public/lab.css, html.mode-pro dark): neutral greys
// #161616 / #1c1c1c / #262626 and a near-white primary with dark text, so a
// primary button reads as the brightest thing on screen, never as disabled.
extension Color {
    nonisolated private static func rgb(_ r: Int, _ g: Int, _ b: Int) -> Color {
        Color(red: Double(r) / 255, green: Double(g) / 255, blue: Double(b) / 255)
    }
    nonisolated private static func ui(_ r: Int, _ g: Int, _ b: Int) -> UIColor {
        UIColor(red: CGFloat(r) / 255, green: CGFloat(g) / 255, blue: CGFloat(b) / 255, alpha: 1)
    }
    nonisolated private static func dynamic(light: UIColor, dark: UIColor) -> Color {
        Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? dark : light })
    }

    // Fixed tokens.
    nonisolated static let labInk = rgb(14, 16, 20)         // #0E1014 headline text
    nonisolated static let labNavy = rgb(21, 37, 78)        // #15254E pressed primary, tag text
    nonisolated static let labSlate = rgb(80, 92, 122)      // #505C7A the action colour
    nonisolated static let labSlateSoft = rgb(111, 123, 155) // dark-mode action colour
    nonisolated static let labMutedLight = rgb(115, 124, 149) // #737C95 secondary text
    nonisolated static let labFaintLight = rgb(150, 157, 175) // #969DAF tertiary text
    nonisolated static let labGhost = rgb(185, 190, 202)    // #B9BECA dots, placeholders
    nonisolated static let labLineLight = rgb(220, 222, 228) // #DCDEE4 rules
    nonisolated static let labSurface = rgb(239, 240, 243)  // #EFF0F3 cards, quiet buttons
    nonisolated static let labPaper = rgb(253, 253, 251)    // #FDFDFB the page

    // Semantic, light / dark.
    nonisolated static var cogniAccent: Color { dynamic(light: ui(80, 92, 122), dark: ui(239, 240, 243)) }
    nonisolated static var cogniAccentDeep: Color { dynamic(light: ui(21, 37, 78), dark: ui(196, 199, 207)) }
    nonisolated static var cogniScreen: Color { dynamic(light: ui(253, 253, 251), dark: ui(22, 22, 22)) }
    nonisolated static var cogniCard: Color { dynamic(light: ui(239, 240, 243), dark: ui(30, 30, 30)) }
    nonisolated static var cogniRaised: Color { dynamic(light: ui(228, 230, 235), dark: ui(40, 40, 40)) }
    nonisolated static var cogniLine: Color { dynamic(light: ui(220, 222, 228), dark: ui(48, 48, 48)) }
    /// A switch that is on. The accent is near-white in dark mode, which made
    /// an on switch a white knob on a white track (owner, 2026-12-23).
    nonisolated static var cogniSwitch: Color { dynamic(light: ui(80, 92, 122), dark: ui(98, 112, 156)) }
    /// The darker strip at the bottom of a site-style card (lab.css .opp-foot).
    nonisolated static var cogniFoot: Color { dynamic(light: ui(231, 233, 238), dark: ui(36, 36, 36)) }
    /// The travelling-light border's stops (lab.css --bm-ring), rest colour first.
    nonisolated static var glowRing: [Color] {
        [dynamic(light: ui(214, 217, 224), dark: ui(50, 53, 60)),
         dynamic(light: ui(170, 178, 200), dark: ui(86, 96, 121)),
         dynamic(light: ui(110, 122, 153), dark: ui(163, 174, 203)),
         dynamic(light: ui(52, 62, 92), dark: ui(239, 240, 243)),
         dynamic(light: ui(124, 108, 214), dark: ui(184, 174, 232)),
         dynamic(light: ui(176, 170, 214), dark: ui(94, 88, 128))]
    }
    nonisolated static var cogniInk: Color { dynamic(light: ui(14, 16, 20), dark: ui(239, 240, 243)) }
    nonisolated static var cogniInkStrong: Color { dynamic(light: ui(21, 37, 78), dark: ui(239, 240, 243)) }
    nonisolated static var cogniMuted: Color { dynamic(light: ui(115, 124, 149), dark: ui(150, 157, 175)) }
    nonisolated static var cogniFaint: Color { dynamic(light: ui(150, 157, 175), dark: ui(112, 116, 126)) }
    nonisolated static var cogniOnAccent: Color { dynamic(light: ui(239, 240, 243), dark: ui(22, 22, 22)) }
}

extension ShapeStyle where Self == Color {
    static var screen: Color { .cogniScreen }
    static var card: Color { .cogniCard }
    static var raised: Color { .cogniRaised }
    static var line: Color { .cogniLine }
    static var ink: Color { .cogniInk }
    static var muted: Color { .cogniMuted }
    static var faint: Color { .cogniFaint }
}

// MARK: - Type
//
// Kled sets Neue Montreal at regular weight, even at 48px, with a tight
// line-height and a touch of positive tracking below 16px. SF Pro has the
// same neo-grotesque bones, so the system face carries the look until a
// licensed Neue Montreal is dropped into the project.
extension Font {
    static let labHero = Font.system(size: 34, weight: .regular)
    static let labTitle = Font.system(size: 22, weight: .regular)
    static let labHeading = Font.system(size: 18, weight: .regular)
    static let labNumber = Font.system(size: 64, weight: .regular)
    static let labBody = Font.system(size: 15, weight: .regular)
    static let labSmall = Font.system(size: 13, weight: .regular)
    static let labTag = Font.system(size: 11, weight: .medium, design: .monospaced)
}

enum LabAppearance {
    // Large titles at regular weight, like every title on kled.ai.
    static func install() {
        let large = UINavigationBar.appearance()
        large.largeTitleTextAttributes = [.font: UIFont.systemFont(ofSize: 32, weight: .regular)]
        large.titleTextAttributes = [.font: UIFont.systemFont(ofSize: 17, weight: .regular)]
    }
}

// MARK: - Layout

enum CogniLayout {
    /// Space under a button pinned to the bottom of a full screen, above the
    /// home indicator's safe area. 12 sat too low (owner, 2026-12-23).
    static let bottomBar: CGFloat = 28
}

// MARK: - Card
//
// A kled card: light grey surface on the off-white page, 16pt continuous
// corners, nothing else. No border, no shadow.
struct CogniCard: ViewModifier {
    var padding: CGFloat

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(.card, in: .rect(cornerRadius: 16, style: .continuous))
    }
}

extension View {
    func cogniCard(padding: CGFloat = 18) -> some View {
        modifier(CogniCard(padding: padding))
    }

    func cogniGlowCard(padding: CGFloat = 18) -> some View {
        modifier(GlowRingCard(padding: padding))
    }
}

// The site's measurement box (lab.css .brain-measure; owner, 2026-12-23: "the
// same styling as this box on the site"): a 1.5pt ring painted with a conic
// gradient that turns once every 6 s, so one soft light travels around a grey
// hairline, and the same gradient blurred behind it as a halo. Drawn from the
// clock; under Reduce Motion the light rests at the bottom edge.
struct GlowRingCard: ViewModifier {
    var padding: CGFloat
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private static let period = 6.0

    private func ring(at date: Date) -> AngularGradient {
        let turn = reduceMotion ? 0.26
            : date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: Self.period) / Self.period
        let c = Color.glowRing
        // CSS conic gradients start at 12 o'clock, SwiftUI's at 3 o'clock.
        return AngularGradient(stops: [
            .init(color: c[0], location: 0),
            .init(color: c[0], location: 100.0 / 360),
            .init(color: c[1], location: 160.0 / 360),
            .init(color: c[2], location: 215.0 / 360),
            .init(color: c[3], location: 255.0 / 360),
            .init(color: c[4], location: 290.0 / 360),
            .init(color: c[5], location: 330.0 / 360),
            .init(color: c[0], location: 1),
        ], center: .center, angle: .degrees(turn * 360 - 90))
    }

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)
        content
            .padding(padding)
            .background {
                TimelineView(.animation(minimumInterval: 1.0 / 60, paused: reduceMotion)) { context in
                    let ring = ring(at: context.date)
                    ZStack {
                        shape.fill(ring).blur(radius: 16).opacity(0.3)
                        shape.fill(Color.cogniCard)
                        shape.strokeBorder(ring, lineWidth: 1.5)
                    }
                }
            }
    }
}

// MARK: - Labels

// Kled's tags ("STORIES", "PRODUCT UPDATE"): small mono caps.
struct Eyebrow: View {
    let text: String
    var tint: Color = .cogniMuted

    init(_ text: String, tint: Color = .cogniMuted) {
        self.text = text
        self.tint = tint
    }

    var body: some View {
        Text(text.uppercased())
            .font(.labTag)
            .kerning(0.8)
            .foregroundStyle(tint)
    }
}

// A tag pill: surface fill, mono caps. `filled` turns it slate for the one
// status that should stand out.
struct Pill: View {
    let text: String
    var tint: Color = .cogniInkStrong
    var filled = false

    init(_ text: String, tint: Color = .cogniInkStrong, filled: Bool = false) {
        self.text = text
        self.tint = tint
        self.filled = filled
    }

    var body: some View {
        Text(text.uppercased())
            .font(.labTag)
            .kerning(0.6)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(filled ? AnyShapeStyle(Color.cogniAccent) : AnyShapeStyle(Color.cogniRaised),
                        in: .rect(cornerRadius: 6, style: .continuous))
            .foregroundStyle(filled ? Color.cogniOnAccent : tint)
    }
}

// A section header the kled way: a short rule, a muted eyebrow line, the title at regular weight.
struct SectionHeader: View {
    let eyebrow: String
    let title: String

    init(_ eyebrow: String, _ title: String) {
        self.eyebrow = eyebrow
        self.title = title
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Rectangle().fill(.line).frame(width: 28, height: 1)
            Text(eyebrow).font(.labSmall).foregroundStyle(.muted)
            Text(title).font(.labTitle).foregroundStyle(.ink)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// The icon tile that fronts a card: flat slate circle, no glow.
struct Orb: View {
    let symbol: String
    var size: CGFloat = 46

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.42, weight: .medium))
            .foregroundStyle(Color.cogniOnAccent)
            .frame(width: size, height: size)
            .background(Color.cogniAccent, in: Circle())
    }
}

extension Date {
    var monthName: String { formatted(.dateTime.month(.wide)) }
    var shortDay: String { formatted(.dateTime.day().month(.abbreviated)) }
}

// MARK: - Buttons
//
// Measured on kled.ai: 40px tall, 10px radius, 0 24px padding, 16px medium
// with 0.01em tracking. Primary is slate with off-white text and turns navy
// on hover/press; the quiet one is the surface grey with navy text and, for
// navigation, a thin circled arrow on the right. Flat: no gradient, hairline
// or shadow. Any Label passed in renders title-only so the old leading arrows
// disappear without touching call sites.
enum CogniPillSize { case regular, compact }

private struct LabButtonChrome: ViewModifier {
    var size: CogniPillSize
    var fill: Color
    var text: Color
    var pressed: Bool
    var enabled: Bool
    var trailingArrow: Bool

    func body(content: Content) -> some View {
        HStack(spacing: 8) {
            content.labelStyle(.titleOnly)
            if trailingArrow {
                Image(systemName: "arrow.right.circle")
                    .font(.system(size: size == .regular ? 15 : 13, weight: .light))
            }
        }
        .font(.system(size: size == .regular ? 16 : 14, weight: .medium))
        .kerning(0.16)
        .lineLimit(1)
        .foregroundStyle(text)
        .padding(.horizontal, size == .regular ? 22 : 14)
        .frame(minHeight: size == .regular ? 44 : 36)
        .background(fill, in: .rect(cornerRadius: 10, style: .continuous))
        .contentShape(.rect(cornerRadius: 10, style: .continuous))
        .opacity(enabled ? 1 : 0.4)
        .animation(.easeOut(duration: 0.18), value: pressed)
    }
}

struct CogniPillButtonStyle: ButtonStyle {
    var size: CogniPillSize = .regular
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .modifier(LabButtonChrome(size: size,
                                      fill: configuration.isPressed ? .cogniAccentDeep : .cogniAccent,
                                      text: .cogniOnAccent,
                                      pressed: configuration.isPressed,
                                      enabled: isEnabled,
                                      trailingArrow: false))
    }
}

struct CogniQuietButtonStyle: ButtonStyle {
    var size: CogniPillSize = .regular
    var arrow = false
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .modifier(LabButtonChrome(size: size,
                                      fill: configuration.isPressed ? .cogniLine : .cogniRaised,
                                      text: .cogniInkStrong,
                                      pressed: configuration.isPressed,
                                      enabled: isEnabled,
                                      trailingArrow: arrow))
    }
}

extension ButtonStyle where Self == CogniPillButtonStyle {
    static var cogniPill: CogniPillButtonStyle { CogniPillButtonStyle() }
    static func cogniPill(_ size: CogniPillSize) -> CogniPillButtonStyle { CogniPillButtonStyle(size: size) }
}

extension ButtonStyle where Self == CogniQuietButtonStyle {
    static var cogniQuiet: CogniQuietButtonStyle { CogniQuietButtonStyle() }
    static func cogniQuiet(_ size: CogniPillSize, arrow: Bool = false) -> CogniQuietButtonStyle {
        CogniQuietButtonStyle(size: size, arrow: arrow)
    }
}

// A filter chip like the site's category row: surface grey, filled slate
// when picked. 32pt tall, 8pt corners (kled's chip).
struct ChipButtonStyle: ButtonStyle {
    var selected: Bool

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 14, weight: .medium))
            .lineLimit(1)
            .padding(.horizontal, 12)
            .frame(height: 32)
            .foregroundStyle(selected ? Color.cogniOnAccent : Color.cogniMuted)
            .background(selected ? Color.cogniAccent : configuration.isPressed ? Color.cogniRaised : Color.cogniCard,
                        in: .rect(cornerRadius: 8, style: .continuous))
            .contentShape(.rect(cornerRadius: 8, style: .continuous))
            .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// The brain-age placeholder: blurred digits that each roll on their own,
/// loosely, like a reel settling (owner, 2026-12-19: "individual animations
/// but just clean and smooth", then "now its too robotic"). Each digit waits
/// an uneven time, then glides one to three places, easing in and out with no
/// overshoot, so it stops dead on the digit (2026-12-23: the ease-out-back
/// settle read as digits "weirdly falling in place"). The waits and spins come from a
/// fixed pseudo-random schedule per digit, so the motion is irregular but the
/// same on every screen. Soft top and bottom edges. Drawn frame by frame from
/// the clock, so no SwiftUI animation transaction can leak into the layout.
/// (Tried and dropped the same day: a stepped crossfade, constant-speed
/// odometer columns, a crossfade morph, a whole-number reel, evenly timed
/// per-digit steps.)
struct RollingDigits: View {
    var size: CGFloat
    var blur: CGFloat = 7
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private struct Move {
        let rest: Double     // seconds still before moving
        let slide: Double    // seconds moving
        let travel: Int      // places rolled
    }

    private struct Reel {
        let digits: [Int]
        let moves: [Move]
        let delay: Double
        let cycle: Double    // seconds for all moves
        let cycleTravel: Int // places for all moves

        init(digits: [Int], seed: UInt64, rest: ClosedRange<Double>, travels: [Int], delay: Double) {
            var x = seed
            func next() -> Double {             // LCG, fixed so every screen matches
                x = x &* 6364136223846793005 &+ 1442695040888963407
                return Double(x >> 11) / Double(1 << 53)
            }
            var list: [Move] = []
            for _ in 0..<24 {
                let travel = travels[Int(next() * Double(travels.count))]
                let wait = rest.lowerBound + next() * (rest.upperBound - rest.lowerBound)
                list.append(Move(rest: wait, slide: 0.42 + 0.13 * Double(travel), travel: travel))
            }
            self.digits = digits
            self.moves = list
            self.delay = delay
            self.cycle = list.reduce(0) { $0 + $1.rest + $1.slide }
            self.cycleTravel = list.reduce(0) { $0 + $1.travel }
        }

        /// Rolled position (in places) at time t.
        func position(at t: Double) -> Double {
            let shifted = t + delay
            let loops = (shifted / cycle).rounded(.down)
            var into = shifted - loops * cycle
            var pos = loops * Double(cycleTravel)
            for m in moves {
                if into < m.rest { return pos }
                into -= m.rest
                if into < m.slide {
                    return pos + Double(m.travel) * RollingDigits.glide(into / m.slide)
                }
                into -= m.slide
                pos += Double(m.travel)
            }
            return pos
        }
    }

    // Tens 2-5 and ones 0-9 keep the teaser between 20 and 59. Single places
    // are weighted by repeating them in `travels`.
    private static let reels = [
        Reel(digits: [2, 3, 4, 5], seed: 0x5EED_0001, rest: 1.3...3.4, travels: [1, 1, 1, 2], delay: 0.7),
        Reel(digits: Array(0...9), seed: 0x5EED_0002, rest: 0.35...1.5, travels: [1, 1, 1, 2, 2, 3], delay: 0),
    ]

    /// Soft start, soft stop, never past the target (smootherstep).
    static func glide(_ p: Double) -> Double {
        p * p * p * (p * (p * 6 - 15) + 10)
    }

    var body: some View {
        Group {
            if reduceMotion {
                Text(verbatim: "27")
            } else {
                TimelineView(.animation) { context in
                    let t = context.date.timeIntervalSinceReferenceDate
                    HStack(spacing: 0) {
                        ForEach(0..<Self.reels.count, id: \.self) { k in
                            column(Self.reels[k], at: t)
                        }
                    }
                }
            }
        }
        .font(.system(size: size, weight: .light).monospacedDigit())
        .foregroundStyle(.ink)
        .blur(radius: blur)
        .accessibilityHidden(true)
    }

    private func column(_ reel: Reel, at t: Double) -> some View {
        let h = size
        let pos = reel.position(at: t)
        let base = pos.rounded(.down)
        let frac = pos - base
        let n = reel.digits.count
        let i = ((Int(base) % n) + n) % n
        return VStack(spacing: 0) {
            Text(verbatim: "\(reel.digits[i])").frame(height: h)
            Text(verbatim: "\(reel.digits[(i + 1) % n])").frame(height: h)
        }
        .offset(y: -h * frac)
        .frame(height: h, alignment: .top)
        .clipped()
        .mask {
            LinearGradient(stops: [.init(color: .clear, location: 0),
                                   .init(color: .black, location: 0.2),
                                   .init(color: .black, location: 0.8),
                                   .init(color: .clear, location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
    }
}
