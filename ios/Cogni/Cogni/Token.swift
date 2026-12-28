import SwiftUI

// The token, Cogni's currency (owner, 2026-12-28: "design the kind of token or
// coin look basically currency of the app"). A flat, solid hexagon in the
// text colour, point up, corners eased. How it got here, so nobody repeats
// it: a round coin with a C was the copyright sign; a round coin with a
// hexagonal hole was "not just a regular coin ... i dont want a coin look ...
// the hexagon isnt bad though"; a hexagon shaded as a cube, picked from four,
// was "i dont like the cube"; from four flat hexagons (solid, outline, with a
// hole, open like a C) the owner sent a picture of the solid one: "i like
// this". The word is "tokens". Earned by training, spent in the Shop. Always
// drawn by this view; never write an amount without it or the word "tokens".
struct Token: View {
    var size: CGFloat = 18
    /// For a surface in the text colour (a white badge in the dark app).
    var inverted = false

    var body: some View {
        Hex()
            .fill(inverted ? Color.cogniOnAccent : Color.cogniInk)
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
