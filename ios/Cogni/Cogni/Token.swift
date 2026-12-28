import SwiftUI

// The token, Cogni's currency (owner, 2026-12-28: "design the kind of token or
// coin look basically currency of the app"). A gold coin with an hourglass
// pressed into it, seen slightly from above so its edge shows: tokens buy
// time. Original art, drawn here rather than shipped as an image so it is
// sharp at every size; under 22 pt it leaves out the rim lines and the glint.
//
// How it got here, so nobody repeats it. Black and white first: a round coin
// with a C was the copyright sign; a coin with a hexagonal hole was "not just
// a regular coin ... i dont want a coin look"; a hexagon shaded as a cube was
// "i dont like the cube"; a flat solid hexagon was picked and lasted a few
// hours. Then the owner sent another app's pile of gold hourglass coins:
// "maybe ill try like a coin look ... the coins having like a time icon is
// also a decent idea", looked at four black and white coins and said "ill go
// with custom made gold coin design", and from four gold ones (flat, thick,
// thick with a clock, a gold hexagon) picked this one by dialog.
//
// With the result rings' green, yellow and red, this gold is the only colour
// in the app. The word is still "tokens". Earned by training, spent in the
// Shop. Always drawn by this view; never write an amount without it or the
// word "tokens".
struct Token: View {
    var size: CGFloat = 18

    fileprivate static func gold(_ r: Double, _ g: Double, _ b: Double) -> Color { Color(red: r / 255, green: g / 255, blue: b / 255) }
    fileprivate static var shine: Color { gold(255, 240, 170) }
    static var light: Color { gold(255, 221, 92) }
    static var mid: Color { gold(255, 190, 20) }
    fileprivate static var deep: Color { gold(232, 150, 0) }
    fileprivate static var groove: Color { gold(205, 125, 0) }
    fileprivate static var mark: Color { gold(168, 98, 0) }
    fileprivate static var edge: Color { gold(176, 104, 0) }

    var body: some View {
        // The face is nine tenths of the box; the edge shows in the rest.
        let d = size * 0.9
        let fine = size >= 22
        ZStack(alignment: .top) {
            Circle().fill(Self.edge).frame(width: d, height: d).offset(y: size * 0.1)
            ZStack {
                Circle().fill(LinearGradient(colors: [Self.light, Self.mid, Self.deep], startPoint: .top, endPoint: .bottom))
                if fine {
                    // The raised rim: a bright lip outside, a groove inside it.
                    Circle().stroke(Self.shine.opacity(0.9), lineWidth: d * 0.03).padding(d * 0.03)
                    Circle().stroke(Self.groove, lineWidth: d * 0.028).padding(d * 0.115)
                    // The hourglass is pressed in: light catches its lower lip.
                    hourglass(d, Self.shine.opacity(0.85)).offset(y: d * 0.022)
                }
                hourglass(d, Self.mark)
                if fine {
                    // One soft glint across the upper left.
                    Capsule().fill(.white.opacity(0.5))
                        .frame(width: d * 0.3, height: d * 0.075)
                        .rotationEffect(.degrees(-38))
                        .offset(x: -d * 0.2, y: -d * 0.24)
                        .blur(radius: d * 0.015)
                }
            }
            .frame(width: d, height: d)
        }
        .frame(width: size, height: size, alignment: .top)
        .accessibilityHidden(true)
    }

    private func hourglass(_ d: CGFloat, _ colour: Color) -> some View {
        Hourglass().fill(colour).frame(width: d * 0.33, height: d * 0.46)
    }
}

/// Two bulbs between two caps.
private struct Hourglass: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let cap = r.height * 0.14
        let round = CGSize(width: cap / 2, height: cap / 2)
        p.addRoundedRect(in: CGRect(x: r.minX, y: r.minY, width: r.width, height: cap), cornerSize: round)
        p.addRoundedRect(in: CGRect(x: r.minX, y: r.maxY - cap, width: r.width, height: cap), cornerSize: round)
        let inset = r.width * 0.13, neck = r.width * 0.07, top = r.minY + cap * 0.7, bottom = r.maxY - cap * 0.7
        p.move(to: CGPoint(x: r.minX + inset, y: top))
        p.addLine(to: CGPoint(x: r.maxX - inset, y: top))
        p.addLine(to: CGPoint(x: r.midX + neck, y: r.midY))
        p.addLine(to: CGPoint(x: r.maxX - inset, y: bottom))
        p.addLine(to: CGPoint(x: r.minX + inset, y: bottom))
        p.addLine(to: CGPoint(x: r.midX - neck, y: r.midY))
        p.closeSubpath()
        return p
    }
}

