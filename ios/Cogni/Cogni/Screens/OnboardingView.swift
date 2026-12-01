import SwiftUI

// The post-sign-in intro, from the web (WEB_ONBOARDING_BEATS): four short
// thoughts in the serif, one per screen, the words landing one after another;
// then the test picker; then the Pass offer. A tap moves on, Skip jumps to
// the picker. Launch args for screenshots: `-onboarding 1`, `-obpage N`.
struct OnboardingView: View {
    var onFinish: (_ startTest: Bool) -> Void

    private struct Beat {
        let line: String   // *word* marks an emphasis
        let hold: Double
        var brand = false
    }

    private static let beats: [Beat] = [
        Beat(line: "Machines took over our *physical* work.", hold: 1.5),
        Beat(line: "So we built gyms.", hold: 1.5),
        Beat(line: "Now AI is taking over our *thinking*.", hold: 1.6),
        Beat(line: "So we built *Cogni*.", hold: 2.0, brand: true)
    ]

    @AppStorage("iqBattery") private var batteryRaw = Battery.full.rawValue
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var page = max(0, min(OnboardingView.beats.count + 1, UserDefaults.standard.integer(forKey: "obpage")))
    @State private var picked = ""          // deliberate: nothing is chosen until the person chooses
    @State private var startTest = false
    @State private var shownAt = Date.distantPast

    private var pickerPage: Int { Self.beats.count }
    private var paywallPage: Int { Self.beats.count + 1 }

    var body: some View {
        ZStack {
            Color.screen.ignoresSafeArea()
            if page < pickerPage {
                let beat = Self.beats[page]
                BeatView(line: beat.line, brand: beat.brand, reduceMotion: reduceMotion)
                    .id(page)
                    .transition(.asymmetric(insertion: .opacity, removal: .opacity.combined(with: .offset(y: -28))))
                    .contentShape(Rectangle())
                    .onTapGesture { advance() }
                    .task(id: page) {
                        shownAt = .now
                        let words = beat.line.split(separator: " ").count
                        let enter = reduceMotion ? 0.4 : 0.14 + Double(words) * 0.055 + 0.9
                        try? await Task.sleep(for: .seconds(enter + beat.hold))
                        if !Task.isCancelled { advance() }
                    }
            } else if page == pickerPage {
                pickerSlide
                    .transition(.opacity)
            } else {
                PaywallView(embedded: true, onClose: { onFinish(startTest) }, onContinue: { onFinish(startTest) })
                    .transition(.move(edge: .trailing).combined(with: .opacity))
            }
        }
        .overlay(alignment: .top) {
            HStack {
                Label("Cogni", systemImage: "brain.head.profile")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.secondary)
                Spacer()
                if page < pickerPage {
                    Button("Skip") { page = pickerPage }
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 24)
            .padding(.top, 12)
            .opacity(page == paywallPage ? 0 : 1)
        }
        .animation(.easeInOut(duration: 0.5), value: page)
    }

    // A tap in the first moments of a thought is ignored, so a double tap
    // cannot skip two at once.
    private func advance() {
        guard Date.now.timeIntervalSince(shownAt) > 0.35 else { return }
        page = min(page + 1, paywallPage)
    }

    private var startLabel: String {
        picked == "mini" ? "Start the Mini test" : picked == "full" ? "Start the IQ test" : "Start the test"
    }

    private var pickerSlide: some View {
        VStack(alignment: .leading, spacing: 14) {
            Spacer()
            Eyebrow("Your baseline", tint: .cogniTeal)
            Text("Measure your mind.")
                .font(.largeTitle.weight(.bold))
            Text("Pick a test. One sitting gives you an IQ score, and a report that shows what to train.")
                .font(.body)
                .foregroundStyle(.secondary)
            BatteryPicker(selection: $picked)
                .padding(.top, 8)
            Spacer()
            HStack(spacing: 10) {
                Button("Look around first") { leavePicker(start: false) }
                    .buttonStyle(.cogniQuiet)
                Button { leavePicker(start: true) } label: {
                    Label(startLabel, systemImage: "arrow.right")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
                .disabled(picked.isEmpty)
            }
        }
        .padding(24)
    }

    private func leavePicker(start: Bool) {
        if !picked.isEmpty { batteryRaw = picked }
        startTest = start
        page = paywallPage
    }
}

// One thought: every word its own view with a staggered entrance.
private struct BeatView: View {
    let line: String
    let brand: Bool
    let reduceMotion: Bool
    @State private var shown = false

    var body: some View {
        let words = line.split(separator: " ").map(String.init)
        FlowLayout(spacing: 11, lineSpacing: 6) {
            ForEach(Array(words.enumerated()), id: \.offset) { i, raw in
                let em = raw.hasPrefix("*")
                Text(raw.replacingOccurrences(of: "*", with: ""))
                    .font(.system(size: 38, weight: .regular, design: .serif))
                    .italic(em)
                    .foregroundStyle(em && brand ? Color.cogniTeal : .primary)
                    .opacity(shown ? 1 : 0)
                    .offset(y: shown ? 0 : 14)
                    .animation(reduceMotion ? nil : .easeOut(duration: 0.55).delay(0.14 + Double(i) * 0.055), value: shown)
            }
        }
        .frame(maxWidth: 340, alignment: .leading)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .padding(28)
        .onAppear { shown = true }
    }
}

// Words that wrap like text but stay separate views.
private struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var lineSpacing: CGFloat = 4

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, lineH: CGFloat = 0, maxX: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x > 0 && x + sz.width > width { x = 0; y += lineH + lineSpacing; lineH = 0 }
            x += sz.width + spacing
            lineH = max(lineH, sz.height)
            maxX = max(maxX, x - spacing)
        }
        return CGSize(width: width == .infinity ? maxX : min(width, maxX), height: y + lineH)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, lineH: CGFloat = 0
        for s in subviews {
            let sz = s.sizeThatFits(.unspecified)
            if x > bounds.minX && x + sz.width > bounds.maxX { x = bounds.minX; y += lineH + lineSpacing; lineH = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: .unspecified)
            x += sz.width + spacing
            lineH = max(lineH, sz.height)
        }
    }
}

#Preview {
    OnboardingView { _ in }
        .environment(AppModel())
        .tint(.cogniTeal)
}
