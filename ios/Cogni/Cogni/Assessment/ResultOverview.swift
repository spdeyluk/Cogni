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

    var body: some View {
        ZStack {
            Circle().stroke(Color.cogniRaised, lineWidth: line)
            Circle()
                .trim(from: 0, to: min(max(fill, 0), 1))
                .stroke(color, style: StrokeStyle(lineWidth: line, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text(verbatim: text)
                    .font(.system(size: numberSize, weight: .bold).monospacedDigit())
                    .foregroundStyle(.ink)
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

// The example on the start page: the same rings with made-up numbers blurred
// out, drifting between three results so it reads as "could be anything".
struct ResultPreview: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// IQ, then the six abilities in order.
    private static let samples: [[Int]] = [
        [124, 128, 121, 104, 112, 88, 131],
        [108, 104, 115, 99, 86, 118, 96],
        [133, 137, 126, 131, 107, 114, 125],
    ]
    private static let hold = 2.6, move = 1.5
    // At full size: the big ring, a gap, two rows of small rings with labels.
    private static let heroSize: CGFloat = 112, gap: CGFloat = 18
    private static let naturalHeight: CGFloat = 112 + 18 + 2 * (84 * 0.74 + 8 * 0.74 + 17) + 22 * 0.74
    private static let small: CGFloat = 0.74     // the six rings against the result screen's

    var body: some View {
        GeometryReader { geo in
            let scale = min(1, geo.size.height / Self.naturalHeight)
            Group {
                if reduceMotion {
                    content(at: 0, scale: scale)
                } else {
                    TimelineView(.animation(minimumInterval: 1.0 / 30)) { context in
                        content(at: context.date.timeIntervalSinceReferenceDate, scale: scale)
                    }
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("An example result: an IQ score and six ability scores, hidden until you take the measurement.")
    }

    private func content(at t: Double, scale: CGFloat) -> some View {
        let period = Self.hold + Self.move
        let step = Int((t / period).rounded(.down))
        let into = t - Double(step) * period
        let p = RollingDigits.ease(min(max((into - Self.hold) / Self.move, 0), 1))
        let from = Self.samples[((step % Self.samples.count) + Self.samples.count) % Self.samples.count]
        let to = Self.samples[(((step + 1) % Self.samples.count) + Self.samples.count) % Self.samples.count]
        func fill(_ i: Int) -> Double { RingFill.of(from[i]) + (RingFill.of(to[i]) - RingFill.of(from[i])) * p }
        func text(_ i: Int) -> String { "\(p < 0.5 ? from[i] : to[i])" }
        func color(_ i: Int) -> Color { RingTone.of(from[i]).mix(with: RingTone.of(to[i]), by: p) }
        let items = Ability.allCases.enumerated().map { index, ability in
            AbilityRings.Item(ability: ability, text: text(index + 1), fill: fill(index + 1), color: color(index + 1))
        }
        return VStack(spacing: Self.gap * scale) {
            ScoreRing(text: text(0), fill: fill(0), diameter: Self.heroSize * scale, line: 9 * scale,
                      numberSize: 38 * scale, color: color(0), caption: "IQ", hidden: true)
            AbilityRings(items: items, scale: Self.small * scale, hidden: true)
        }
    }
}
