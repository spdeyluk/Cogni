import SwiftUI

// A locked score is a rolling fake under a blur — the web's lockedValue():
// three digit reels, a band colour (green / amber / red) that flips when a
// roll jumps far, digits cascading left to right every 1.4 s. It leaks
// nothing and still reads as a score. Held still under Reduce Motion.
struct DecoyScore: View {
    var fontSize: CGFloat = 64
    var blur: CGFloat = 12
    var weight: Font.Weight = .bold

    static let range = 68...141

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var value = Int.random(in: DecoyScore.range)

    var body: some View {
        let digits = Array(String(format: "%03d", value)).compactMap(\.wholeNumberValue)
        HStack(spacing: 0) {
            ForEach(0..<3, id: \.self) { i in
                DigitReel(digit: digits[i], fontSize: fontSize, weight: weight, delay: Double(i) * 0.11)
            }
        }
        .foregroundStyle(Self.bandColor(value))
        .animation(.easeInOut(duration: 0.9), value: value) // colour crossfades when the band flips
        .blur(radius: blur)
        .accessibilityHidden(true)
        .allowsHitTesting(false)
        .task {
            guard !reduceMotion else { return }
            try? await Task.sleep(for: .seconds(0.6)) // first movement soon after the render
            while !Task.isCancelled {
                roll()
                try? await Task.sleep(for: .seconds(1.4))
            }
        }
    }

    // Half the time jump anywhere in range (the colour usually flips);
    // otherwise a smaller drift that stays roughly the same.
    private func roll() {
        let r = Self.range
        if Bool.random() {
            value = Int.random(in: r)
        } else {
            let step = max(2, Int((Double(r.upperBound - r.lowerBound) / 6).rounded()))
            value = min(r.upperBound, max(r.lowerBound, value + Int.random(in: -step...step)))
        }
    }

    // FaceIQ's muted grades: green from 116, amber from 96, red below.
    static func bandColor(_ v: Int) -> Color {
        if v >= 116 { return Color(red: 0x5C / 255, green: 0x98 / 255, blue: 0x6D / 255) }
        if v >= 96 { return Color(red: 0xC2 / 255, green: 0x90 / 255, blue: 0x4D / 255) }
        return Color(red: 0xBB / 255, green: 0x6A / 255, blue: 0x54 / 255)
    }
}

// One digit window over a 0–9 strip; the strip slides, the window clips.
private struct DigitReel: View {
    let digit: Int
    let fontSize: CGFloat
    let weight: Font.Weight
    let delay: Double

    var body: some View {
        let h = fontSize // line-height 1, like the web strip
        Text(verbatim: "0")
            .font(.system(size: fontSize, weight: weight, design: .rounded))
            .monospacedDigit()
            .hidden()
            .frame(height: h)
            .overlay(alignment: .top) {
                VStack(spacing: 0) {
                    ForEach(0..<10, id: \.self) { d in
                        Text(verbatim: "\(d)")
                            .font(.system(size: fontSize, weight: weight, design: .rounded))
                            .monospacedDigit()
                            .frame(height: h)
                    }
                }
                .offset(y: -CGFloat(digit) * h)
                .animation(.timingCurve(0.22, 1, 0.36, 1, duration: 0.9).delay(delay), value: digit)
            }
            .clipped()
    }
}

#Preview {
    VStack(spacing: 24) {
        DecoyScore()
        DecoyScore(fontSize: 15, blur: 3.5, weight: .semibold)
    }
    .padding()
}
