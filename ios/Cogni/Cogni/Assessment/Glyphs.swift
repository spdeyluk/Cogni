import SwiftUI

// The web's SVG glyph renderer (catShapePaths / catGlyphSvg / catMatrixSvg /
// catWeightsSvg in main.js) as SwiftUI paths. A glyph lives in a unit cell:
// x, y are its centre as fractions, sz its size as a fraction, r a rotation
// in degrees, filled or 2px-stroked. Everything draws in the ink colour.
enum GlyphPaths {
    static func polygon(sides: Int, size: CGFloat, startDeg: CGFloat = -90) -> Path {
        var p = Path()
        let radius = size / 2
        for i in 0..<sides {
            let angle = (startDeg + 360 / CGFloat(sides) * CGFloat(i)) * .pi / 180
            let pt = CGPoint(x: cos(angle) * radius, y: sin(angle) * radius)
            if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
        }
        p.closeSubpath()
        return p
    }

    static func shape(_ name: String, size s: CGFloat) -> Path {
        let h = s / 2
        var p = Path()
        switch name {
        case "circle", "ring":
            p.addEllipse(in: CGRect(x: -h, y: -h, width: s, height: s))
        case "square":
            p.addRect(CGRect(x: -h, y: -h, width: s, height: s))
        case "bar":
            p.addRoundedRect(in: CGRect(x: -h, y: -s / 8, width: s, height: s / 4), cornerSize: CGSize(width: 2, height: 2))
        case "triangle":
            p.move(to: CGPoint(x: 0, y: -h)); p.addLine(to: CGPoint(x: s * 0.42, y: s * 0.36)); p.addLine(to: CGPoint(x: -s * 0.42, y: s * 0.36)); p.closeSubpath()
        case "pentagon":
            p = polygon(sides: 5, size: s)
        case "hexagon":
            p = polygon(sides: 6, size: s, startDeg: 0)
        case "star":
            let outer = h, inner = h * 0.45
            for i in 0..<10 {
                let radius = i % 2 == 0 ? outer : inner
                let angle = (-90 + 36 * CGFloat(i)) * .pi / 180
                let pt = CGPoint(x: cos(angle) * radius, y: sin(angle) * radius)
                if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
            }
            p.closeSubpath()
        case "arrow":
            let w = s * 0.22
            p.move(to: CGPoint(x: 0, y: -h)); p.addLine(to: CGPoint(x: h * 0.7, y: -h * 0.1)); p.addLine(to: CGPoint(x: w, y: -h * 0.1))
            p.addLine(to: CGPoint(x: w, y: h)); p.addLine(to: CGPoint(x: -w, y: h)); p.addLine(to: CGPoint(x: -w, y: -h * 0.1))
            p.addLine(to: CGPoint(x: -h * 0.7, y: -h * 0.1)); p.closeSubpath()
        case "ell":
            let t = s * 0.3
            p.move(to: CGPoint(x: -h, y: -h)); p.addLine(to: CGPoint(x: -h + t, y: -h)); p.addLine(to: CGPoint(x: -h + t, y: h - t))
            p.addLine(to: CGPoint(x: h, y: h - t)); p.addLine(to: CGPoint(x: h, y: h)); p.addLine(to: CGPoint(x: -h, y: h)); p.closeSubpath()
        case "tee":
            let t = s * 0.3
            p.move(to: CGPoint(x: -h, y: -h)); p.addLine(to: CGPoint(x: h, y: -h)); p.addLine(to: CGPoint(x: h, y: -h + t))
            p.addLine(to: CGPoint(x: t / 2, y: -h + t)); p.addLine(to: CGPoint(x: t / 2, y: h)); p.addLine(to: CGPoint(x: -t / 2, y: h))
            p.addLine(to: CGPoint(x: -t / 2, y: -h + t)); p.addLine(to: CGPoint(x: -h, y: -h + t)); p.closeSubpath()
        case "cross":
            let arm = s / 6
            p.move(to: CGPoint(x: -arm, y: -h)); p.addLine(to: CGPoint(x: arm, y: -h)); p.addLine(to: CGPoint(x: arm, y: -arm))
            p.addLine(to: CGPoint(x: h, y: -arm)); p.addLine(to: CGPoint(x: h, y: arm)); p.addLine(to: CGPoint(x: arm, y: arm))
            p.addLine(to: CGPoint(x: arm, y: h)); p.addLine(to: CGPoint(x: -arm, y: h)); p.addLine(to: CGPoint(x: -arm, y: arm))
            p.addLine(to: CGPoint(x: -h, y: arm)); p.addLine(to: CGPoint(x: -h, y: -arm)); p.addLine(to: CGPoint(x: -arm, y: -arm)); p.closeSubpath()
        default: // diamond
            p.move(to: CGPoint(x: 0, y: -h)); p.addLine(to: CGPoint(x: h, y: 0)); p.addLine(to: CGPoint(x: 0, y: h)); p.addLine(to: CGPoint(x: -h, y: 0)); p.closeSubpath()
        }
        return p
    }

