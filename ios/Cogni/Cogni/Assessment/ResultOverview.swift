import SwiftUI

// The first thing a finished measurement shows (owner, 2026-12-28, with two
// screenshots of looksmaxxing apps: "after a test this is the first thing you
// see its simple and vague but attractive ... closer to this [a grid of score
// rings] doesnt have to have 9 circles like 6 can do"). The IQ in one large
// ring, the six abilities as small rings under it, and nothing else; every
// detail is one tap away in the full report (TestResultView). The same rings,
// with made-up numbers blurred out, are the picture on the start page
// (ResultPreview): "a blurred example like view of this ... before starting
// the measurement". And, by the owner's dialog answer the same day, the
// latest result on the Measure page is these rings too (ResultRings).
//
// A ring is as full as the share of people the score beats, so an average
// score is half a ring. Thick rings need bold lettering: the first version
// had light and regular numbers and the owner called it "a bit clunky ...
// everything feels like thin", then picked the bold one of three.
//
// The rings were white at first, like the rest of the app; then the owner
// asked for "color on the rings of green, yellow and red" (2026-12-28). So
// a ring's arc is coloured by where its score stands (RingTone), and that is
// the only colour in the app. Numbers and labels stay black and white.

extension Ability {
    /// One plain word, for under a ring.
    var word: String {
        switch self {
        case .vci: "Verbal"
        case .fri: "Logic"
        case .vsi: "Spatial"
        case .qri: "Numbers"
        case .wmi: "Memory"
        case .psi: "Speed"
        }
    }
}

enum RingFill {
    /// The share of people a score beats, never quite empty.
    static func of(_ score: Int) -> Double { max(0.04, Scoring.percentile(score: score) / 100) }
}

enum RingTone {
    /// Green from 110, yellow for the average band (90 to 109), red below:
    /// the usual way these scores are described.
    static func of(_ score: Int) -> Color {
        score >= 110 ? .cogniHigh : score >= 90 ? .cogniMid : .cogniLow
    }

    /// The same for a value on the move: the colour turns as the value
    /// passes a boundary, over a few points, never in one frame.
    static func blended(_ score: Double) -> Color {
        let width = 3.0
        func turn(_ edge: Double) -> Double {
            let x = min(max((score - (edge - width)) / (2 * width), 0), 1)
            return x * x * (3 - 2 * x)
        }
        if score >= 110 - width { return Color.cogniMid.mix(with: .cogniHigh, by: turn(110)) }
        if score <= 90 + width { return Color.cogniLow.mix(with: .cogniMid, by: turn(90)) }
        return .cogniMid
    }
}

/// A number in a ring.
struct ScoreRing: View {
    var text: String
    var fill: Double
    var diameter: CGFloat
    var line: CGFloat
    var numberSize: CGFloat
    var color: Color = .cogniInk
    /// Inside the ring, under the number.
    var caption: String? = nil
    /// The number blurred out: an example, not a result.
    var hidden = false
    /// 0...1, for a number that has not started counting yet.
    var numberOpacity: Double = 1
    /// A second number fading in over the first as `blend` goes 0...1.
    var textTo: String? = nil
    var blend: Double = 0

    var body: some View {
        ZStack {
            Circle().stroke(Color.cogniRaised, lineWidth: line)
            Circle()
                .trim(from: 0, to: min(max(fill, 0), 1))
                .stroke(color, style: StrokeStyle(lineWidth: line, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                ZStack {
                    number(text).opacity(textTo == nil ? 1 : 1 - blend)
                    if let textTo { number(textTo).opacity(blend) }
                }
                .blur(radius: hidden ? numberSize * 0.17 : 0)
                .opacity(numberOpacity)
                if let caption {
                    Text(caption)
                        .font(.system(size: max(11, numberSize * 0.25), weight: .semibold))
                        .foregroundStyle(.muted)
                }
            }
        }
        .padding(line / 2)
        .frame(width: diameter, height: diameter)
    }

    private func number(_ text: String) -> some View {
        Text(verbatim: text)
            .font(.system(size: numberSize, weight: .bold).monospacedDigit())
            .foregroundStyle(.ink)
    }
}

/// The six abilities, three to a row.
struct AbilityRings: View {
    struct Item {
        var ability: Ability
        var text: String
        var fill: Double
        var color: Color = .cogniInk
        var opacity: Double = 1
    }

