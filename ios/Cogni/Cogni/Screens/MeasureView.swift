import SwiftUI

// My brain › Measure, as the site runs it (main.js renderMeasurementSales,
// the measurement board, renderSubtestDetail):
//  • nothing taken yet: the measurement explained, its three parts, Start;
//  • an attempt under way: the board — the lifestyle questions and the six
//    subtests grouped by index, in any order, each one sitting;
//  • a finished measurement on record: take it again, and the previous scores.
struct MeasureSection: View {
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

    private var sales: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 12) {
                Text("The cognitive measurement.")
                    .font(.labHero)
                    .fixedSize(horizontal: false, vertical: true)
                Text("One sitting that measures how your mind works today. You get your IQ, the score behind every ability and your brain age, and every retest shows how it changes.")
                    .font(.labBody)
                    .foregroundStyle(.muted)
                VStack(spacing: 0) {
                    partRow(1, "About you", model.aboutDone ? "Done" : "\(Survey.aboutYou.count) questions · 1 min")
                    Divider()
                    partRow(2, "Lifestyle", "Sleep, food, exercise · 1 min")
                    Divider()
                    partRow(3, "IQ test", "\(Measurement.subtests.count) subtests · ~\(Measurement.totalMinutes) min")
                }
                .padding(.top, 4)
                Button { startMeasurement() } label: {
                    Text("Start the measurement").frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
                .padding(.top, 4)
                Text("Free to take. Not a clinical or diagnostic assessment.")
                    .font(.caption)
                    .foregroundStyle(.muted)
            }
            .cogniCard()

            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Text("Where will you land?").font(.labHeading)
                    Spacer()
                    Text("IQ scale · average 100").font(.caption).foregroundStyle(.muted)
                }
                IQCurve()
                    .frame(height: 150)
                HStack(spacing: 8) {
                    teaser("IQ", "117")
                    teaser("Brain age", "27")
                    teaser("Abilities", "■■■")
                }
            }
            .cogniCard()
        }
    }

    private func partRow(_ n: Int, _ name: String, _ meta: String) -> some View {
        HStack(spacing: 12) {
            Text(verbatim: "\(n)")
                .font(.caption.weight(.medium).monospacedDigit())
                .foregroundStyle(.muted)
                .frame(width: 24, height: 24)
                .background(.raised, in: Circle())
            Text(name).font(.subheadline.weight(.medium))
            Spacer()
            Text(meta).font(.subheadline).foregroundStyle(.muted)
        }
        .padding(.vertical, 10)
    }

    private func teaser(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(.muted)
            Text(verbatim: value)
                .font(.system(size: 22, weight: .regular).monospacedDigit())
                .blur(radius: 5)
                .accessibilityHidden(true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.raised, in: .rect(cornerRadius: 12, style: .continuous))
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

        boardSection("Lifestyle", "Sleep · food · exercise") {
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
                boardSection(ability.title, Measurement.chc(ability)) {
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
                Text(meta).font(.labTag).foregroundStyle(.muted)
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
            VStack(alignment: .leading, spacing: 10) {
                Eyebrow("Cogni IQ Test")
                Text(model.testDueThisMonth ? "Your \(Date.now.monthName) test is due" : "Take the test again")
                    .font(.labTitle)
                Text("Same six subtests, in any order. Every retest shows how your mind changes.")
                    .font(.subheadline)
                    .foregroundStyle(.muted)
                Button { startMeasurement() } label: {
                    Text("Start new test").frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
                .padding(.top, 4)
            }
            .cogniCard()

            VStack(alignment: .leading, spacing: 10) {
                Text("Previous scores").font(.labHeading)
                ForEach(model.sittings.sorted { $0.date > $1.date }) { sitting in
                    Button { if let r = sitting.report { shownReport = r } } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(verbatim: "IQ \(sitting.score)").font(.subheadline.weight(.medium))
                                Text("\(sitting.indices.count) of 6 abilities · \(sitting.date.shortDay)")
                                    .font(.caption).foregroundStyle(.muted)
                            }
                            Spacer()
                            Text(sitting.descriptor).font(.caption).foregroundStyle(.muted)
                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.faint)
                                .opacity(sitting.report == nil ? 0 : 1)
                        }
                        .padding(.vertical, 4)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            .cogniCard()
        }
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
        return result.score.map { "Completed · \(spec.ability.short) \($0)" } ?? "Completed"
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
    private struct Mark { let iq: Double; let label: String; let row: Int; let leading: Bool }
    private let marks = [
        Mark(iq: 100, label: "Average adult", row: 0, leading: false),
        Mark(iq: 105, label: "Kim Kardashian", row: 1, leading: true),
        Mark(iq: 155, label: "Elon Musk", row: 0, leading: false)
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
                    let labelY = 6 + Double(m.row) * 18
                    Path { p in
                        p.move(to: CGPoint(x: x(m.iq), y: labelY + 14))
                        p.addLine(to: CGPoint(x: x(m.iq), y: y(m.iq)))
                    }
                    .stroke(Color.cogniFaint, style: StrokeStyle(lineWidth: 1, dash: [2, 2]))
                    Circle().fill(Color.cogniInk).frame(width: 5, height: 5)
                        .position(x: x(m.iq), y: y(m.iq))
                    Text("\(m.label) \(Text(verbatim: "\(Int(m.iq))").foregroundStyle(Color.cogniMuted))")
                        .font(.caption2)
                        .fixedSize()
                        .frame(width: 160, alignment: m.leading ? .leading : .trailing)
                        .position(x: m.leading ? x(m.iq) + 80 - 3 : x(m.iq) - 80 + 3, y: labelY + 6)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("IQ scale with average 100. Average adult 100, Kim Kardashian 105, Elon Musk 155.")
    }
}
