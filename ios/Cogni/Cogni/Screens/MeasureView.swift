import SwiftUI

// My brain › Measure, as the site runs it (main.js renderMeasurementSales,
// the measurement board, renderSubtestDetail):
//  • nothing taken yet: the measurement explained, its three parts, Start;
//  • an attempt under way: the board — the lifestyle questions and the six
//    subtests grouped by index, in any order, each one sitting;
//  • a finished measurement on record: take it again, and the previous scores.
struct MeasureSection: View {
    /// Height of the visible page, so the start screen can fill it exactly.
    var viewport: CGFloat = 0
    @Environment(AppModel.self) private var model

    private enum AfterSurvey { case startAttempt, nothing, finish }

    @State private var survey: SurveyKind?
    @State private var afterSurvey: AfterSurvey = .nothing
    @State private var detail: SubtestSpec?
    @State private var running: SubtestSpec?
    @State private var shownReport: SittingReport?
    @State private var confirmEnd = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let attempt = model.attempt {
                board(attempt)
            } else if model.sittings.isEmpty {
                sales
            } else {
                hub
            }
        }
        .sheet(item: $detail) { spec in
            SubtestDetailSheet(spec: spec, result: model.attempt?.result(for: spec.id)) {
                let picked = spec
                Task { @MainActor in
                    try? await Task.sleep(for: .milliseconds(450))
                    running = picked
                }
            }
            .presentationDetents([.large])
            .presentationDragIndicator(.visible)
        }
        .fullScreenCover(item: $running) { spec in
            TestRunnerView(battery: Measurement.battery, only: spec.id, avoidIds: model.avoidIds) { session in
                running = nil
                model.recordSubtest(from: session)
            }
        }
        .fullScreenCover(item: $survey) { kind in
            SurveyView(kind: kind,
                       initial: kind == .about ? model.answers.about.mapValues { [$0] } : model.answers.lifestyle,
                       onDone: { answers in
                           survey = nil
                           if kind == .about {
                               model.saveAbout(answers.compactMapValues(\.first))
                           } else {
                               model.saveLifestyle(answers)
                           }
                           switch afterSurvey {
                           case .startAttempt: model.startAttempt()
                           case .finish: finish()
                           case .nothing: break
                           }
                           afterSurvey = .nothing
                       },
                       onCancel: { survey = nil; afterSurvey = .nothing })
        }
        .sheet(item: $shownReport) { report in
            NavigationStack {
                TestResultView(report: report)
                    .navigationTitle("Your report")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) { Button("Done") { shownReport = nil } }
                    }
            }
        }
        .confirmationDialog("End this test?", isPresented: $confirmEnd, titleVisibility: .visible) {
            Button("End test", role: .destructive) { withAnimation(.snappy) { model.discardAttempt() } }
            Button("Keep going", role: .cancel) {}
        } message: {
            Text("The subtests you've done in this attempt are thrown away. Your earlier results stay.")
        }
    }

    // MARK: Actions

    private func startMeasurement() {
        if model.aboutDone {
            withAnimation(.snappy) { model.startAttempt() }
        } else {
            afterSurvey = .startAttempt
            survey = .about
        }
    }

    private func getResults() {
        if model.attempt?.lifestyleAt == nil {
            // Skipped the lifestyle questions: asked once, before the result.
            afterSurvey = .finish
            survey = .lifestyle
        } else {
            finish()
        }
    }

    private func finish() {
        guard let report = model.finishAttempt() else { return }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(450))
            shownReport = report
        }
    }

    // MARK: Nothing taken yet
    //
    // The start screen (owner, 2026-12-26): one screen with no scrolling,
    // built like a paywall. What the measurement is in a sentence, one strong
    // picture (the IQ curve in the travelling-light box, with "you" still
    // moving along it), what the report contains, and Start pinned at the
    // bottom. The picture takes whatever height the phone has to spare; on a
    // small phone or at large text sizes the page grows and scrolls instead
    // of cutting anything off. Every line in the list is something the report
    // really shows (TestResultView, the history, BrainAge).

    private var sales: some View {
        MinHeightLayout(minHeight: viewport) { salesStack }
    }

    private var salesStack: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 6) {
                Text("Cognitive measurement")
                    .font(.system(size: 28, weight: .regular))
                    .foregroundStyle(.ink)
                Text("Your IQ, brain age and six abilities in about \(Measurement.totalMinutes + 2) minutes.")
                    .font(.labBody)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, 4)

            VStack(alignment: .leading, spacing: 8) {
                Text("Where will you land?").font(.labHeading).foregroundStyle(.ink)
                IQCurve(you: true)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .cogniGlowCard(padding: 16)
            .frame(minHeight: 170, maxHeight: 270)
            .layoutPriority(1)
            .padding(.top, 18)

            Grid(alignment: .topLeading, horizontalSpacing: 12, verticalSpacing: 14) {
                ForEach(0..<Self.included.count / 2, id: \.self) { row in
                    GridRow {
                        included(Self.included[row * 2])
                        included(Self.included[row * 2 + 1])
                    }
                }
            }
            .padding(.horizontal, 4)
            .padding(.top, 22)

            Spacer(minLength: 20)

            Button { startMeasurement() } label: {
                Text("Start the measurement").frame(maxWidth: .infinity)
            }
            .buttonStyle(.cogniGlowPill(height: 50))
            Text("Not a clinical or diagnostic assessment.")
                .font(.caption)
                .foregroundStyle(.muted)
                .frame(maxWidth: .infinity)
                .padding(.top, 10)
        }
    }

    /// What a finished measurement gives you, in the order the report shows it.
    private static let included: [(title: String, detail: String)] = [
        ("IQ score", "With its 95% range"),
        ("Percentile", "How rare your score is"),
        ("Brain age", "Against your age group"),
        ("Six abilities", "Each scored on its own"),
        ("Profile", "Strongest and weakest"),
        ("Monthly retest", "Track what changes"),
    ]

    private func included(_ item: (title: String, detail: String)) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: "checkmark")
                .font(.system(size: 11, weight: .bold))
                .foregroundStyle(Color.cogniSwitch)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
                Text(item.title).font(.subheadline.weight(.medium)).foregroundStyle(.ink)
                Text(item.detail).font(.footnote).foregroundStyle(.muted)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    // The top of the page once there is a measurement on record.
    private func header(_ latest: Sitting) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            VStack(alignment: .leading, spacing: 8) {
                Text("Cognitive measurement")
                    .font(.system(size: 28, weight: .regular))
                    .foregroundStyle(.ink)
                Text(summary(latest))
                    .font(.labBody)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Readings(cells: [
                ("IQ", "\(latest.score)"),
                ("Brain age", model.brainAge.map { "\($0.age)" } ?? "—"),
                ("Percentile", Self.ordinal(latest.percentile)),
            ])
            VStack(alignment: .leading, spacing: 10) {
                Button { startMeasurement() } label: {
                    Text("Start a new measurement").frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniGlowPill(onCard: true))
                Text("About \(Measurement.totalMinutes + 2) minutes. Not a clinical or diagnostic assessment.")
                    .font(.caption)
                    .foregroundStyle(.muted)
            }
        }
        .cogniCard()
    }

    private func summary(_ latest: Sitting) -> String {
        let when = "Measured \(latest.date.formatted(.dateTime.day().month(.wide))). \(latest.descriptor)."
        return model.testDueThisMonth ? "\(when) Your \(Date.now.monthName) measurement is due." : when
    }

    private static func ordinal(_ n: Int) -> String {
        let f = NumberFormatter()
        f.numberStyle = .ordinal
        return f.string(from: NSNumber(value: n)) ?? "\(n)"
    }

    // MARK: Attempt under way

    @ViewBuilder
    private func board(_ attempt: MeasurementAttempt) -> some View {
        let subtests = Measurement.subtests
        let done = subtests.filter { attempt.result(for: $0.id) != nil }.count
        VStack(alignment: .leading, spacing: 8) {
            Eyebrow("Cognitive measurement")
            Text(done == 0 && attempt.lifestyleAt == nil ? "Pick where to start."
                 : done < subtests.count ? "\(done) of \(subtests.count) subtests done." : "Every subtest done.")
                .font(.labHero)
                .fixedSize(horizontal: false, vertical: true)
            Text("The lifestyle questions or any subtest, in any order. Each subtest is one sitting: you can stop early, but you can't come back to it.")
                .font(.labBody)
                .foregroundStyle(.muted)
        }
        .padding(.horizontal, 4)
        .padding(.bottom, 4)

        HStack(spacing: 14) {
            ProgressRing(fraction: Double(done) / Double(max(1, subtests.count)))
                .frame(width: 46, height: 46)
            VStack(alignment: .leading, spacing: 2) {
                Text("Total progress").font(.caption).foregroundStyle(.muted)
                Text(verbatim: "\(done) / \(subtests.count) subtests").font(.labHeading)
            }
            Spacer()
            if done == subtests.count {
                Button("Get results") { getResults() }
                    .buttonStyle(.cogniPill(.compact))
            }
        }
        .cogniCard()

        boardSection("Lifestyle", "Sleep, food, exercise") {
            Button {
                afterSurvey = .nothing
                survey = .lifestyle
            } label: {
                boardRow("Lifestyle questions", trailing: attempt.lifestyleAt == nil ? "~1 min" : nil,
                         mark: attempt.lifestyleAt == nil ? nil : "checkmark")
            }
            .buttonStyle(.plain)
        }

        ForEach(Ability.allCases) { ability in
            let specs = subtests.filter { $0.ability == ability }
            if !specs.isEmpty {
                boardSection(ability.title, "") {
                    ForEach(specs) { spec in
                        let result = attempt.result(for: spec.id)
                        Button { detail = spec } label: {
                            boardRow(spec.name,
                                     trailing: result == nil ? "~\(Measurement.minutes(spec)) min" : nil,
                                     mark: result.map { $0.partial || $0.abandoned ? "circle.lefthalf.filled" : "checkmark" })
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }

        Button("End test") { confirmEnd = true }
            .buttonStyle(.cogniQuiet(.compact))
            .padding(.top, 6)
            .frame(maxWidth: .infinity)
    }

    private func boardSection<Rows: View>(_ title: String, _ meta: String, @ViewBuilder rows: () -> Rows) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Text(title).font(.subheadline.weight(.medium))
                if !meta.isEmpty {
                    Text(meta).font(.caption).foregroundStyle(.muted)
                }
            }
            .padding(.horizontal, 4)
            VStack(spacing: 0) { rows() }
                .cogniCard(padding: 4)
        }
    }

    private func boardRow(_ name: String, trailing: String?, mark: String?) -> some View {
        HStack {
            Text(name).font(.body).foregroundStyle(.ink)
            Spacer()
            if let trailing {
                Text(trailing).font(.subheadline).foregroundStyle(.muted)
            }
            if let mark {
                Image(systemName: mark).font(.subheadline.weight(.medium)).foregroundStyle(Color.cogniAccent)
            }
            Image(systemName: "chevron.right").font(.caption.weight(.medium)).foregroundStyle(.faint)
        }
        .padding(.horizontal, 14)
        .frame(minHeight: 50)
        .contentShape(Rectangle())
    }

    // MARK: Measured before

    private var hub: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let latest = model.latest { header(latest) }
            AbilityPanel(indices: model.latest?.indices ?? [:])

            VStack(alignment: .leading, spacing: 0) {
                Text("History").font(.labHeading)
                    .padding(.bottom, 6)
                let sittings = model.sittings.sorted { $0.date > $1.date }
                ForEach(Array(sittings.enumerated()), id: \.element.id) { index, sitting in
                    if index > 0 {
                        Rectangle().fill(Color.cogniLine).frame(height: 1)
                    }
                    Button { if let r = sitting.report { shownReport = r } } label: {
                        HStack {
                            Text(sitting.date.shortDay)
                                .font(.subheadline.monospacedDigit())
                                .foregroundStyle(.muted)
                                .frame(width: 70, alignment: .leading)
                            Text(verbatim: "IQ \(sitting.score)")
                                .font(.subheadline.weight(.medium).monospacedDigit())
                                .foregroundStyle(.ink)
                                .frame(width: 70, alignment: .leading)
                            Text(sitting.descriptor).font(.subheadline).foregroundStyle(.muted)
                            Spacer()
                            if sitting.report != nil {
                                Image(systemName: "chevron.right")
                                    .font(.caption.weight(.medium))
                                    .foregroundStyle(.faint)
                            }
                        }
                        .padding(.vertical, 11)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .disabled(sitting.report == nil)
                    .accessibilityLabel("\(sitting.date.shortDay), IQ \(sitting.score), \(sitting.descriptor)")
                }
            }
            .cogniCard()
        }
    }
}

