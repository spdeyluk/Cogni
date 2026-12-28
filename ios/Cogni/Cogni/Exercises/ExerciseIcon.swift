import SwiftUI

// Exercise icons (owner, 2026-12-28: "leave out the emblems and keep it
// monochrome and maybe have more accurate like icon or image on them"). One
// plain picture per exercise in the text colour: no tile, no colour, no shape
// code. Where a stock symbol says little, the picture is the exercise's own
// screen in miniature: the N-Back board with one square lit, a Grid Memory
// pattern, a Sequence Memory path, CCT's running sum. The coloured emblems of
// 2026-12-26 are in git before this file.
struct ExerciseIcon: View {
    let exercise: Exercise
    var size: CGFloat = 44

    var body: some View {
        IconArt(art: Self.art[exercise.id] ?? .symbol(exercise.symbol), size: size)
    }

    private static let art: [String: IconArt.Kind] = [
        "nback": .grid(side: 3, lit: [5], joined: false),
        "rrt": .symbol("point.3.filled.connected.trianglepath.dotted"),
        "cct": .text("3+4"),
        "ict": .symbol("hand.raised.fill"),
        "mentalmath": .symbol("plus.forwardslash.minus"),
        "seqrecall": .grid(side: 3, lit: [6, 1, 5], joined: true),
        "gridmemory": .grid(side: 4, lit: [1, 4, 6, 11, 14], joined: false),
        "numrecall": .symbol("textformat.123"),
        "verbal": .symbol("textformat.abc"),
        "fallacy": .symbol("exclamationmark.bubble.fill"),
        "patience": .symbol("hourglass"),
    ]
}

/// A playlist's icon: a cover made of four of its exercises (owner's pick,
/// 2026-12-29, over a leaf, a battery and a drop; a stock sun before it).
/// One exercise fills the cover; two or three leave the rest blank.
struct RoutineIcon: View {
    let routine: Routine
    var size: CGFloat = 44

    /// CCT's "3+4" is unreadable this small, so it gives way if others can.
    private var ids: [String] {
        let all = routine.blocks.map(\.exerciseId)
        return Array((all.count > 4 ? all.filter { $0 != "cct" } : all).prefix(4))
    }

    var body: some View {
        let gap = size * 0.055
        Group {
            if ids.count == 1 {
                tile(ids.first, side: size)
            } else {
                VStack(spacing: gap) {
                    ForEach(0..<2, id: \.self) { row in
                        HStack(spacing: gap) {
                            ForEach(0..<2, id: \.self) { column in
                                let i = row * 2 + column
                                tile(i < ids.count ? ids[i] : nil, side: (size - gap) / 2)
                            }
                        }
                    }
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(.rect(cornerRadius: size * 0.22, style: .continuous))
        .accessibilityHidden(true)
    }

    private func tile(_ id: String?, side: CGFloat) -> some View {
        ZStack {
            Color.cogniLine
            if let id, let exercise = AppModel.exercise(id) { ExerciseIcon(exercise: exercise, size: side * 0.86) }
        }
        .frame(width: side, height: side)
    }
}

/// One icon in a square box of `size`.
struct IconArt: View {
    enum Kind {
        case symbol(String)
        case text(String)
        /// A board of `side` × `side` squares with some lit (counted along
        /// the rows from the top left); `joined` draws the order as a path.
        case grid(side: Int, lit: [Int], joined: Bool)
    }

    let art: Kind
    let size: CGFloat

    var body: some View {
        Group {
            switch art {
            case .symbol(let name):
                Image(systemName: name)
                    .resizable()
                    .scaledToFit()
                    .fontWeight(.medium)
                    .foregroundStyle(.ink)
                    .frame(width: size * 0.74, height: size * 0.74)
            case .text(let text):
                Text(verbatim: text)
                    .font(.system(size: size * 0.44, weight: .semibold, design: .rounded))
                    .foregroundStyle(.ink)
                    .lineLimit(1)
                    .fixedSize()
            case .grid(let side, let lit, let joined):
                Canvas { context, canvas in
                    let gap = canvas.width * (side > 3 ? 0.07 : 0.09)
                    let cell = (canvas.width - gap * CGFloat(side - 1)) / CGFloat(side)
                    func rect(_ index: Int) -> CGRect {
                        CGRect(x: CGFloat(index % side) * (cell + gap), y: CGFloat(index / side) * (cell + gap),
                               width: cell, height: cell)
                    }
                    for index in 0..<(side * side) where !lit.contains(index) {
                        context.fill(Path(roundedRect: rect(index), cornerRadius: cell * 0.26, style: .continuous),
                                     with: .color(Color.cogniInk.opacity(0.24)))
                    }
                    if joined {
                        var path = Path()
                        for (step, index) in lit.enumerated() {
                            let point = CGPoint(x: rect(index).midX, y: rect(index).midY)
                            if step == 0 { path.move(to: point) } else { path.addLine(to: point) }
                        }
                        context.stroke(path, with: .color(Color.cogniInk),
                                       style: StrokeStyle(lineWidth: cell * 0.2, lineCap: .round, lineJoin: .round))
                    }
                    for index in lit {
                        context.fill(Path(roundedRect: rect(index), cornerRadius: cell * 0.26, style: .continuous),
                                     with: .color(Color.cogniInk))
                    }
                }
                .frame(width: size * 0.74, height: size * 0.74)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// The top of an exercise or playlist sheet: the icon, the name under it.
struct IconBanner<Art: View>: View {
    let title: String
    let subtitle: String
    @ViewBuilder var icon: Art

    var body: some View {
        VStack(spacing: 12) {
            icon
            VStack(spacing: 3) {
                Text(title).font(.labTitle).foregroundStyle(.ink)
                    .multilineTextAlignment(.center)
                Text(subtitle)
                    .font(.subheadline)
                    .foregroundStyle(.muted)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 14)
        .padding(.bottom, 6)
    }
}
