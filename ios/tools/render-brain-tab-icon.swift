import AppKit
// Renders the My brain tab glyph (top view, two lobed halves) as a template PNG.
func render(_ px: Int, to path: String) {
    let s = CGFloat(px)
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.current = ctx
    let c = s / 2
    func lobes(_ sign: CGFloat) -> NSBezierPath {
        let p = NSBezierPath()
        let parts: [(CGFloat, CGFloat, CGFloat)] = [(0.20, 0.76, 0.17), (0.27, 0.55, 0.20), (0.24, 0.33, 0.19), (0.14, 0.20, 0.13), (0.12, 0.84, 0.12)]
        for (dx, y, r) in parts {
            p.appendOval(in: NSRect(x: c + sign * dx * s - r * s, y: y * s - r * s, width: 2 * r * s, height: 2 * r * s))
        }
        p.appendRect(NSRect(x: sign > 0 ? c : c - 0.2 * s, y: 0.14 * s, width: 0.2 * s, height: 0.76 * s))
        p.windingRule = .nonZero
        return p
    }
    NSColor.black.setFill()
    lobes(-1).fill(); lobes(1).fill()
    ctx.compositingOperation = .destinationOut
    NSColor.black.setStroke()
    let gap = NSBezierPath(); gap.lineWidth = s * 0.075; gap.lineCapStyle = .round
    gap.move(to: NSPoint(x: c, y: 0)); gap.line(to: NSPoint(x: c, y: s)); gap.stroke()
    for sign in [CGFloat(-1), 1] {
        for (y0, y1, b1, b2) in [(0.66, 0.60, 0.72, 0.56), (0.40, 0.38, 0.34, 0.46)] as [(CGFloat, CGFloat, CGFloat, CGFloat)] {
            let f = NSBezierPath(); f.lineWidth = s * 0.06; f.lineCapStyle = .round
            f.move(to: NSPoint(x: c + sign * 0.12 * s, y: y0 * s))
            f.curve(to: NSPoint(x: c + sign * 0.34 * s, y: y1 * s),
                    controlPoint1: NSPoint(x: c + sign * 0.20 * s, y: b1 * s),
                    controlPoint2: NSPoint(x: c + sign * 0.28 * s, y: b2 * s))
            f.stroke()
        }
    }
    ctx.flushGraphics()
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
}
let dir = CommandLine.arguments[1]
render(27, to: dir + "/brain-tab.png")
render(54, to: dir + "/brain-tab@2x.png")
render(81, to: dir + "/brain-tab@3x.png")
