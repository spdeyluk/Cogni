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

extension ShapeStyle where Self == Color {
    static var screen: Color { Color(.systemGroupedBackground) }
    static var card: Color { Color(.secondarySystemGroupedBackground) }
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