    var items: [Item]
    var scale: CGFloat = 1
    var hidden = false
    var diameter: CGFloat = 84
    var line: CGFloat = 9
    var numberSize: CGFloat = 25

    var body: some View {
        Grid(horizontalSpacing: 18 * scale, verticalSpacing: 22 * scale) {
            ForEach(0..<(items.count + 2) / 3, id: \.self) { row in
                GridRow {
                    ForEach(items[(row * 3)..<min(row * 3 + 3, items.count)], id: \.ability) { item in
                        VStack(spacing: 8 * scale) {
                            ScoreRing(text: item.text, fill: item.fill, diameter: diameter * scale, line: line * scale,
                                      numberSize: numberSize * scale, color: item.color, hidden: hidden,
                                      numberOpacity: item.opacity)
                            Text(item.ability.word)
                                .font(.system(size: max(11, 14 * scale), weight: .semibold))
                                .foregroundStyle(Color.cogniInk.opacity(0.82))
                                .lineLimit(1)
                                .fixedSize()
                        }
                        .frame(width: (diameter + 12) * scale)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(hidden ? item.ability.title : "\(item.ability.title): \(item.text)")
                    }
                }
            }
        }
    }
}

/// A result as rings: the IQ, where it stands, and the six abilities. Used
/// by the screen after a test (revealed over `revealTime`) and, still, as the
/// latest result on the Measure page.
struct ResultRings: View {
    let sitting: Sitting
    var brainAge: Int? = nil
    var scale: CGFloat = 1
    /// Seconds into the reveal; past its end everything is in place.
    var time: Double = .infinity

    // The reveal: the IQ counts up as its ring fills, the six follow one
    // after another, then the words. One clock for all of it, so a number
    // and its ring can never drift apart.
    private static let heroFrom = 0.2, heroTime = 1.5
    private static let ringsFrom = 0.7, ringGap = 0.09, ringTime = 1.0
    private static let wordsFrom = 1.5, wordsTime = 0.5
    static var revealTime: Double { ringsFrom + ringGap * 5 + ringTime + 0.1 }

    var body: some View {
        let hero = Self.ease((time - Self.heroFrom) / Self.heroTime)
        let words = Self.ease((time - Self.wordsFrom) / Self.wordsTime)
        let items = Ability.allCases.enumerated().map { index, ability -> AbilityRings.Item in
            let p = Self.ease((time - Self.ringsFrom - Self.ringGap * Double(index)) / Self.ringTime)
            // A ring stays empty, without a "0" in it, until its turn.
            let opacity = min(1, p * 6)
            guard let score = sitting.indices[ability] else { return .init(ability: ability, text: "—", fill: 0, opacity: opacity) }
            return .init(ability: ability, text: "\(Int((Double(score) * p).rounded()))", fill: RingFill.of(score) * p, color: RingTone.of(score), opacity: opacity)
        }
        let number = "\(Int((Double(sitting.score) * hero).rounded()))"
        VStack(spacing: 0) {
            ScoreRing(text: number, fill: RingFill.of(sitting.score) * hero,
                      diameter: 188 * scale, line: 15 * scale, numberSize: 64 * scale,
                      color: RingTone.of(sitting.score), caption: "IQ", numberOpacity: min(1, hero * 6))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("IQ \(sitting.score)")
            VStack(spacing: 3) {
                Text(standing)
                    .font(.system(size: 22, weight: .bold))
                    .foregroundStyle(.ink)
                if let brainAge {
                    Text("Brain age \(brainAge)")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(.muted)
                }
            }
            .opacity(words)
            .padding(.top, 18 * scale)
            AbilityRings(items: items, scale: scale)
                .padding(.top, 34 * scale)
        }
        .frame(maxWidth: .infinity)
    }

