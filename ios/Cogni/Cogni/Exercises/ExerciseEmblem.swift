import SwiftUI
import UIKit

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
// Playlists wear a scalloped seal, the person a plain disc.
struct ExerciseEmblem: View {
    let exercise: Exercise
    var size: CGFloat = 58

    var body: some View {
        Emblem(kind: EmblemKind(exercise.tier),
               color: CategoryPalette.color(exercise.domain),
               glyph: .symbol(Self.glyphs[exercise.id] ?? exercise.symbol),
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

/// A playlist's emblem: a seal. The Daily detox is gold, a person's own
/// playlists steel.
struct RoutineEmblem: View {
    let routine: Routine
    var size: CGFloat = 58

    var body: some View {
        Emblem(kind: .seal, color: Self.color(routine), glyph: .symbol(routine.symbol), size: size)
    }

    static func color(_ routine: Routine) -> Color {
        routine.id == "daily-detox" ? CategoryPalette.gold : CategoryPalette.steel
    }
}

/// The person: a steel disc with their initial, or a figure until they have
/// given a name.
struct ProfileEmblem: View {
    let name: String
    var size: CGFloat = 72

    var body: some View {
        let initial = name.trimmingCharacters(in: .whitespaces).prefix(1).uppercased()
        Emblem(kind: .circle, color: CategoryPalette.steel,
               glyph: initial.isEmpty || name == "Guest" ? .symbol("person.fill") : .letter(initial),
               size: size)
    }
}

/// The site's category colours (lab.css .lib-ic-*), and two of the app's own.
enum CategoryPalette {
    static let gold = Color(red: 0.93, green: 0.60, blue: 0.13)
    static let steel = Color(red: 0.42, green: 0.47, blue: 0.60)

    static func color(_ category: String) -> Color {
        switch category {
        case "Memory": Color(red: 0.486, green: 0.361, blue: 1)
        case "Focus": Color(red: 0.184, green: 0.486, blue: 0.965)
        case "Verbal": Color(red: 0.886, green: 0.286, blue: 0.541)
        case "Math": Color(red: 0.098, green: 0.663, blue: 0.455)
        case "Reasoning": Color(red: 0.357, green: 0.357, blue: 0.839)
        case "Spatial": Color(red: 0.055, green: 0.647, blue: 0.718)
        case "Speed": Color(red: 0.937, green: 0.353, blue: 0.298)
        default: steel
        }
    }
}

enum EmblemKind {
    case hexagon, diamond, circle, seal

    init(_ tier: ExerciseTier) {
        switch tier {
        case .strongest: self = .hexagon
        case .solid: self = .diamond
        case .light: self = .circle
        }
    }

    /// The glyph's size as a share of the emblem's. Every glyph covers about
    /// the same area whatever its proportions; a long one is held inside the
    /// body. The diamond has the least room.
    func glyphBox(aspect: CGFloat, letter: Bool) -> CGSize {
        // A letter is set by its height, like type.
        if letter { return CGSize(width: min(0.46, 0.36 * aspect), height: 0.36) }
        let room: CGFloat = switch self {
        case .diamond: 0.35
        case .seal: 0.42      // a sun or a stack is mostly air
        default: 0.38
        }
        let width = room * sqrt(aspect), height = room / sqrt(aspect)
        let fit = min(1, room * 1.32 / width, room * 1.22 / height)
        return CGSize(width: width * fit, height: height * fit)
    }
}

enum EmblemGlyph {
    case symbol(String), letter(String)

    var isLetter: Bool { if case .letter = self { true } else { false } }

    @MainActor var ink: GlyphInk? {
        switch self {
        case .symbol(let name): GlyphInk.symbol(name)
        case .letter(let text): GlyphInk.letter(text)
        }
    }
}

/// The token itself: rim, satin body, bevel, glyph.
struct Emblem: View {
    let kind: EmblemKind
    let color: Color
    let glyph: EmblemGlyph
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
                outline.stroke(LinearGradient(colors: [.white.opacity(0.32), .white.opacity(0.02)],
                                              startPoint: .top, endPoint: .bottom),
                               lineWidth: max(1, size * 0.018))
            }
            .compositingGroup()
            .padding(rim)

            if let ink = glyph.ink {
                // Sized by the ink, and set so its weight (not its box) is on
                // the emblem's centre.
                let box = kind.glyphBox(aspect: ink.aspect, letter: glyph.isLetter)
                let width = box.width * size, height = box.height * size
                LinearGradient(colors: [.white, color.mix(with: .white, by: 0.80)], startPoint: .top, endPoint: .bottom)
                    .frame(width: width, height: height)
                    .mask { Image(uiImage: ink.image).resizable().interpolation(.high) }
                    .offset(x: -ink.lean.width * width, y: -ink.lean.height * height)
                    .shadow(color: color.mix(with: .black, by: 0.5).opacity(0.55), radius: size * 0.03, y: size * 0.03)
            }
        }
        .frame(width: size, height: size)
        .shadow(color: .black.opacity(0.25), radius: size * 0.05, y: size * 0.035)
        .accessibilityHidden(true)
    }

