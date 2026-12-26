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
    nonisolated private static let glowRingLight = [(214, 217, 224), (170, 178, 200), (110, 122, 153),
                                                    (52, 62, 92), (124, 108, 214), (176, 170, 214)]
    nonisolated private static let glowRingDark = [(50, 53, 60), (86, 96, 121), (163, 174, 203),
                                                   (239, 240, 243), (184, 174, 232), (94, 88, 128)]
    nonisolated static var glowRing: [Color] {
        zip(glowRingLight, glowRingDark).map { l, d in dynamic(light: ui(l.0, l.1, l.2), dark: ui(d.0, d.1, d.2)) }
    }
    /// The ring's stops for one appearance, whatever the app's: the light on
    /// a surface that is light in the dark app (the white button) and back.
    nonisolated static func glowRing(dark: Bool) -> [Color] {
        (dark ? glowRingDark : glowRingLight).map { rgb($0.0, $0.1, $0.2) }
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

// One line of chips that scrolls sideways (owner, 2026-12-26: "instead of
// this stacking, have it scroll"). A plain sideways row twice "didn't feel
// scrollable", so the row says so itself: it runs off the screen's edge, the
// chips fade out there, and while there is more an arrow sits on the fade;
// tapping it moves the row on.
struct ChipRow<Content: View>: View {
    var spacing: CGFloat = 6
    /// The page's side margin; the row runs through it to the screen's edges.
    var margin: CGFloat = 16
    @ViewBuilder var content: Content

    @State private var position = ScrollPosition(edge: .leading)
    @State private var offset: CGFloat = 0
    @State private var reach: CGFloat = 0
    @State private var width: CGFloat = 0

    var body: some View {
        let more = offset < reach - 4
        let back = offset > 4
        ScrollView(.horizontal) {
            HStack(spacing: spacing) { content }
                .padding(.horizontal, margin)
        }
        .scrollIndicators(.hidden)
        .scrollPosition($position)
        .onScrollGeometryChange(for: [CGFloat].self) { g in
            [(g.contentOffset.x / 6).rounded() * 6,
             max(0, g.contentSize.width - g.containerSize.width),
             g.containerSize.width]
        } action: { _, now in
            offset = now[0]
            reach = now[1]
            width = now[2]
        }
        .mask {
            HStack(spacing: 0) {
                LinearGradient(colors: [.black.opacity(back ? 0 : 1), .black], startPoint: .leading, endPoint: .trailing)
                    .frame(width: 28)
                Color.black
                // Gone well before the edge, so the arrow stands on clear ground.
                LinearGradient(stops: [.init(color: .black, location: 0),
                                       .init(color: .black.opacity(more ? 0 : 1), location: 0.55),
                                       .init(color: .black.opacity(more ? 0 : 1), location: 1)],
                               startPoint: .leading, endPoint: .trailing)
                    .frame(width: 92)
            }
        }
        .overlay(alignment: .trailing) {
            Button {
                withAnimation(.snappy(duration: 0.35)) { position.scrollTo(x: min(reach, offset + width * 0.6)) }
            } label: {
                Image(systemName: "chevron.right")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(.ink)
                    .frame(width: 44, height: 34, alignment: .trailing)
                    .padding(.trailing, margin)
                    .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .opacity(more ? 1 : 0)
            .allowsHitTesting(more)
            .accessibilityLabel("More")
        }
        .animation(.easeOut(duration: 0.2), value: more)
        .animation(.easeOut(duration: 0.2), value: back)
        .padding(.horizontal, -margin)
    }
}

// Gives its one child at least `minHeight` and proposes that height to it, so
// a page inside a scroll view can fill the screen and let its flexible parts
// take the spare room. (`.frame(minHeight:)` there makes the frame taller but
// leaves the child at its ideal height.) Taller content keeps its own height.
struct MinHeightLayout: Layout {
    var minHeight: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let child = subviews.first else { return .zero }
        let ideal = child.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil))
        return CGSize(width: proposal.width ?? ideal.width, height: max(ideal.height, minHeight))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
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

    // Was kled's mono-caps tag. The app has no all-caps labels since
    // 2026-12-23 (owner's Less UI rules, app only): a small plain label.
    var body: some View {
        Text(text)
            .font(.footnote.weight(.medium))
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
        Text(text)
            .font(.caption.weight(.medium))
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

// The measurement's own button (owner, 2026-12-26: "the gradient effect going
// around the boxes, add something of that style in this button", then "i
// meant like a gradient feel type of thing"). The fill is one smooth gradient
// in the ring's colours, cool blue to lavender with a light middle that
// slides slowly from side to side; a faint halo of the same light travels
// round the edge behind it. One 6 s cycle, like the card's ring; still under
// Reduce Motion. Only for the measurement's main action.
struct CogniGlowPillButtonStyle: ButtonStyle {
    var height: CGFloat = 44
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var scheme

    private static let period = 6.0

    // Light fill for the dark app, slate fill for the light one; the label
    // sits on all of them with plenty of contrast.
    private static func tints(dark: Bool) -> (base: Color, warm: Color, cool: Color) {
        dark ? (Color(red: 0.937, green: 0.941, blue: 0.953),
                Color(red: 0.776, green: 0.741, blue: 0.965),
                Color(red: 0.667, green: 0.741, blue: 0.929))
             : (Color(red: 0.314, green: 0.361, blue: 0.478),
                Color(red: 0.420, green: 0.376, blue: 0.640),
                Color(red: 0.235, green: 0.318, blue: 0.520))
    }

    // One smooth sweep from the cool tint to the warm one, light in the
    // middle; the light spot slides a little left and right. (A mesh of
    // drifting patches read as "too cloudy", owner 2026-12-26.)
    private static func fill(turn: Double, dark: Bool) -> LinearGradient {
        let t = tints(dark: dark)
        let middle = 0.5 + 0.16 * sin(turn * 2 * .pi)
        return LinearGradient(stops: [.init(color: t.cool, location: 0),
                                      .init(color: t.base, location: middle),
                                      .init(color: t.warm, location: 1)],
                              startPoint: .leading, endPoint: .trailing)
    }

    func makeBody(configuration: Configuration) -> some View {
        let dark = scheme == .dark
        let shape = RoundedRectangle(cornerRadius: 10, style: .continuous)
        configuration.label
            .labelStyle(.titleOnly)
            .font(.system(size: 16, weight: .medium))
            .kerning(0.16)
            .lineLimit(1)
            .foregroundStyle(Color.cogniOnAccent)
            .padding(.horizontal, 22)
            .frame(minHeight: height)
            .background {
                TimelineView(.animation(minimumInterval: 1.0 / 30, paused: reduceMotion)) { context in
                    let turn = reduceMotion ? 0.9
                        : context.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: Self.period) / Self.period
                    ZStack {
                        // The halo shows outside the fill, on the card.
                        GlowComet(turn: turn, colors: Color.glowRing(dark: dark), lineWidth: 6, cornerRadius: 10)
                            .padding(-2)
                            .blur(radius: 7)
                            .opacity(dark ? 0.7 : 0.45)
                        shape.fill(Self.fill(turn: turn, dark: dark))
                        shape.fill(Color.black.opacity(configuration.isPressed ? 0.12 : 0))
                    }
                }
            }
            .contentShape(shape)
            .opacity(isEnabled ? 1 : 0.4)
            .animation(.easeOut(duration: 0.18), value: configuration.isPressed)
    }
}

/// A streak of light along the edge of a rounded rectangle: the ring's
/// colours laid head to tail over part of the perimeter, fading out at both
/// ends. Drawn along the path, so it moves at one speed on a long thin shape
/// (a conic gradient would flash the whole top edge at once).
private struct GlowComet: View {
    /// Where the head is, 0...1 round the edge.
    var turn: Double
    /// The ring's six stops; the first is the unlit hairline and is not drawn.
    var colors: [Color]
    var lineWidth: CGFloat
    var cornerRadius: CGFloat

    private static let length = 0.62      // share of the edge the light covers
    private static let steps = 40
    // Tail to head, placed as on the ring's conic gradient.
    private static let places: [Double] = [0, 0.23, 0.44, 0.60, 0.73, 0.885, 1]
    private static let alphas: [Double] = [0, 0.55, 0.9, 1, 0.9, 0.5, 0]

    var body: some View {
        Canvas { context, size in
            let rect = CGRect(origin: .zero, size: size).insetBy(dx: lineWidth / 2, dy: lineWidth / 2)
            guard rect.width > 0, rect.height > 0 else { return }
            let path = Path(roundedRect: rect, cornerRadius: max(0, cornerRadius - lineWidth / 2), style: .continuous)
            let stops = [colors[1], colors[1], colors[2], colors[3], colors[4], colors[5], colors[5]]
            let style = StrokeStyle(lineWidth: lineWidth, lineCap: .butt)
            // The pieces meet end to end. Added together in their own layer,
            // the half-covered pixels at each join sum to one clean line
            // (drawn over each other they left a tick at every join).
            context.drawLayer { layer in
                layer.blendMode = .plusLighter
                for i in 0..<Self.steps {
                    let f = (Double(i) + 0.5) / Double(Self.steps)
                    let k = Self.places.lastIndex { $0 <= f } ?? 0
                    let j = min(k + 1, stops.count - 1)
                    let t = j == k ? 0 : (f - Self.places[k]) / (Self.places[j] - Self.places[k])
                    let color = stops[k].mix(with: stops[j], by: t)
                        .opacity(Self.alphas[k] + (Self.alphas[j] - Self.alphas[k]) * t)
                    let from = turn - Self.length * (1 - Double(i) / Double(Self.steps))
                    let start = from - from.rounded(.down)
                    let end = start + Self.length / Double(Self.steps)
                    if end <= 1 {
                        layer.stroke(path.trimmedPath(from: start, to: end), with: .color(color), style: style)
                    } else {
                        layer.stroke(path.trimmedPath(from: start, to: 1), with: .color(color), style: style)
                        layer.stroke(path.trimmedPath(from: 0, to: end - 1), with: .color(color), style: style)
                    }
                }
            }
        }
        .allowsHitTesting(false)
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

extension ButtonStyle where Self == CogniGlowPillButtonStyle {
    static var cogniGlowPill: CogniGlowPillButtonStyle { CogniGlowPillButtonStyle() }
    static func cogniGlowPill(height: CGFloat) -> CogniGlowPillButtonStyle { CogniGlowPillButtonStyle(height: height) }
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

/// The brain-age placeholder: blurred digits that each roll on their own
/// (owner, 2026-12-19: "individual animations but just clean and smooth").
/// The motion is the site's reel (lab.css bm-roll): one place at a time, a
/// slow move of about a second on its ease-in-out curve, then a short hold.
/// What differs from the site is that the two digits keep their own time:
/// the ones turn steadily, the tens less often, and every hold and move is a
/// little different, from a fixed pseudo-random schedule per digit so every
/// screen matches. The digits are in a shuffled order so it never counts up.
/// Soft top and bottom edges. Drawn frame by frame from the clock, so no
/// SwiftUI animation transaction can leak into the layout.
/// Tried and dropped: a stepped crossfade, constant-speed odometer columns,
/// a crossfade morph, a whole-number reel, evenly timed per-digit steps
/// ("too robotic"), quick spins of 1-5 places that overshot ("weirdly fall in
/// place"), the same without overshoot ("still too stiff": short fast moves
/// between long rests).
struct RollingDigits: View {
    var size: CGFloat
    var blur: CGFloat = 7
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private struct Move {
        let rest: Double     // seconds still before moving
        let slide: Double    // seconds moving one place
    }

    private struct Reel {
        let digits: [Int]
        let moves: [Move]
        let delay: Double
        let cycle: Double    // seconds for all moves

        init(digits: [Int], seed: UInt64, rest: ClosedRange<Double>, slide: ClosedRange<Double>, delay: Double) {
            var x = seed
            func next() -> Double {             // LCG, fixed so every screen matches
                x = x &* 6364136223846793005 &+ 1442695040888963407
                return Double(x >> 11) / Double(1 << 53)
            }
            var list: [Move] = []
            for _ in 0..<(digits.count * 3) {   // a whole number of turns, so it loops cleanly
                list.append(Move(rest: rest.lowerBound + next() * (rest.upperBound - rest.lowerBound),
                                 slide: slide.lowerBound + next() * (slide.upperBound - slide.lowerBound)))
            }
            self.digits = digits
            self.moves = list
            self.delay = delay
            self.cycle = list.reduce(0) { $0 + $1.rest + $1.slide }
        }

        /// Rolled position (in places) at time t.
        func position(at t: Double) -> Double {
            let shifted = t + delay
            let loops = (shifted / cycle).rounded(.down)
            var into = shifted - loops * cycle
            var pos = loops * Double(moves.count)
            for m in moves {
                if into < m.rest { return pos }
                into -= m.rest
                if into < m.slide { return pos + RollingDigits.ease(into / m.slide) }
                into -= m.slide
                pos += 1
            }
            return pos
        }
    }

    // Tens 2-5 and ones 0-9 keep the teaser between 20 and 59. The site holds
    // 0.42 s and moves for 0.98 s; the ranges sit around those.
    private static let reels = [
        Reel(digits: [2, 4, 3, 5], seed: 0x5EED_0001, rest: 1.1...2.6, slide: 1.1...1.35, delay: 0.9),
        Reel(digits: [7, 1, 9, 4, 6, 2, 8, 3, 0, 5], seed: 0x5EED_0002, rest: 0.3...0.8, slide: 0.9...1.1, delay: 0),
    ]

    /// The site's curve, cubic-bezier(0.45, 0, 0.55, 1): a gentle ease in and
    /// out. Solved for the curve parameter by Newton's method, then read off y.
    static func ease(_ p: Double) -> Double {
        let x1 = 0.45, x2 = 0.55, y1 = 0.0, y2 = 1.0
        func bez(_ u: Double, _ a: Double, _ b: Double) -> Double {
            let v = 1 - u
            return 3 * v * v * u * a + 3 * v * u * u * b + u * u * u
        }
        var u = p
        for _ in 0..<5 {
            let v = 1 - u
            let dx = 3 * v * v * x1 + 6 * v * u * (x2 - x1) + 3 * u * u * (1 - x2)
            guard abs(dx) > 1e-6 else { break }
            u -= (bez(u, x1, x2) - p) / dx
        }
        return bez(min(max(u, 0), 1), y1, y2)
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
