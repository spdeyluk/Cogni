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

    private static func gold(_ r: Double, _ g: Double, _ b: Double) -> Color { Color(red: r / 255, green: g / 255, blue: b / 255) }
    private static var shine: Color { gold(255, 240, 170) }
    private static var light: Color { gold(255, 221, 92) }
    private static var mid: Color { gold(255, 190, 20) }
    private static var deep: Color { gold(232, 150, 0) }
    private static var groove: Color { gold(205, 125, 0) }
    private static var mark: Color { gold(168, 98, 0) }
    private static var edge: Color { gold(176, 104, 0) }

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
