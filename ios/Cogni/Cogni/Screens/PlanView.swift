import SwiftUI

// The road: the website's Gleam-style path, redrawn natively. Hexagon stops
// on a sine wave, a dotted path through their centres (teal up to the current
// stop), titles beside every stop, week dividers, a recap stop after each
// week. Tapping a stop opens a native sheet instead of an inline bubble.
struct PlanView: View {
    @Environment(AppModel.self) private var model
    @State private var selected: PlanStep?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    PlanHeaderCard()
                    PlanRoad(selected: $selected)
                        .padding(.bottom, 40)
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
            }
            .background(.screen)
            .navigationTitle("Plan")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Guide", systemImage: "text.book.closed") {}
                }
            }
            .sheet(item: $selected) { step in
                StepSheet(step: step)
                    .presentationDetents([.medium])
                    .presentationDragIndicator(.visible)
            }
        }
    }
}

private struct PlanHeaderCard: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let step = model.currentStep
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Eyebrow("Week \(step.week) of 4 · Step \(model.currentStepIndex + 1) of \(model.steps.count)", tint: .cogniAccent)
                Text(AppModel.planName)
                    .font(.labTitle)
                    .lineLimit(2)
            }
            Spacer(minLength: 8)
            Gauge(value: model.progress) {
                EmptyView()
            } currentValueLabel: {
                Text("\(model.doneCount)")
                    .font(.caption2.weight(.medium))
                    .monospacedDigit()
            }
            .gaugeStyle(.accessoryCircularCapacity)
            .tint(Color.cogniAccent)
            .scaleEffect(0.8)
            .frame(width: 44, height: 44)
        }
        .cogniCard()
        .overlay {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .strokeBorder(Color.clear, lineWidth: 0)
        }
    }
}

// MARK: - Road geometry

private enum Road {
    static let rowHeight: CGFloat = 104
    static let weekHeight: CGFloat = 56
    static let gateHeight: CGFloat = 44
    static let amplitude: CGFloat = 64
    static let nodeSize: CGFloat = 66
    static let currentSize: CGFloat = 86
    static let recapSize: CGFloat = 56

    // Same wave as plan.js: each stop advances the phase a little.
    static func offset(_ stopIndex: Int) -> CGFloat {
        amplitude * CGFloat(sin(Double(stopIndex) * 0.95 + 0.4))
    }
}

private struct RoadStop: Identifiable {
    enum Kind { case step(PlanStep), recap(Int) }
    let id: String
    let kind: Kind
    let index: Int          // position among stops, drives the wave
    let center: CGPoint     // in road coordinates, x relative to the midline
    let size: CGFloat
    let stepIndex: Int?     // index into model.steps for steps
    let headroom: CGFloat   // extra space above the node (the "You're here" pill)
}

private struct RoadLayoutItem: Identifiable {
    enum Kind { case week(Int), gate, stop(RoadStop) }
    let id: String
    let kind: Kind
    let height: CGFloat
}

private struct PlanRoad: View {
    @Environment(AppModel.self) private var model
    @Binding var selected: PlanStep?

    private var layout: [RoadLayoutItem] {
        var items: [RoadLayoutItem] = []
        var y: CGFloat = 0
        var stopIndex = 0
        var stepIndex = 0
        let gateAfter = model.hasPass ? -1 : 0   // the gate sits after the free baseline
        for row in model.rows {
            switch row {
            case .week(let w):
                items.append(RoadLayoutItem(id: "week-\(w)", kind: .week(w), height: Road.weekHeight))
                y += Road.weekHeight
            case .step(let step):
                let current = stepIndex == model.currentStepIndex && !model.finished
                let size = current ? Road.currentSize : Road.nodeSize
                let headroom: CGFloat = current ? 34 : 0
                let stop = RoadStop(id: "step-\(step.id)", kind: .step(step), index: stopIndex,
                                    center: CGPoint(x: Road.offset(stopIndex), y: y + headroom + Road.rowHeight / 2),
                                    size: size, stepIndex: stepIndex, headroom: headroom)
                items.append(RoadLayoutItem(id: stop.id, kind: .stop(stop), height: Road.rowHeight + headroom))
                y += Road.rowHeight + headroom
                if stepIndex == gateAfter {
                    items.append(RoadLayoutItem(id: "gate", kind: .gate, height: Road.gateHeight))
                    y += Road.gateHeight
                }
                stopIndex += 1
                stepIndex += 1
            case .recap(let w):
                let stop = RoadStop(id: "recap-\(w)", kind: .recap(w), index: stopIndex,
                                    center: CGPoint(x: Road.offset(stopIndex), y: y + Road.rowHeight / 2),
                                    size: Road.recapSize, stepIndex: nil, headroom: 0)
                items.append(RoadLayoutItem(id: stop.id, kind: .stop(stop), height: Road.rowHeight))
                y += Road.rowHeight
                stopIndex += 1
            }
        }
        return items
    }