    // Four soft bands of light round the body, like satin. The brightness
    // follows a cosine: straight ramps between a few stops left a crease at
    // every peak and trough, which read as hard lines from the centre.
    private static let sheen: [Gradient.Stop] = {
        let steps = 72
        return (0...steps).map { i in
            let turn = Double(i) / Double(steps)
            let band = 0.5 + 0.5 * cos(turn * 8 * .pi)
            let strength = 0.12 + 0.03 * cos(turn * 4 * .pi)
            return Gradient.Stop(color: .white.opacity(band * strength), location: turn)
        }
    }()
}

/// A glyph trimmed to its ink. SF Symbols carry uneven padding and many are
/// not centred in their own box (a bolt, a U-turn arrow, a speech bubble with
/// its tail), so an emblem sizes and places its glyph by the ink itself.
/// Traced once per glyph and kept.
@MainActor
struct GlyphInk {
    /// The glyph in white, cropped to its ink.
    let image: UIImage
    /// Ink width over ink height.
    let aspect: CGFloat
    /// How far to move the glyph so it looks centred, as a share of the ink's
    /// width and height: part of the way from the middle of its box to its
    /// centre of mass.
    let lean: CGSize

    private static var cache: [String: GlyphInk?] = [:]

    static func symbol(_ name: String) -> GlyphInk? {
        cached("symbol " + name) {
            let config = UIImage.SymbolConfiguration(pointSize: 96, weight: .bold)
            guard let image = UIImage(systemName: name, withConfiguration: config)?
                .withTintColor(.white, renderingMode: .alwaysOriginal) else { return nil }
            return trace(image.size) { image.draw(at: $0) }
        }
    }

    static func letter(_ text: String) -> GlyphInk? {
        cached("letter " + text) {
            let string = NSAttributedString(string: text, attributes: [
                .font: UIFont.systemFont(ofSize: 96, weight: .semibold),
                .foregroundColor: UIColor.white,
            ])
            return trace(string.size()) { string.draw(at: $0) }
        }
    }

    private static func cached(_ key: String, _ make: () -> GlyphInk?) -> GlyphInk? {
        if let known = cache[key] { return known }
        let made = make()
        cache[key] = made
        return made
    }

    /// Draws the glyph with room to spare, then finds the box and the centre
    /// of mass of what was actually painted.
    private static func trace(_ size: CGSize, draw: (CGPoint) -> Void) -> GlyphInk? {
        let pad: CGFloat = 12
        let canvas = CGSize(width: ceil(size.width) + pad * 2, height: ceil(size.height) + pad * 2)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 2
        format.opaque = false
        format.preferredRange = .standard
        let drawn = UIGraphicsImageRenderer(size: canvas, format: format).image { _ in draw(CGPoint(x: pad, y: pad)) }
        guard let source = drawn.cgImage else { return nil }
        let w = source.width, h = source.height
        guard let context = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                                      space: CGColorSpaceCreateDeviceRGB(),
                                      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
              let data = context.data else { return nil }
        context.draw(source, in: CGRect(x: 0, y: 0, width: w, height: h))
        let bytes = data.bindMemory(to: UInt8.self, capacity: context.bytesPerRow * h)
        let rowBytes = context.bytesPerRow

        var minX = w, minY = h, maxX = -1, maxY = -1
        var mass = 0.0, sumX = 0.0, sumY = 0.0
        for y in 0..<h {
            let row = y * rowBytes
            for x in 0..<w {
                let alpha = bytes[row + x * 4 + 3]
                guard alpha > 12 else { continue }
                if x < minX { minX = x }
                if x > maxX { maxX = x }
                if y < minY { minY = y }
                if y > maxY { maxY = y }
                let a = Double(alpha)
                mass += a
                sumX += a * (Double(x) + 0.5)
                sumY += a * (Double(y) + 0.5)
            }
        }
        guard maxX >= minX, mass > 0,
              let cropped = source.cropping(to: CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1))
        else { return nil }
        let inkW = Double(maxX - minX + 1), inkH = Double(maxY - minY + 1)
        // Sixty percent of the way to the centre of mass: enough to settle a
        // lopsided glyph, not so much that an "L" walks out of its disc.
        let pull = 0.6
        let lean = CGSize(width: pull * (sumX / mass - (Double(minX) + inkW / 2)) / inkW,
                          height: pull * (sumY / mass - (Double(minY) + inkH / 2)) / inkH)
        return GlyphInk(image: UIImage(cgImage: cropped, scale: 2, orientation: .up), aspect: inkW / inkH, lean: lean)
    }
}