// MARK: - Report pieces

// The headline readings side by side, like the vitals at the top of a chart.
// Only shown once there is a measurement.
private struct Readings: View {
    let cells: [(label: String, value: String)]

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(cells.enumerated()), id: \.offset) { index, cell in
                if index > 0 {
                    Rectangle().fill(Color.cogniLine).frame(width: 1).padding(.vertical, 12)
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(cell.label).font(.caption).foregroundStyle(.muted)
                    Text(verbatim: cell.value)
                        .font(.system(size: 28, weight: .light).monospacedDigit())
                        .foregroundStyle(.ink)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(cell.label): \(cell.value)")
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .background(Color.cogniFoot, in: .rect(cornerRadius: 12, style: .continuous))
    }
}

// The six abilities as a lab panel: each on the same 55-145 scale with the
// 85-115 reference band shaded and a tick at 100; the reading is a dot on it.
private struct AbilityPanel: View {
    let indices: [Ability: Int]

    fileprivate static let lo = 55.0, hi = 145.0
    fileprivate static func x(_ score: Double, in width: CGFloat) -> CGFloat {
        CGFloat((min(max(score, lo), hi) - lo) / (hi - lo)) * width
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Abilities")
                .font(.labHeading)
                .padding(.bottom, 6)
            ForEach(Ability.allCases) { ability in
                row(ability)
                Rectangle().fill(Color.cogniLine).frame(height: 1)
            }
            GeometryReader { geo in
                ForEach([70, 85, 100, 115, 130], id: \.self) { mark in
                    Text(verbatim: "\(mark)")
                        .font(.caption2.monospacedDigit())
                        .foregroundStyle(.faint)
                        .fixedSize()
                        .position(x: Self.x(Double(mark), in: geo.size.width), y: 8)
                }
            }
            .frame(height: 16)
            .padding(.top, 8)
            .accessibilityHidden(true)
            Text("Two in three people score inside the shaded band.")
                .font(.caption)
                .foregroundStyle(.muted)
                .padding(.top, 8)
        }
        .cogniCard()
    }

    private func row(_ ability: Ability) -> some View {
        let value = indices[ability]
        return VStack(alignment: .leading, spacing: 9) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(ability.title).font(.subheadline.weight(.medium)).foregroundStyle(.ink)
                Spacer(minLength: 8)
                if let value {
                    Text(Scoring.descriptor(score: value)).font(.caption).foregroundStyle(.muted)
                    Text(verbatim: "\(value)")
                        .font(.subheadline.weight(.medium).monospacedDigit())
                        .foregroundStyle(.ink)
                }
            }
            RangeBar(value: value)
        }
        .padding(.vertical, 12)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(value.map { "\(ability.title): \($0), \(Scoring.descriptor(score: $0))" } ?? ability.title)
    }
}