    private var stops: [RoadStop] {
        layout.compactMap { if case .stop(let s) = $0.kind { s } else { nil } }
    }

    var body: some View {
        let items = layout
        let stops = stops
        VStack(spacing: 0) {
            ForEach(items) { item in
                switch item.kind {
                case .week(let w):
                    WeekDivider(week: w).frame(height: item.height)
                case .gate:
                    GatePill().frame(height: item.height)
                case .stop(let stop):
                    StopRow(stop: stop, selected: $selected).frame(height: item.height)
                }
            }
        }
        .background {
            RoadPath(stops: stops, currentIndex: currentStopIndex(in: stops))
        }
    }

    private func currentStopIndex(in stops: [RoadStop]) -> Int {
        if model.finished { return stops.count - 1 }
        return stops.firstIndex { $0.stepIndex == model.currentStepIndex } ?? 0
    }
}

// Dotted path through the stop centres: grey all the way, teal to the current stop.
private struct RoadPath: View {
    let stops: [RoadStop]
    let currentIndex: Int

    var body: some View {
        Canvas { context, size in
            guard stops.count > 1 else { return }
            let mid = size.width / 2
            func point(_ s: RoadStop) -> CGPoint { CGPoint(x: mid + s.center.x, y: s.center.y) }
            func path(through range: Range<Int>) -> Path {
                var p = Path()
                guard range.count > 1 else { return p }
                p.move(to: point(stops[range.lowerBound]))
                for i in range.dropFirst() {
                    let a = point(stops[i - 1]), b = point(stops[i])
                    let dy = (b.y - a.y) * 0.55
                    p.addCurve(to: b, control1: CGPoint(x: a.x, y: a.y + dy), control2: CGPoint(x: b.x, y: b.y - dy))
                }
                return p
            }
            let dots = StrokeStyle(lineWidth: 3.5, lineCap: .round, dash: [0.1, 11])
            context.stroke(path(through: 0..<stops.count), with: .color(.primary.opacity(0.16)), style: dots)
            if currentIndex > 0 {
                context.stroke(path(through: 0..<(currentIndex + 1)), with: .color(.cogniAccent), style: dots)
            }
        }
        .allowsHitTesting(false)
    }
}

private struct WeekDivider: View {
    let week: Int

    var body: some View {
        let theme = AppModel.weekThemes[week - 1]
        HStack(spacing: 12) {
            Rectangle().fill(Color.cogniAccent.opacity(0.35)).frame(height: 1)
            Eyebrow("Week \(week) · \(theme.name)", tint: .cogniAccent)
                .fixedSize()
            Rectangle().fill(Color.cogniAccent.opacity(0.35)).frame(height: 1)
        }
        .padding(.horizontal, 8)
    }
}

private struct GatePill: View {
    var body: some View {
        HStack(spacing: 12) {
            Rectangle().fill(.primary.opacity(0.12)).frame(height: 1)
            Label("Cogni Pass from here", systemImage: "lock.fill")
                .font(.caption.weight(.medium))
                .kerning(0.6)
                .textCase(.uppercase)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(.card, in: Capsule())
                .overlay(Capsule().strokeBorder(.primary.opacity(0.1)))
                .fixedSize()
            Rectangle().fill(.primary.opacity(0.12)).frame(height: 1)
        }
    }
}

// One row of the road: the hexagon stop placed on the wave, title beside it.
private struct StopRow: View {
    @Environment(AppModel.self) private var model
    let stop: RoadStop
    @Binding var selected: PlanStep?

