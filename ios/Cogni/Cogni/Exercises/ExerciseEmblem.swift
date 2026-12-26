import SwiftUI

// Exercise art (owner, 2026-12-26, pointing at a set of glossy medals: "these
// medals are so clean ... first we should design something clean for like the
// exercise banners and stuff"). Every exercise has an emblem: a soft-cornered
// token with a satin body, a paler rim and a raised white glyph. Drawn in
// code, so it is sharp at any size and needs no image files.
//
// It carries three facts, so none of it is decoration:
//   shape  = how far the exercise carries over (its tier):
//            hexagon "Most effective", diamond "Good carry-over", circle "Light work"
//   colour = its first category, the site's seven tag colours
//   glyph  = the exercise itself
struct ExerciseEmblem: View {
    let exercise: Exercise
    var size: CGFloat = 58

    var body: some View {
        Emblem(kind: EmblemKind(exercise.tier),
               color: CategoryPalette.color(exercise.domain),
               symbol: Self.glyphs[exercise.id] ?? exercise.symbol,
               size: size)
    }

    /// Bolder glyphs where the catalogue's symbol is too thin, too wide or
    /// already sits in its own circle.
    private static let glyphs = [
        "nback": "arrow.uturn.backward",
        "rrt": "point.3.filled.connected.trianglepath.dotted",
        "fallacy": "exclamationmark.bubble.fill",
    ]
}

/// The site's category colours (lab.css .lib-ic-*).
enum CategoryPalette {
    static func color(_ category: String) -> Color {
        switch category {
        case "Memory": Color(red: 0.486, green: 0.361, blue: 1)
        case "Focus": Color(red: 0.184, green: 0.486, blue: 0.965)
        case "Verbal": Color(red: 0.886, green: 0.286, blue: 0.541)
        case "Math": Color(red: 0.098, green: 0.663, blue: 0.455)
        case "Reasoning": Color(red: 0.357, green: 0.357, blue: 0.839)
        case "Spatial": Color(red: 0.055, green: 0.647, blue: 0.718)
        case "Speed": Color(red: 0.937, green: 0.353, blue: 0.298)
        default: Color(red: 0.42, green: 0.47, blue: 0.6)
        }
    }
}

enum EmblemKind {
    case hexagon, diamond, circle

    init(_ tier: ExerciseTier) {
        switch tier {
        case .strongest: self = .hexagon
        case .solid: self = .diamond
        case .light: self = .circle
        }
    }
}

/// The token itself: rim, satin body, bevel, glyph.
struct Emblem: View {
    let kind: EmblemKind
    let color: Color
    let symbol: String
    var size: CGFloat = 58

    var body: some View {
        let rim = size * 0.065
        let outline = EmblemOutline(kind: kind)
        ZStack {
            // Rim: the colour washed out, lighter where the light falls.
            outline.fill(LinearGradient(colors: [color.mix(with: .white, by: 0.62), color.mix(with: .white, by: 0.22)],
                                        startPoint: .top, endPoint: .bottom))
            // Body: deep at the top, milky toward the bottom, with a satin sheen.
            ZStack {
                outline.fill(LinearGradient(colors: [color.mix(with: .black, by: 0.08), color,
                                                     color.mix(with: .white, by: 0.40)],
                                            startPoint: .top, endPoint: .bottom))
                outline.fill(AngularGradient(stops: Self.sheen, center: UnitPoint(x: 0.5, y: 0.46)))
                    .blendMode(.plusLighter)
                outline.stroke(LinearGradient(colors: [.white.opacity(0.5), .white.opacity(0.04)],
                                              startPoint: .top, endPoint: .bottom),
                               lineWidth: max(1, size * 0.018))
            }
            .compositingGroup()
            .padding(rim)

            Image(systemName: symbol)
                .resizable()
                .scaledToFit()
                .fontWeight(.bold)
                .frame(width: size * 0.48, height: size * 0.44)
                .foregroundStyle(LinearGradient(colors: [.white, color.mix(with: .white, by: 0.80)],
                                                startPoint: .top, endPoint: .bottom))
                .shadow(color: color.mix(with: .black, by: 0.5).opacity(0.55), radius: size * 0.03, y: size * 0.03)
        }
        .frame(width: size, height: size)
        .shadow(color: .black.opacity(0.25), radius: size * 0.05, y: size * 0.035)
        .accessibilityHidden(true)
    }

    // Faint rays of light round the body, like brushed metal.
    private static let sheen: [Gradient.Stop] = {
        let alphas: [Double] = [0.20, 0, 0.12, 0, 0.20, 0, 0.12, 0, 0.20]
        return alphas.enumerated().map { i, a in
            Gradient.Stop(color: .white.opacity(a), location: Double(i) / Double(alphas.count - 1))
        }
    }()
}

/// Hexagon and diamond with rounded corners, or a circle, filling its box.
struct EmblemOutline: Shape {
    let kind: EmblemKind

    func path(in rect: CGRect) -> Path {
        let side = min(rect.width, rect.height)
        let centre = CGPoint(x: rect.midX, y: rect.midY)
        switch kind {
        case .circle:
            return Path(ellipseIn: CGRect(x: centre.x - side / 2, y: centre.y - side / 2, width: side, height: side))
        case .hexagon:
            return polygon(sides: 6, centre: centre, radius: side * 0.535, corner: side * 0.15)
        case .diamond:
            return polygon(sides: 4, centre: centre, radius: side * 0.60, corner: side * 0.22)
        }
    }

    /// A regular polygon with one corner at the top; every corner rounded.
    /// `radius` runs a little past the box because rounding pulls the corners in.
    private func polygon(sides: Int, centre: CGPoint, radius: CGFloat, corner: CGFloat) -> Path {
        let points = (0..<sides).map { i -> CGPoint in
            let angle = -Double.pi / 2 + 2 * Double.pi * Double(i) / Double(sides)
            return CGPoint(x: centre.x + radius * cos(angle), y: centre.y + radius * sin(angle))
        }
        var path = Path()
        let last = points[sides - 1]
        path.move(to: CGPoint(x: (last.x + points[0].x) / 2, y: (last.y + points[0].y) / 2))
        for i in 0..<sides {
            path.addArc(tangent1End: points[i], tangent2End: points[(i + 1) % sides], radius: corner)
        }
        path.closeSubpath()
        return path
    }
}