    /// Where the score stands, said the way that is easiest to picture.
    private var standing: String {
        let p = min(99, max(1, sitting.percentile))
        return p >= 50 ? "Top \(max(1, 100 - p))%" : "Higher than \(p)% of people"
    }

    /// Fast at first, settling slowly: the last few numbers tick in one by one.
    private static func ease(_ x: Double) -> Double {
        let c = min(max(x, 0), 1)
        return 1 - pow(1 - c, 3)
    }
}

struct ResultOverview: View {
    let sitting: Sitting
    var onDone: () -> Void

    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var start: Date?
    @State private var settled = false
    @State private var visibleHeight: CGFloat = 0

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                MinHeightLayout(minHeight: max(0, visibleHeight - 24)) {
                    VStack(spacing: 0) {
                        Spacer(minLength: 0)
                        TimelineView(.animation(paused: settled || start == nil)) { context in
                            ResultRings(sitting: sitting,
                                        brainAge: BrainAge.estimate(latest: sitting, band: model.answers.about["age"])?.age,
                                        time: settled ? .infinity : start.map { context.date.timeIntervalSince($0) } ?? 0)
                        }
                        Spacer(minLength: 0)
                    }
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 12)
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { visibleHeight = $0 }
            .scrollBounceBehavior(.basedOnSize)

            HStack(spacing: 10) {
                if let report = sitting.report {
                    NavigationLink {
                        TestResultView(report: report)
                            .navigationTitle("Full report")
                            .navigationBarTitleDisplayMode(.inline)
                    } label: {
                        Text("Full report").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.cogniQuiet)
                }
                Button(action: onDone) {
                    Text("Done").frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 12)
        }
        .background(Color.screen.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .task {
            guard start == nil, !settled else { return }
            if reduceMotion { settled = true; return }
            start = .now
            try? await Task.sleep(for: .seconds(ResultRings.revealTime))
            settled = true
        }
        .sensoryFeedback(.success, trigger: settled)
    }
}

// The example on the start page: made-up results with the numbers blurred
// out, laid out like the real result (the IQ ring over the six). Its size is
// set by the height of its box, so the page gives the box every point it can
// (owner: "too small in the preview"). Do not rearrange it to gain size: a
// version with the six down the sides was bigger and the owner asked "whyd
// you change the layout design?".
//
// It glides from one made-up result to the next (picked by the owner over
// rings that refill from empty and over no motion). The first motion was
// "dogshit": every ring moved at once, at 30 frames a second, with the
// colours cross-fading through brown and the numbers snapping.
struct ResultPreview: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// IQ, then the six abilities in order. Kept clear of the colour
    /// boundaries (90 and 110) so a ring at rest is one plain colour.
    private static let samples: [[Int]] = [
        [124, 128, 121, 104, 116, 84, 131],
        [104, 101, 117, 97, 83, 119, 96],
        [133, 137, 126, 131, 103, 115, 125],
    ]
    // At full size: the IQ ring, then two rows of three with their labels.
    private static let hero: CGFloat = 112, small: CGFloat = 62, cell: CGFloat = 76
    private static let heroGap: CGFloat = 14, columnGap: CGFloat = 8, rowGap: CGFloat = 12, labelRoom: CGFloat = 20
    private static var naturalWidth: CGFloat { 3 * cell + 2 * columnGap }
    private static var naturalHeight: CGFloat { hero + heroGap + 2 * (small + labelRoom) + rowGap }

    private struct Ring {
        var text: String
        var textTo: String? = nil
        var blend: Double = 0
        var fill: Double
        var color: Color
    }