    var body: some View {
        GeometryReader { geo in
            let mid = geo.size.width / 2
            let x = mid + stop.center.x
            let onLeft = stop.center.x > 0   // stop is right of centre → title on the left
            let cy = stop.headroom + Road.rowHeight / 2
            ZStack {
                switch stop.kind {
                case .step(let step):
                    let isCurrent = stop.stepIndex == model.currentStepIndex && !model.finished
                    let needsPass = model.stepNeedsPass(step)
                    Button { selected = step } label: {
                        HexNode(state: step.done ? .done : isCurrent ? .current(locked: needsPass) : .locked, size: stop.size)
                    }
                    .buttonStyle(.plain)
                    .position(x: x, y: cy)
                    .accessibilityLabel("Step \(stop.stepIndex.map { $0 + 1 } ?? 0): \(step.title)\(needsPass ? ", Cogni Pass" : "")")

                    if isCurrent {
                        Text("You're here")
                            .font(.caption2.weight(.medium))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 10).padding(.vertical, 5)
                            .background(Color.cogniAccent, in: Capsule())
                            .position(x: x, y: cy - stop.size / 2 - 16)
                    }

                    Text(step.title)
                        .font(isCurrent ? .subheadline.weight(.bold) : .footnote.weight(.medium))
                        .foregroundStyle(step.done || isCurrent ? .primary : .secondary)
                        .multilineTextAlignment(onLeft ? .trailing : .leading)
                        .frame(width: 128, alignment: onLeft ? .trailing : .leading)
                        .position(x: onLeft ? x - stop.size / 2 - 76 : x + stop.size / 2 + 76, y: cy)
                        .allowsHitTesting(false)

                case .recap(let week):
                    let complete = model.steps.filter { $0.week == week }.allSatisfy(\.done)
                    HexNode(state: complete ? .recapDone : .recap, size: stop.size)
                        .position(x: x, y: cy)
                    Text("Week \(week) recap")
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(.muted)
                        .frame(width: 128, alignment: onLeft ? .trailing : .leading)
                        .position(x: onLeft ? x - stop.size / 2 - 76 : x + stop.size / 2 + 76, y: cy)
                }
            }
        }
    }
}

// MARK: - Hexagon stop

enum HexState {
    case locked, done, recap, recapDone
    case current(locked: Bool)
}

struct HexNode: View {
    let state: HexState
    let size: CGFloat

    private var lipDrop: CGFloat { size * 0.1 }

    var body: some View {
        ZStack {
            RoundedHexagon()
                .fill(lipColor)
                .offset(y: lipDrop)
            RoundedHexagon()
                .fill(.card)
            RoundedHexagon()
                .fill(faceStyle)
            Image(systemName: symbol)
                .font(.system(size: size * 0.34, weight: .semibold))
                .foregroundStyle(iconColor)
        }
        .frame(width: size, height: size)

    }

    private var symbol: String {
        switch state {
        case .locked: "lock.fill"
        case .done: "checkmark"
        case .recap: "flag.fill"
        case .recapDone: "trophy.fill"
        case .current(let locked): locked ? "lock.fill" : "play.fill"
        }
    }

    private var faceStyle: AnyShapeStyle {
        switch state {
        case .locked, .recap: AnyShapeStyle(Color.cogniRaised)
        case .done, .recapDone: AnyShapeStyle(Color.cogniAccent.opacity(0.16))
        case .current: AnyShapeStyle(Color.cogniAccent)
        }
    }

    private var lipColor: Color {
        switch state {
        case .locked, .recap: Color.cogniLine
        case .done, .recapDone: Color.cogniAccent.opacity(0.4)
        case .current: .cogniAccentDeep
        }
    }

    private var iconColor: Color {
        switch state {
        case .locked, .recap: .cogniMuted
        case .done, .recapDone: .cogniAccent
        case .current: .cogniOnAccent
        }
    }

    private var glow: Color {
        if case .current = state { return Color.cogniAccent.opacity(0.45) }
        return .clear
    }
}

// Flat-topped hexagon with rounded corners, like the web's HEX_PATH.
struct RoundedHexagon: Shape {
    var cornerRadius: CGFloat = 10

