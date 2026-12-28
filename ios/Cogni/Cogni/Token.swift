import SwiftUI

// The token, Cogni's currency (owner, 2026-12-28: "design the kind of token or
// token look basically currency of the app", then "better and more unique ...
// not just a regular token", "i dont want a token look", "the hexagon isnt bad
// though"). A hexagon shaded as a cube: three faces in the text colour at
// three strengths, so it stays black and white and still reads when tiny.
// The owner picked it from four hexagons shown side by side (plain, cube,
// ring with a core, bevelled) and chose the word "tokens". Not a disc, and
// not a letter in a circle: the first try, a C in a disc, was the copyright
// sign. Earned by training, spent in the Shop. Always drawn by this view;
// never write an amount without it or the word "tokens".
struct Token: View {
    var size: CGFloat = 18
    /// For a surface in the text colour (a white badge in the dark app).
    var inverted = false

    var body: some View {
        let ink: Color = inverted ? .cogniOnAccent : .cogniInk
        ZStack {
            HexFace(face: 0).fill(ink)
            HexFace(face: 1).fill(ink.opacity(0.62))
            HexFace(face: 2).fill(ink.opacity(0.36))
        }
        .clipShape(Hex())
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// A hexagon, point up, corners eased, filling the height of its box.
private struct Hex: Shape {
    static func corners(in rect: CGRect) -> [CGPoint] {
        let centre = CGPoint(x: rect.midX, y: rect.midY)
        let radius = min(rect.width, rect.height) / 2
        return (0..<6).map { i in
            let angle = Double(i) * .pi / 3 - .pi / 2
            return CGPoint(x: centre.x + radius * cos(angle), y: centre.y + radius * sin(angle))
        }
    }

    func path(in rect: CGRect) -> Path {
        let corners = Self.corners(in: rect)
        let radius = min(rect.width, rect.height) / 2
        var path = Path()
        // Start mid-edge so every corner is rounded the same way.
        path.move(to: CGPoint(x: (corners[5].x + corners[0].x) / 2, y: (corners[5].y + corners[0].y) / 2))
        for i in 0..<6 {
            path.addArc(tangent1End: corners[i], tangent2End: corners[(i + 1) % 6], radius: radius * 0.16)
        }
        path.closeSubpath()
        return path
    }
}

/// One of the three faces of the hexagon seen as a cube: 0 top, 1 left, 2 right.
private struct HexFace: Shape {
    var face: Int

    func path(in rect: CGRect) -> Path {
        let c = Hex.corners(in: rect)
        let centre = CGPoint(x: rect.midX, y: rect.midY)
        let points: [CGPoint] = switch face {
        case 0: [c[5], c[0], c[1], centre]
        case 1: [c[5], centre, c[3], c[4]]
        default: [c[1], c[2], c[3], centre]
        }
        var path = Path()
        path.addLines(points)
        path.closeSubpath()
        return path
    }
}

/// An amount of tokens: the token, then the number.
struct TokenAmount: View {
    let amount: Int
    var prefix = ""
    var size: CGFloat = 15

    var body: some View {
        HStack(spacing: size * 0.32) {
            Token(size: size * 1.05)
            Text(verbatim: "\(prefix)\(amount)")
                .font(.system(size: size, weight: .medium).monospacedDigit())
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(prefix)\(amount) tokens")
    }
}