/// Hexagon and diamond with rounded corners, a circle, or a seal with eight
/// soft lobes; each fills its box.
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
        case .seal:
            return seal(centre: centre, radius: side / 2)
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

    /// A circle whose edge swells gently eight times, one swell at the top.
    private func seal(centre: CGPoint, radius: CGFloat) -> Path {
        let lobes = 8.0, depth = 0.045, steps = 240
        var path = Path()
        for i in 0..<steps {
            let turn = 2 * Double.pi * Double(i) / Double(steps)
            let r = radius * (1 - depth + depth * cos(lobes * turn))
            let point = CGPoint(x: centre.x + r * sin(turn), y: centre.y - r * cos(turn))
            if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
        }
        path.closeSubpath()
        return path
    }
}

/// The top of an exercise or playlist sheet: the emblem in a pool of its own
/// colour, the name under it.
struct EmblemBanner<Art: View>: View {
    let title: String
    let subtitle: String
    let color: Color
    @ViewBuilder var emblem: Art

    var body: some View {
        VStack(spacing: 14) {
            emblem
            VStack(spacing: 3) {
                Text(title).font(.labTitle).foregroundStyle(.ink)
                    .multilineTextAlignment(.center)
                Text(subtitle)
                    .font(.subheadline)
                    .foregroundStyle(.muted)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 18)
        .padding(.bottom, 6)
        .background(alignment: .top) {
            // Centred on a 96pt emblem.
            RadialGradient(colors: [color.opacity(0.30), .clear], center: .center, startRadius: 0, endRadius: 150)
                .frame(width: 300, height: 300)
                .offset(y: -84)
                .allowsHitTesting(false)
        }
    }
}

#if DEBUG
/// `-emblems 1` opens this instead of the app: every emblem on one screen,
/// with hairlines through each centre, for checking the art.
struct EmblemGallery: View {
    private let columns = Array(repeating: GridItem(.flexible(), spacing: 10), count: 4)
    private let detox = AppModel.routines[0]
    private let mine = Routine(id: "mine-x", name: "Mine", blurb: "", symbol: "square.stack.3d.up.fill", free: true, blocks: [])

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                LazyVGrid(columns: columns, spacing: 14) {
                    ForEach(AppModel.exercises) { exercise in
                        crossed(ExerciseEmblem(exercise: exercise, size: 80), size: 80)
                    }
                    crossed(RoutineEmblem(routine: detox, size: 80), size: 80)
                    crossed(RoutineEmblem(routine: mine, size: 80), size: 80)
                    crossed(ProfileEmblem(name: "Guest", size: 80), size: 80)
                    crossed(ProfileEmblem(name: "Lukas", size: 80), size: 80)
                }
                HStack(spacing: 8) {
                    ForEach(AppModel.exercises) { ExerciseEmblem(exercise: $0, size: 26) }
                }
                HStack(spacing: 14) {
                    RoutineEmblem(routine: detox, size: 52)
                    RoutineEmblem(routine: mine, size: 52)
                    ProfileEmblem(name: "Guest", size: 72)
                    ProfileEmblem(name: "Anna", size: 72)
                    ProfileEmblem(name: "Jo", size: 72)
                }
            }
            .padding(16)
        }
        .background(Color.cogniScreen)
    }

    private func crossed(_ emblem: some View, size: CGFloat) -> some View {
        emblem.overlay {
            ZStack {
                Rectangle().fill(.red.opacity(0.8)).frame(width: 0.5, height: size)
                Rectangle().fill(.red.opacity(0.8)).frame(width: size, height: 0.5)
            }
        }
    }
}
#endif