/// A pile of tokens for the Shop's unlock cards: stacks of coins lying flat
/// with one coin standing in front. More minutes, more coins.
struct TokenPile: View {
    /// 0, 1 or 2: a few, some, a lot.
    var level: Int

    /// Each stack: its middle and base as shares of the box, and its coins.
    /// Back to front.
    private var stacks: [(x: CGFloat, base: CGFloat, count: Int)] {
        switch level {
        case 0: [(0.63, 0.80, 2)]
        case 1: [(0.66, 0.72, 4), (0.30, 0.80, 3)]
        default: [(0.50, 0.68, 5), (0.24, 0.80, 3), (0.77, 0.80, 4)]
        }
    }

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            let coin = level == 0 ? min(w * 0.5, h * 0.62) : min(w * 0.42, h * 0.52)
            ZStack {
                Canvas { context, _ in
                    for stack in stacks {
                        for i in 0..<stack.count {
                            // A hair of sideways wobble, so a stack looks stacked by hand.
                            let wobble = CGFloat([0, 1, -1, 0.6, -0.5, 0.8][i % 6]) * coin * 0.022
                            draw(in: context, centre: stack.x * w + wobble, bottom: stack.base * h - CGFloat(i) * coin * 0.15, width: coin)
                        }
                    }
                }
                Token(size: coin)
                    .rotationEffect(.degrees(-9))
                    .shadow(color: .black.opacity(0.35), radius: coin * 0.05, y: coin * 0.03)
                    .position(x: w * (level == 0 ? 0.38 : 0.49), y: h * 0.93 - coin / 2)
            }
        }
        .accessibilityHidden(true)
    }

    private func draw(in context: GraphicsContext, centre: CGFloat, bottom: CGFloat, width: CGFloat) {
        let tall = width * 0.44, edge = width * 0.15
        let face = CGRect(x: centre - width / 2, y: bottom - edge - tall, width: width, height: tall)
        var side = Path(ellipseIn: face.offsetBy(dx: 0, dy: edge))
        side.addRect(CGRect(x: face.minX, y: face.midY, width: width, height: edge))
        context.fill(side, with: .linearGradient(Gradient(colors: [Token.edge, Token.deep, Token.edge]),
                                                 startPoint: CGPoint(x: face.minX, y: 0), endPoint: CGPoint(x: face.maxX, y: 0)))
        let top = Path(ellipseIn: face)
        context.fill(top, with: .linearGradient(Gradient(colors: [Token.light, Token.mid]),
                                                startPoint: CGPoint(x: 0, y: face.minY), endPoint: CGPoint(x: 0, y: face.maxY)))
        context.stroke(top, with: .color(Token.shine.opacity(0.9)), lineWidth: width * 0.025)
        context.stroke(Path(ellipseIn: face.insetBy(dx: width * 0.12, dy: tall * 0.13)), with: .color(Token.groove), lineWidth: width * 0.022)
    }
}

/// Soft gold rays behind a pile of tokens, brightest at its middle and gone by
/// the card's edges (owner, 2026-12-29: "the lil sun ray effect").
struct SunRays: View {
    /// 0...1, how bright.
    var strength: Double

    private static let count = 12

    var body: some View {
        Canvas { context, size in
            // From behind the coins, a little under the middle.
            let centre = CGPoint(x: size.width / 2, y: size.height * 0.56)
            let reach = hypot(size.width, size.height)
            var rays = Path()
            let step = 2 * Double.pi / Double(Self.count)
            for i in 0..<Self.count {
                let a = Double(i) * step - .pi / 2 - step / 4
                rays.move(to: centre)
                rays.addLine(to: CGPoint(x: centre.x + reach * cos(a), y: centre.y + reach * sin(a)))
                rays.addLine(to: CGPoint(x: centre.x + reach * cos(a + step / 2), y: centre.y + reach * sin(a + step / 2)))
                rays.closeSubpath()
            }
            let radius = size.width * 0.72
            context.fill(rays, with: .radialGradient(
                Gradient(colors: [Token.light.opacity(0.5 * strength), Token.mid.opacity(0.2 * strength), Token.mid.opacity(0)]),
                center: centre, startRadius: 0, endRadius: radius))
            // A glow under the rays ties them to the coins.
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .radialGradient(
                Gradient(colors: [Token.mid.opacity(0.28 * strength), Token.mid.opacity(0)]),
                center: centre, startRadius: 0, endRadius: size.width * 0.5))
        }
        .accessibilityHidden(true)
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
            Text(verbatim: "\(prefix)\(amount.formatted())")
                .font(.system(size: size, weight: .medium).monospacedDigit())
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(prefix)\(amount) tokens")
    }
}
