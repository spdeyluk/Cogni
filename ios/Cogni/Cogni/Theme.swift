import SwiftUI

// The website's tokens, translated. One accent (the "View breakdown" teal),
// system semantic colours for everything else so Dark Mode and Increase
// Contrast come for free.
extension Color {
    nonisolated static let cogniTeal = Color(red: 15 / 255, green: 155 / 255, blue: 142 / 255)      // #0f9b8e
    nonisolated static let cogniTeal2 = Color(red: 25 / 255, green: 179 / 255, blue: 162 / 255)     // #19b3a2
    nonisolated static let cogniTealLip = Color(red: 11 / 255, green: 119 / 255, blue: 109 / 255)   // #0b776d
}

extension LinearGradient {
    nonisolated static var cogniTeal: LinearGradient {
        LinearGradient(colors: [.cogniTeal2, .cogniTeal], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

// Surfaces. Light is the system grouped palette; dark is the site's dark
// theme (luxe.css): --bg #141416, --surface #1b1b1e, --surface-2 #232327,
// a dark grey rather than iOS's pure black.
extension Color {
    nonisolated private static func dynamic(dark: (CGFloat, CGFloat, CGFloat), light: UIColor) -> Color {
        Color(uiColor: UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: dark.0 / 255, green: dark.1 / 255, blue: dark.2 / 255, alpha: 1)
                : light
        })
    }

    nonisolated static var cogniScreen: Color { dynamic(dark: (0x14, 0x14, 0x16), light: .systemGroupedBackground) }
    nonisolated static var cogniCard: Color { dynamic(dark: (0x1b, 0x1b, 0x1e), light: .secondarySystemGroupedBackground) }
    nonisolated static var cogniRaised: Color { dynamic(dark: (0x23, 0x23, 0x27), light: .tertiarySystemGroupedBackground) }
}

extension ShapeStyle where Self == Color {
    static var screen: Color { .cogniScreen }
    static var card: Color { .cogniCard }
    static var raised: Color { .cogniRaised }
}

// A website card: white surface, 22pt continuous corners, one hairline.
struct CogniCard: ViewModifier {
    var padding: CGFloat

    func body(content: Content) -> some View {
        content
            .padding(padding)
            .background(.card, in: .rect(cornerRadius: 22, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .strokeBorder(.primary.opacity(0.07), lineWidth: 1)
            }
    }
}

extension View {
    func cogniCard(padding: CGFloat = 18) -> some View {
        modifier(CogniCard(padding: padding))
    }
}

// Small uppercase label above a card title ("WEEK 1 OF 4 · STEP 2 OF 20").
struct Eyebrow: View {
    let text: String
    var tint: Color = .secondary

    init(_ text: String, tint: Color = .secondary) {
        self.text = text
        self.tint = tint
    }

    var body: some View {
        Text(text.uppercased())
            .font(.caption2.weight(.semibold))
            .kerning(1.1)
            .foregroundStyle(tint)
    }
}

// The site's pills: charcoal outline by default, teal filled for the signature action.
struct Pill: View {
    let text: String
    var tint: Color = .primary
    var filled = false

    init(_ text: String, tint: Color = .primary, filled: Bool = false) {
        self.text = text
        self.tint = tint
        self.filled = filled
    }

    var body: some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(filled ? AnyShapeStyle(tint) : AnyShapeStyle(tint.opacity(0.10)), in: Capsule())
            .foregroundStyle(filled ? .white : tint)
    }
}

// The teal orb that fronts the due-test card and the plan's current stop.
struct TealOrb: View {
    let symbol: String
    var size: CGFloat = 46

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.46, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(LinearGradient.cogniTeal, in: Circle())
            .shadow(color: Color.cogniTeal.opacity(0.35), radius: 10, y: 6)
    }
}

extension Date {
    var monthName: String { formatted(.dateTime.month(.wide)) }
    var shortDay: String { formatted(.dateTime.day().month(.abbreviated)) }
}

// MARK: - The website's pill buttons

// Measured from iq.css (.mdash-pillar-view / .home-cta.is-special / .iq-accent-pill):
// 135° teal gradient at ~90%, 1px teal hairline, an inset top highlight, two
// soft teal shadows, white semibold text with a leading arrow, 0.97 on press.
extension Color {
    nonisolated static let cogniTealDeep = Color(red: 15 / 255, green: 118 / 255, blue: 110 / 255)    // rgb(15,118,110)
    nonisolated static let cogniTealBright = Color(red: 20 / 255, green: 184 / 255, blue: 166 / 255)  // rgb(20,184,166)
}

extension LinearGradient {
    nonisolated static var cogniPill: LinearGradient {
        LinearGradient(colors: [Color.cogniTealDeep.opacity(0.92), Color.cogniTealBright.opacity(0.88)],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

enum CogniPillSize { case regular, compact }

struct CogniPillButtonStyle: ButtonStyle {
    var size: CogniPillSize = .regular
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: size == .regular ? 15 : 13, weight: .semibold))
            .lineLimit(1)
            .foregroundStyle(.white)
            .padding(.horizontal, size == .regular ? 18 : 14)
            .padding(.vertical, size == .regular ? 13 : 9)
            .frame(minHeight: size == .regular ? 46 : 34)
            .background(LinearGradient.cogniPill, in: Capsule())
            .overlay { Capsule().strokeBorder(Color.cogniTealBright.opacity(0.35), lineWidth: 1) }
            .overlay {
                Capsule().strokeBorder(
                    LinearGradient(colors: [.white.opacity(0.28), .clear], startPoint: .top, endPoint: .center),
                    lineWidth: 1)
            }
            .shadow(color: Color.cogniTealDeep.opacity(0.28), radius: 16, y: 8)
            .shadow(color: Color.cogniTealDeep.opacity(0.18), radius: 4, y: 2)
            .contentShape(Capsule())
            .opacity(isEnabled ? 1 : 0.45)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.2), value: configuration.isPressed)
    }
}

// The quiet partner: card fill, one hairline, primary text. For "Retake", "Practice".
struct CogniQuietButtonStyle: ButtonStyle {
    var size: CogniPillSize = .regular
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: size == .regular ? 15 : 13, weight: .semibold))
            .lineLimit(1)
            .foregroundStyle(.primary)
            .padding(.horizontal, size == .regular ? 18 : 14)
            .padding(.vertical, size == .regular ? 13 : 9)
            .frame(minHeight: size == .regular ? 46 : 34)
            .background(.card, in: Capsule())
            .overlay { Capsule().strokeBorder(.primary.opacity(0.12), lineWidth: 1) }
            .contentShape(Capsule())
            .opacity(!isEnabled ? 0.45 : configuration.isPressed ? 0.7 : 1)
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.easeOut(duration: 0.2), value: configuration.isPressed)
    }
}

extension ButtonStyle where Self == CogniPillButtonStyle {
    static var cogniPill: CogniPillButtonStyle { CogniPillButtonStyle() }
    static func cogniPill(_ size: CogniPillSize) -> CogniPillButtonStyle { CogniPillButtonStyle(size: size) }
}

extension ButtonStyle where Self == CogniQuietButtonStyle {
    static var cogniQuiet: CogniQuietButtonStyle { CogniQuietButtonStyle() }
    static func cogniQuiet(_ size: CogniPillSize) -> CogniQuietButtonStyle { CogniQuietButtonStyle(size: size) }
}