    func path(in rect: CGRect) -> Path {
        let c = CGPoint(x: rect.midX, y: rect.midY)
        let radius = min(rect.width, rect.height) / 2
        let pts = (0..<6).map { i -> CGPoint in
            let a = CGFloat(i) * .pi / 3
            return CGPoint(x: c.x + radius * cos(a), y: c.y + radius * sin(a))
        }
        func towards(_ from: CGPoint, _ to: CGPoint, _ d: CGFloat) -> CGPoint {
            let dx = to.x - from.x, dy = to.y - from.y
            let len = max(sqrt(dx * dx + dy * dy), 0.001)
            return CGPoint(x: from.x + dx / len * d, y: from.y + dy / len * d)
        }
        var p = Path()
        for i in 0..<6 {
            let prev = pts[(i + 5) % 6], cur = pts[i], next = pts[(i + 1) % 6]
            let a = towards(cur, prev, cornerRadius)
            let b = towards(cur, next, cornerRadius)
            if i == 0 { p.move(to: a) } else { p.addLine(to: a) }
            p.addQuadCurve(to: b, control: cur)
        }
        p.closeSubpath()
        return p
    }
}

// MARK: - Step sheet

private struct StepSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let step: PlanStep

    var body: some View {
        let needsPass = model.stepNeedsPass(step)
        let index = model.steps.firstIndex(of: step) ?? 0
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                Eyebrow("Step \(index + 1) of \(model.steps.count)\(step.done ? " · Done" : needsPass ? " · Pass" : "")", tint: .cogniAccent)
                Text(step.title).font(.labTitle)
                Text(step.kind == .train
                     ? "\(step.exercises.count) exercises · ~\(step.minutes) min"
                     : "About \(step.minutes) minutes")
                    .foregroundStyle(.muted)
                if !step.exercises.isEmpty {
                    HStack(spacing: 8) {
                        ForEach(step.exercises, id: \.self) { Pill($0) }
                    }
                }
                if needsPass {
                    Text("\(AppModel.planName) is part of Cogni Pass: every training step and the retest.")
                        .font(.subheadline)
                        .foregroundStyle(.muted)
                }
                Spacer()
                if step.done {
                    // A finished step has nothing to start: say so, and offer the way out.
                    Label("Completed", systemImage: "checkmark.circle.fill")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.cogniAccent)
                    Button {
                        dismiss()
                    } label: {
                        Text("Close").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.cogniQuiet)
                } else {
                    Button {
                        if needsPass { model.requestPass(afterDismiss: true) } else { model.startCurrentStep(battery: Battery(rawValue: UserDefaults.standard.string(forKey: "iqBattery") ?? "") ?? .full) }
                        dismiss()
                    } label: {
                        Label(needsPass ? "Get Cogni Pass" : step.kind == .iq ? "Take the IQ test" : step.kind == .retest ? "Retake the IQ test" : "Start",
                              systemImage: needsPass ? "lock.fill" : "arrow.right")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.cogniPill)
                }
            }
            .padding(20)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            }
        }
    }
}

// MARK: - Bottom accessory (lives in the tab bar)

struct PlanStartBar: View {
    @Environment(AppModel.self) private var model
    @Environment(\.tabViewBottomAccessoryPlacement) private var placement

    var body: some View {
        let step = model.currentStep
        let needsPass = model.stepNeedsPass(step)
        let title = model.finished ? "Plan complete"
            : needsPass ? "Get Cogni Pass"
            : step.kind == .iq ? "Take the IQ test"
            : step.kind == .retest ? "Retake the IQ test"
            : "Start · \(step.title)"
        Button {
            if needsPass { model.requestPass() } else { model.startCurrentStep(battery: Battery(rawValue: UserDefaults.standard.string(forKey: "iqBattery") ?? "") ?? .full) }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: needsPass ? "lock.fill" : "play.fill")
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(.white)
                    .frame(width: 30, height: 30)
                    .background(Color.cogniAccent, in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(title)
                        .font(.subheadline.weight(.medium))
                        .lineLimit(1)
                    if placement != .inline {
                        Text("Step \(model.currentStepIndex + 1) of \(model.steps.count) · \(step.minutes) min")
                            .font(.caption)
                            .foregroundStyle(.muted)
                    }
                }
                Spacer(minLength: 0)
                if placement != .inline {
                    Image(systemName: "arrow.right")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(Color.cogniAccent)
                }
            }
            .padding(.horizontal, 14)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

#Preview {
    PlanView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