    static func draw(_ cell: Cell, in context: inout GraphicsContext, size: CGFloat, color: Color) {
        let scale = size / 64   // the web draws at 64 with 2px strokes
        for glyph in cell {
            var ctx = context
            ctx.translateBy(x: glyph.x * size, y: glyph.y * size)
            ctx.rotate(by: .degrees(glyph.r))
            let s = glyph.sz * size
            let path = shape(glyph.s, size: s)
            if glyph.s == "ring" {
                ctx.stroke(path, with: .color(color), lineWidth: max(2 * scale, s * 0.22))
            } else if glyph.filled {
                ctx.fill(path, with: .color(color))
            } else {
                ctx.stroke(path, with: .color(color), lineWidth: 2 * scale)
            }
        }
    }
}

// One cell of glyphs.
struct CellView: View {
    let cell: Cell
    var size: CGFloat = 64
    var color: Color = .cogniInk

    var body: some View {
        Canvas { context, _ in
            GlyphPaths.draw(cell, in: &context, size: size, color: color)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

// The 3×3 matrix with its missing last cell.
struct MatrixView: View {
    let matrix: MatrixSpec
    var width: CGFloat = 300
    private let gap: CGFloat = 8

    var body: some View {
        let cell = (width - gap * 2) / 3
        VStack(spacing: gap) {
            ForEach(0..<3, id: \.self) { row in
                HStack(spacing: gap) {
                    ForEach(0..<3, id: \.self) { col in
                        let index = row * 3 + col
                        ZStack {
                            RoundedRectangle(cornerRadius: 6, style: .continuous)
                                .strokeBorder(.line, lineWidth: 1)
                            if index < matrix.cells.count, let glyphs = matrix.cells[index] {
                                CellView(cell: glyphs, size: cell)
                            } else {
                                Text("?")
                                    .font(.system(size: cell * 0.42, weight: .regular))
                                    .foregroundStyle(.muted)
                            }
                        }
                        .frame(width: cell, height: cell)
                    }
                }
            }
        }
        .frame(width: width, height: width)
        .accessibilityLabel("A three by three pattern with one cell missing")
    }
}

// Figure weights: each scale is two pans over a fulcrum; the last pan is the unknown.
struct WeightsView: View {
    let weights: WeightsSpec
    var pan: CGFloat = 60

    var body: some View {
        VStack(spacing: 10) {
            ForEach(Array(weights.scales.enumerated()), id: \.offset) { _, scale in
                let question = scale.right == nil
                HStack(spacing: 6) {
                    CellView(cell: scale.left, size: pan)
                    Fulcrum().frame(width: 40, height: 34)
                    if let right = scale.right {
                        CellView(cell: right, size: pan)
                    } else {
                        Text("?")
                            .font(.system(size: 26, weight: .regular))
                            .foregroundStyle(Color.cogniAccent)
                            .frame(width: pan, height: pan)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(question ? AnyShapeStyle(Color.cogniAccent.opacity(0.08)) : AnyShapeStyle(.clear),
                            in: .rect(cornerRadius: 12, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .strokeBorder(question ? Color.cogniAccent.opacity(0.5) : Color.cogniLine, lineWidth: 1)
                }
            }
        }
        .accessibilityLabel("Three balance scales; the last one has an empty pan")
    }

    private struct Fulcrum: View {
        var body: some View {
            Canvas { ctx, size in
                let w = size.width, h = size.height
                var beam = Path()
                beam.move(to: CGPoint(x: w * 0.1, y: h * 0.26)); beam.addLine(to: CGPoint(x: w * 0.9, y: h * 0.26))
                var post = Path()
                post.move(to: CGPoint(x: w / 2, y: h * 0.26)); post.addLine(to: CGPoint(x: w / 2, y: h * 0.65))
                post.move(to: CGPoint(x: w * 0.22, y: h * 0.88)); post.addLine(to: CGPoint(x: w / 2, y: h * 0.65)); post.addLine(to: CGPoint(x: w * 0.78, y: h * 0.88))
                ctx.stroke(beam, with: .color(.cogniMuted), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                ctx.stroke(post, with: .color(.cogniMuted), style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
            }
        }
    }
}

// A tappable visual option (matrix, weights, rotation candidates).
struct OptionTile: View {
    let cell: Cell
    let label: String
    var size: CGFloat = 84
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            CellView(cell: cell, size: size)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 6)
                .background(.card, in: .rect(cornerRadius: 14, style: .continuous))
                .overlay { RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(.line, lineWidth: 1) }
                .contentShape(.rect(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}
