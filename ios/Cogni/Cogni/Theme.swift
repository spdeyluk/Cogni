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

// MARK: - Dot matrix
//
// Kled's hero texture: a field of tiny squares on a tight grid whose density
// drifts like a halftone map, fading out before the content. Drawn once in a
// Canvas; deterministic, cheap, decorative only.
struct DotMatrix: View {
    var pitch: CGFloat = 6
    var dot: CGFloat = 2
    var seed: UInt64 = 7

    var body: some View {
        Canvas { context, size in
            let cols = Int(size.width / pitch) + 1
            let rows = Int(size.height / pitch) + 1
            for row in 0..<rows {
                for col in 0..<cols {
                    let x = CGFloat(col) * pitch
                    let y = CGFloat(row) * pitch
                    // Two octaves of value noise, mapped to an alpha.
                    let n = DotMatrix.noise(Double(col) / 9, Double(row) / 9, seed) * 0.65
                        + DotMatrix.noise(Double(col) / 3.5, Double(row) / 3.5, seed &+ 99) * 0.35
                    let a = max(0, (n - 0.42) * 1.9)
                    if a <= 0.02 { continue }
                    let rect = CGRect(x: x, y: y, width: dot, height: dot)
                    context.fill(Path(rect), with: .color(Color.labGhost.opacity(min(0.5, a * 0.7))))
                }
            }
        }
        .mask {
            LinearGradient(stops: [.init(color: .black, location: 0),
                                   .init(color: .black, location: 0.55),
                                   .init(color: .clear, location: 1)],
                           startPoint: .top, endPoint: .bottom)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private static func hash(_ x: Int, _ y: Int, _ seed: UInt64) -> Double {
        var h = seed &* 0x9E3779B97F4A7C15
        h ^= UInt64(bitPattern: Int64(x)) &* 0xBF58476D1CE4E5B9
        h ^= UInt64(bitPattern: Int64(y)) &* 0x94D049BB133111EB
        h ^= h >> 31
        h &*= 0xD6E8FEB86659FD93
        h ^= h >> 32
        return Double(h % 10_000) / 10_000
    }

    private static func noise(_ x: Double, _ y: Double, _ seed: UInt64) -> Double {
        let x0 = Int(floor(x)), y0 = Int(floor(y))
        let fx = x - Double(x0), fy = y - Double(y0)
        let sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
        let a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed)
        let c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed)
        let top = a + (b - a) * sx
        let bottom = c + (d - c) * sx
        return top + (bottom - top) * sy
    }
}
