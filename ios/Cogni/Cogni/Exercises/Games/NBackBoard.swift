import SwiftUI

// The in-play N-Back surface, drawn to the site's layout (styles.css
// .grid-board / .grid-cell / .shape-* / .response-grid, luxe.css's one-row
// circles): a 3×3 board of bordered squares with a faint mark in the centre,
// the cue lighting one square, and one round match button per active cue.

enum NBackPalette {
    nonisolated private static func dynamic(_ light: (Int, Int, Int), _ dark: (Int, Int, Int)) -> Color {
        func ui(_ c: (Int, Int, Int)) -> UIColor {
            UIColor(red: CGFloat(c.0) / 255, green: CGFloat(c.1) / 255, blue: CGFloat(c.2) / 255, alpha: 1)
        }
        return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? ui(dark) : ui(light) })
    }

    // The site's --success / --error. Light uses them solid so white text
    // reads; dark mixes them 45% into the surface, like color-mix() there.
    static let hit = dynamic((47, 110, 69), (96, 108, 103))
    static let miss = dynamic((168, 70, 59), (111, 89, 90))

    /// "#ff4d6d" → Color.
    static func hex(_ value: String) -> Color {
        let digits = value.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        guard digits.count == 6, let rgb = UInt32(digits, radix: 16) else { return .cogniInk }
        return Color(red: Double((rgb >> 16) & 0xFF) / 255,
                     green: Double((rgb >> 8) & 0xFF) / 255,
                     blue: Double(rgb & 0xFF) / 255)
    }
}

// MARK: - Board

struct NBackBoard: View {
    /// The cue on screen; nil between cues.
    let trial: NBackTrial?
    let active: Set<NBackModality>
    let side: CGFloat

    private let gap: CGFloat = 10

    var body: some View {
        let cell = (side - gap * 2) / 3
        Grid(horizontalSpacing: gap, verticalSpacing: gap) {
            ForEach(0..<3, id: \.self) { row in
                GridRow {
                    ForEach(0..<3, id: \.self) { col in
                        let index = row * 3 + col
                        NBackCell(isCenter: index == 4, lit: lit(index), side: cell)
                    }
                }
            }
        }
        .frame(width: side, height: side)
        .accessibilityElement()
        .accessibilityLabel("Cue grid")
    }

    /// showCues: the cue sits at its position, or in the centre when position
    /// isn't trained. Color and shape draw a shape (a circle when only color
    /// is on, ink when only shape is on); with neither, the square fills.
    private func lit(_ index: Int) -> NBackCell.Lit? {
        guard let trial else { return nil }
        let position = active.contains(.position) ? Int(trial.cue(.position)) ?? 4 : 4
        guard position == index else { return nil }
        let usesColor = active.contains(.color)
        let usesShape = active.contains(.shape)
        guard usesColor || usesShape else { return .solid }
        return .shape(kind: usesShape ? trial.cue(.shape) : "circle",
                      color: usesColor ? NBackPalette.hex(trial.cue(.color)) : .cogniInk)
    }
}

private struct NBackCell: View {
    enum Lit {
        case solid
        case shape(kind: String, color: Color)
    }

    let isCenter: Bool
    let lit: Lit?
    let side: CGFloat

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 8, style: .continuous)
        ZStack {
            shape.fill(fill)
            shape.strokeBorder(border, lineWidth: 1)
            if case .shape(let kind, let color) = lit {
                NBackGlyph(kind: kind, color: color, size: min(side * 0.56, 64))
            }
            if isCenter, lit == nil {
                Image(systemName: "brain")
                    .font(.system(size: side * 0.34, weight: .light))
                    .foregroundStyle(Color.cogniInk.opacity(0.16))
            }
        }
        .frame(width: side, height: side)
    }

    private var fill: Color {
        switch lit {
        case .none: .cogniCard
        case .solid: .cogniInk
        case .shape: .cogniRaised
        }
    }

    private var border: Color {
        if case .solid = lit { return .cogniInk }
        return .cogniLine
    }
}