    var body: some View {
        GeometryReader { geo in
            let scale = min(geo.size.width / Self.naturalWidth, geo.size.height / Self.naturalHeight, 1.25)
            Group {
                if reduceMotion {
                    content(Self.still, scale: scale)
                } else {
                    TimelineView(.animation) { context in
                        content(Self.drift(context.date.timeIntervalSinceReferenceDate), scale: scale)
                    }
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("An example result: an IQ score and six ability scores, hidden until you take the measurement.")
    }

    // MARK: Motion

    private static func sample(_ step: Int) -> [Int] {
        samples[((step % samples.count) + samples.count) % samples.count]
    }

    /// The IQ ring goes first, then the six in reading order.
    private static func turn(_ index: Int) -> Double { Double(index) }

    private static var still: [Ring] {
        sample(1).map { Ring(text: "\($0)", fill: RingFill.of($0), color: RingTone.of($0)) }
    }

    /// One result slides into the next: each ring glides to its new length a
    /// beat after the one before, turning colour as it crosses a boundary,
    /// while its number fades into the new one.
    private static func drift(_ t: Double) -> [Ring] {
        let hold = 2.4, move = 2.2, gap = 0.09
        let period = hold + move + gap * 6
        let step = Int((t / period).rounded(.down))
        let into = t - Double(step) * period
        let from = sample(step), to = sample(step + 1)
        return (0..<7).map { i in
            let p = settle((into - hold - gap * turn(i)) / move)
            let score = Double(from[i]) + Double(to[i] - from[i]) * p
            let low = score.rounded(.down), part = score - low
            let fill = RingFill.of(Int(low)) * (1 - part) + RingFill.of(Int(low) + 1) * part
            return Ring(text: "\(from[i])", textTo: "\(to[i])", blend: smooth((p - 0.15) / 0.7),
                        fill: fill, color: RingTone.blended(score))
        }
    }

    /// Like a damped spring: off gently, quick through the middle, a long
    /// soft landing with no overshoot.
    private static func settle(_ x: Double) -> Double {
        guard x > 0 else { return 0 }
        guard x < 1.25 else { return 1 }
        return 1 - (1 + 7 * x) * exp(-7 * x)
    }

    private static func smooth(_ x: Double) -> Double {
        let c = min(max(x, 0), 1)
        return c * c * (3 - 2 * c)
    }

    // MARK: Layout

    private func content(_ rings: [Ring], scale: CGFloat) -> some View {
        VStack(spacing: Self.heroGap * scale) {
            ring(rings[0], diameter: Self.hero, line: 9.5, numberSize: 38, caption: "IQ", scale: scale)
            Grid(horizontalSpacing: Self.columnGap * scale, verticalSpacing: Self.rowGap * scale) {
                ForEach(0..<2, id: \.self) { row in
                    GridRow {
                        ForEach(1...3, id: \.self) { column in
                            let i = row * 3 + column
                            VStack(spacing: 5 * scale) {
                                ring(rings[i], diameter: Self.small, line: 6.6, numberSize: 18.5, caption: nil, scale: scale)
                                Text(Ability.allCases[i - 1].word)
                                    .font(.system(size: max(10, 11.5 * scale), weight: .semibold))
                                    .foregroundStyle(Color.cogniInk.opacity(0.82))
                                    .lineLimit(1)
                                    .fixedSize()
                                    .frame(height: (Self.labelRoom - 5) * scale)
                            }
                            .frame(width: Self.cell * scale)
                        }
                    }
                }
            }
        }
    }

    private func ring(_ r: Ring, diameter: CGFloat, line: CGFloat, numberSize: CGFloat, caption: String?, scale: CGFloat) -> some View {
        ScoreRing(text: r.text, fill: r.fill, diameter: diameter * scale, line: line * scale,
                  numberSize: numberSize * scale, color: r.color, caption: caption, hidden: true,
                  textTo: r.textTo, blend: r.blend)
    }
}