private struct RangeBar: View {
    var value: Int?

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            ZStack(alignment: .leading) {
                Capsule().fill(Color.cogniLine).frame(height: 4)
                RoundedRectangle(cornerRadius: 2)
                    .fill(Color.cogniFaint.opacity(0.55))
                    .frame(width: AbilityPanel.x(115, in: w) - AbilityPanel.x(85, in: w), height: 4)
                    .offset(x: AbilityPanel.x(85, in: w))
                Rectangle()
                    .fill(Color.cogniMuted)
                    .frame(width: 1, height: 10)
                    .offset(x: AbilityPanel.x(100, in: w) - 0.5)
                if let value {
                    Circle()
                        .fill(Color.cogniInk)
                        .frame(width: 10, height: 10)
                        .overlay(Circle().stroke(Color.cogniCard, lineWidth: 2))
                        .offset(x: AbilityPanel.x(Double(value), in: w) - 5)
                }
            }
            .frame(height: 12)
        }
        .frame(height: 12)
    }
}

// MARK: - Subtest detail (the site's right-hand panel, as a sheet)

private struct SubtestDetailSheet: View {
    @Environment(\.dismiss) private var dismiss
    let spec: SubtestSpec
    let result: SubtestResult?
    var onStart: () -> Void

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Eyebrow(spec.ability.title)
                    Text(spec.name).font(.labTitle)
                    HStack(spacing: 0) {
                        fact("Questions", spec.isSpan ? "Adaptive" : "\(spec.questions ?? 0)")
                        fact("Timing", spec.isSpeed ? "Speeded" : spec.isSpan ? "Untimed" : "\(spec.secondsPerQuestion ?? 45)s each")
                        fact("Length", "~\(Measurement.minutes(spec)) min")
                    }
                    .cogniCard(padding: 14)
                    Text(spec.summary).font(.subheadline)
                    Text(spec.instructions).font(.subheadline).foregroundStyle(.muted)
                    if spec.isSpan {
                        Text("Adaptive length — it grows until you miss twice.").font(.subheadline).foregroundStyle(.muted)
                    }
                    Text("\(Text("One sitting.").fontWeight(.semibold)) You can stop early and whatever you've answered will be scored — but you can't pause it, come back to it, or take it again in this attempt.")
                        .font(.footnote)
                        .foregroundStyle(.muted)
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(.raised, in: .rect(cornerRadius: 12, style: .continuous))
                    Text("No external aids — no calculator, notes, search or AI.")
                        .font(.footnote)
                        .foregroundStyle(.muted)
                }
                .padding(20)
            }
            .background(.screen)
            .safeAreaInset(edge: .bottom) {
                Group {
                    if let result {
                        Label(doneText(result), systemImage: result.partial || result.abandoned ? "circle.lefthalf.filled" : "checkmark")
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(.muted)
                            .frame(maxWidth: .infinity, minHeight: 44)
                    } else {
                        Button {
                            dismiss()
                            onStart()
                        } label: {
                            Text("Start this subtest").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.cogniPill)
                    }
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 10)
                .background(.screen)
            }
            .navigationTitle("Subtest")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            }
        }
    }

    private func doneText(_ result: SubtestResult) -> String {
        if result.partial || result.abandoned { return "Stopped early — scored on \(result.answered) answers" }
        return result.score.map { "Completed, \(spec.ability.short) \($0)" } ?? "Completed"
    }

    private func fact(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(label).font(.caption).foregroundStyle(.muted)
            Text(value).font(.subheadline.weight(.medium))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Pieces

struct ProgressRing: View {
    let fraction: Double

    var body: some View {
        ZStack {
            Circle().stroke(Color.cogniLine, lineWidth: 4)
            Circle()
                .trim(from: 0, to: max(0.001, fraction))
                .stroke(Color.cogniAccent, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                .rotationEffect(.degrees(-90))
                .animation(.easeOut(duration: 0.5), value: fraction)
            Text(verbatim: "\(Int((fraction * 100).rounded()))%")
                .font(.caption2.weight(.medium).monospacedDigit())
        }
    }
}

// The site's IQ curve (iqCompareSvg): the normal curve over 55–160 with the
// public marks. Labels sit on fixed rows so the close pair (100 and 105)
// point away from each other instead of stacking.
struct IQCurve: View {
    /// Shows a marker for the reader, drifting along the curve: not placed yet.
    var you = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// `lift`: how far above its point the label sits. Each label stays by
    /// its own point, however tall the chart is (owner, 2026-12-26: the tail
    /// label hung at the top of the chart, far "off the ground").
    private struct Mark { let iq: Double; let label: String; let lift: Double; let leading: Bool }
    private let marks = [
        Mark(iq: 100, label: "Average", lift: 30, leading: false),
        Mark(iq: 105, label: "Kim Kardashian", lift: 20, leading: true),
        Mark(iq: 155, label: "Elon Musk", lift: 22, leading: false)
    ]
    private let lo = 55.0, hi = 160.0

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width, h = geo.size.height
            let base = h - 4, top = 44.0
            let x = { (iq: Double) in (iq - lo) / (hi - lo) * w }
            let y = { (iq: Double) in base - exp(-pow((iq - 100) / 15, 2) / 2) * (base - top) }
            ZStack(alignment: .topLeading) {
                Path { p in
                    p.move(to: CGPoint(x: 0, y: base))
                    for i in 0...120 {
                        let iq = lo + (hi - lo) * Double(i) / 120
                        p.addLine(to: CGPoint(x: x(iq), y: y(iq)))
                    }
                    p.addLine(to: CGPoint(x: w, y: base))
                }
                .fill(Color.cogniRaised)
                Path { p in
                    for i in 0...120 {
                        let iq = lo + (hi - lo) * Double(i) / 120
                        let pt = CGPoint(x: x(iq), y: y(iq))
                        if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
                    }
                }
                .stroke(Color.cogniFaint, lineWidth: 1.2)
                ForEach(marks.indices, id: \.self) { i in
                    let m = marks[i]
                    let labelY = y(m.iq) - m.lift
                    Path { p in
                        p.move(to: CGPoint(x: x(m.iq), y: labelY + 9))
                        p.addLine(to: CGPoint(x: x(m.iq), y: y(m.iq)))
                    }
                    .stroke(Color.cogniFaint, style: StrokeStyle(lineWidth: 1, dash: [2, 2]))
                    Circle().fill(Color.cogniInk).frame(width: 5, height: 5)
                        .position(x: x(m.iq), y: y(m.iq))
                    Text("\(m.label) \(Text(verbatim: "\(Int(m.iq))").foregroundStyle(Color.cogniMuted))")
                        .font(.caption2)
                        .fixedSize()
                        .frame(width: 160, alignment: m.leading ? .leading : .trailing)
                        .position(x: m.leading ? x(m.iq) + 80 - 3 : x(m.iq) - 80 + 3, y: labelY)
                }
                if you {
                    TimelineView(.animation(minimumInterval: 1.0 / 30, paused: reduceMotion)) { timeline in
                        // Glides between about 80 and 128, one sweep every 11 s.
                        let phase = reduceMotion ? 0.25 : timeline.date.timeIntervalSinceReferenceDate / 11
                        let iq = 104 + 24 * sin(phase * 2 * .pi)
                        ZStack {
                            Circle().fill(Color.cogniInk.opacity(0.16)).frame(width: 24, height: 24)
                            Circle().fill(Color.cogniInk).frame(width: 9, height: 9)
                        }
                        .position(x: x(iq), y: y(iq))
                    }
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("IQ scale. Average 100, Kim Kardashian 105, Elon Musk 155.")
    }
}