/// The shape cues (shapesBasic). The site's CSS later flattens the cross's
/// corners into a plain square, which made cross and square identical; here
/// the cross is a real plus so all six stay distinct.
struct NBackGlyph: View {
    let kind: String
    let color: Color
    let size: CGFloat

    var body: some View {
        Group {
            switch kind {
            case "circle": Circle().fill(color)
            case "triangle": NBackTriangle().fill(color)
            case "diamond":
                Rectangle().fill(color)
                    .rotationEffect(.degrees(45))
                    .scaleEffect(0.78)
            case "cross": NBackCross().fill(color)
            case "ring": Circle().strokeBorder(color, lineWidth: max(5, size * 0.15))
            default: Rectangle().fill(color)
            }
        }
        .frame(width: size, height: size)
    }
}

/// clip-path: polygon(50% 5%, 96% 92%, 4% 92%).
private struct NBackTriangle: Shape {
    func path(in rect: CGRect) -> Path {
        Path { p in
            p.move(to: CGPoint(x: rect.minX + rect.width * 0.5, y: rect.minY + rect.height * 0.05))
            p.addLine(to: CGPoint(x: rect.minX + rect.width * 0.96, y: rect.minY + rect.height * 0.92))
            p.addLine(to: CGPoint(x: rect.minX + rect.width * 0.04, y: rect.minY + rect.height * 0.92))
            p.closeSubpath()
        }
    }
}

private struct NBackCross: Shape {
    func path(in rect: CGRect) -> Path {
        let arm = rect.width * 0.34
        var path = Path()
        path.addRect(CGRect(x: rect.midX - arm / 2, y: rect.minY, width: arm, height: rect.height))
        path.addRect(CGRect(x: rect.minX, y: rect.midY - arm / 2, width: rect.width, height: arm))
        return path
    }
}

// MARK: - Match buttons

enum NBackMark: Equatable {
    case correct, wrong
}

struct NBackMatchButton: View {
    let modality: NBackModality
    let mark: NBackMark?
    let flashing: Bool
    let diameter: CGFloat
    let enabled: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(modality.name)
        }
        .buttonStyle(NBackCircleStyle(mark: mark, flashing: flashing, diameter: diameter, enabled: enabled))
        .disabled(!enabled)
        .accessibilityLabel("\(modality.name) match")
    }
}

/// .response-grid button: a round button with a hairline; it dips on press
/// and turns green or red when right/wrong is shown.
private struct NBackCircleStyle: ButtonStyle {
    let mark: NBackMark?
    let flashing: Bool
    let diameter: CGFloat
    let enabled: Bool

    func makeBody(configuration: Configuration) -> some View {
        let pressed = configuration.isPressed || flashing
        configuration.label
            .font(.system(size: diameter < 90 ? 15 : 17, weight: .medium))
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .padding(.horizontal, 6)
            .foregroundStyle(mark == nil ? Color.cogniInk : .white)
            .frame(width: diameter, height: diameter)
            .background(Circle().fill(fill(pressed: pressed)))
            .overlay(Circle().strokeBorder(border(pressed: pressed), lineWidth: 1))
            .contentShape(Circle())
            .scaleEffect(pressed ? 0.95 : 1)
            .opacity(enabled ? 1 : 0.45)
            .animation(.easeOut(duration: 0.12), value: pressed)
            .animation(.easeOut(duration: 0.12), value: mark)
    }

    private func fill(pressed: Bool) -> Color {
        switch mark {
        case .correct: NBackPalette.hit
        case .wrong: NBackPalette.miss
        case nil: pressed ? .cogniRaised : .cogniCard
        }
    }

    private func border(pressed: Bool) -> Color {
        switch mark {
        case .correct: NBackPalette.hit
        case .wrong: NBackPalette.miss
        case nil: pressed ? .cogniInk : .cogniLine
        }
    }
}
