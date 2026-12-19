import SwiftUI

// The My brain tab, the site's /brain page: Overview · Measure · Data in a
// segmented switch under the title (the site's brain tabs), settings behind
// the person button (the site's account card and drawer).
struct MyBrainView: View {
    enum Page: String, CaseIterable, Identifiable {
        case overview, measure, data
        var id: String { rawValue }
        var title: String {
            switch self {
            case .overview: "Overview"
            case .measure: "Measure"
            case .data: "Data"
            }
        }
    }

    @Environment(AppModel.self) private var model
    // `-brain measure|data` opens on that page (screenshots).
    @State private var page: Page = Page(rawValue: UserDefaults.standard.string(forKey: "brain") ?? "") ?? .overview
    @State private var showSettings = UserDefaults.standard.string(forKey: "settings") != nil

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Picker("Page", selection: $page.animation(.snappy(duration: 0.25))) {
                        ForEach(Page.allCases) { Text($0.title).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .padding(.bottom, 4)
                    switch page {
                    case .overview: BrainOverview(onMeasure: { withAnimation(.snappy) { page = .measure } })
                    case .measure: MeasureSection()
                    case .data: BrainData()
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            // `-scroll bottom` opens scrolled to the end (screenshots).
            .defaultScrollAnchor(UserDefaults.standard.string(forKey: "scroll") == "bottom" ? .bottom : .top)
            .background(Color.screen.ignoresSafeArea())
            .navigationTitle("My brain")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Settings", systemImage: "person.crop.circle") { showSettings = true }
                }
            }
            .sheet(isPresented: $showSettings) { SettingsView() }
            .onAppear { consumeOpenMeasure() }
            .onChange(of: model.openMeasure) { _, _ in consumeOpenMeasure() }
        }
    }

    private func consumeOpenMeasure() {
        guard model.openMeasure else { return }
        page = .measure
        // Cleared on the next turn, so the root has seen the request and
        // switched to this tab first (it may come from Home).
        Task { model.openMeasure = false }
    }
}

// MARK: - Overview

private struct BrainOverview: View {
    @Environment(AppModel.self) private var model
    var onMeasure: () -> Void

    var body: some View {
        VStack(spacing: 14) {
            ProfileHero()
            BrainAgeCard(onMeasure: onMeasure)
            if model.exerciseSessions.isEmpty {
                FirstTrainingCard()
            } else {
                ActivityCard(sessionDates: model.exerciseSessions.map(\.date))
                PracticeCard()
            }
        }
    }
}

// The person and their three numbers: a quiet header row, then one strip of
// stats. IQ joins once measured.
private struct ProfileHero: View {
    @Environment(AppModel.self) private var model
    @State private var editing = false

    var body: some View {
        VStack(spacing: 14) {
            HStack(spacing: 14) {
                Circle()
                    .fill(Color.cogniAccent)
                    .frame(width: 52, height: 52)
                    .overlay(
                        Text(String(model.displayName.prefix(1)).uppercased())
                            .font(.system(size: 22, weight: .medium))
                            .foregroundStyle(Color.cogniOnAccent)
                    )
                VStack(alignment: .leading, spacing: 2) {
                    Text(model.displayName).font(.labTitle).foregroundStyle(.ink)
                    Text("@\(model.handle)").font(.subheadline).foregroundStyle(.muted)
                }
                Spacer(minLength: 8)
                Button("Edit") { editing = true }
                    .buttonStyle(.cogniQuiet(.compact))
            }
            HStack(spacing: 0) {
                if let latest = model.latest {
                    stat("\(latest.score)", "IQ")
                    divider
                } else {
                    stat("\(model.sessionsThisWeek())", "This week")
                    divider
                }
                stat("\(model.dayStreak)", "Day streak")
                divider
                stat("\(model.totalXP)", "Points")
            }
            .padding(.vertical, 14)
            .background(Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
        }
        .padding(.top, 4)
        .sheet(isPresented: $editing) { EditProfileSheet() }
    }

    private var divider: some View {
        Rectangle().fill(Color.cogniLine).frame(width: 1, height: 30)
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 3) {
            Text(verbatim: value)
                .font(.system(size: 22, weight: .regular).monospacedDigit())
                .foregroundStyle(.ink)
                .contentTransition(.numericText())
            Text(label).font(.caption).foregroundStyle(.muted)
        }
        .frame(maxWidth: .infinity)
    }
}

// Before the first session: no empty charts, one clear next step. The site's
// home shortlist (homeRecommendedIds), first three.
private struct FirstTrainingCard: View {
    @Environment(AppModel.self) private var model
    private let picks = ["nback", "rrt", "mentalmath"]

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                Eyebrow("Training")
                Text("Start your first exercise").font(.labHeading).foregroundStyle(.ink)
                Text("A few minutes a day. Your streak, activity and progress fill in from here.")
                    .font(.subheadline)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
            VStack(spacing: 0) {
                ForEach(Array(picks.enumerated()), id: \.element) { i, id in
                    if let exercise = AppModel.exercise(id) {
                        Button { model.activePlay = .single(id) } label: {
                            HStack(spacing: 12) {
                                Image(systemName: exercise.symbol)
                                    .font(.system(size: 15, weight: .medium))
                                    .foregroundStyle(Color.cogniAccent)
                                    .frame(width: 36, height: 36)
                                    .background(Color.cogniRaised, in: .rect(cornerRadius: 10, style: .continuous))
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(exercise.name).font(.subheadline.weight(.medium)).foregroundStyle(.ink)
                                    Text("\(exercise.domain) · \(exercise.minutes) min").font(.caption).foregroundStyle(.muted)
                                }
                                Spacer()
                                Image(systemName: "play.fill")
                                    .font(.system(size: 11))
                                    .foregroundStyle(.muted)
                            }
                            .padding(.vertical, 10)
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                        if i < picks.count - 1 { Divider().padding(.leading, 48) }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard()
    }
}

private struct EditProfileSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var handle = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Display name", text: $name)
                        .textContentType(.name)
                    TextField("Username", text: $handle)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                } footer: {
                    Text("Shown on your profile.")
                }
            }
            .navigationTitle("Edit profile")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        let n = name.trimmingCharacters(in: .whitespacesAndNewlines)
                        let h = handle.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "@", with: "")
                        if !n.isEmpty { model.displayName = n }
                        if !h.isEmpty { model.handle = h.lowercased() }
                        dismiss()
                    }
                }
            }
            .onAppear { name = model.displayName; handle = model.handle }
        }
        .presentationDetents([.medium])
    }
}

// Brain age: blurred and rolling until a measurement and the age band exist
// (renderBrainPromo).
private struct BrainAgeCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var onMeasure: () -> Void

    var body: some View {
        let estimate = model.brainAge
        let tested = model.latest != nil
        HStack(alignment: .top, spacing: 14) {
            VStack(spacing: 4) {
                Text("Brain age").font(.caption2).foregroundStyle(.muted)
                if let estimate {
                    Text(verbatim: "\(estimate.age)").font(.system(size: 30).monospacedDigit())
                } else {
                    TimelineView(.periodic(from: .now, by: 1.4)) { context in
                        let n = reduceMotion ? 27 : 18 + Int(context.date.timeIntervalSince1970 / 1.4) % 40
                        Text(verbatim: "\(n)")
                            .font(.system(size: 30).monospacedDigit())
                            .blur(radius: 6)
                            .contentTransition(.numericText())
                            .animation(.easeInOut(duration: 0.4), value: n)
                    }
                    .accessibilityHidden(true)
                }
            }
            .frame(width: 84, height: 84)
            .background(.raised, in: .rect(cornerRadius: 14, style: .continuous))

            VStack(alignment: .leading, spacing: 6) {
                Eyebrow("Cognitive measurement")
                Text(title(estimate, tested: tested)).font(.labHeading)
                Text(copy(estimate, tested: tested))
                    .font(.subheadline)
                    .foregroundStyle(.muted)
                    .fixedSize(horizontal: false, vertical: true)
                Button(estimate == nil ? "Reveal my brain age" : "Measure again", action: onMeasure)
                    .buttonStyle(.cogniPill(.compact))
                    .padding(.top, 4)
            }
            Spacer(minLength: 0)
        }
        .cogniCard()
    }

    private func title(_ e: BrainAge.Estimate?, tested: Bool) -> String {
        if let e { return "Your brain age is \(e.age)" }
        return tested ? "Unlock your brain age" : "Find out your brain age"
    }

    private func copy(_ e: BrainAge.Estimate?, tested: Bool) -> String {
        guard let e else {
            return tested ? "Your next measurement asks your age once, then reveals it."
                          : "An adaptive test of reasoning, memory and speed."
        }
        let diff = e.age - e.mid
        let versus = diff == 0 ? "In line with your age group"
            : "\(abs(diff)) year\(abs(diff) == 1 ? "" : "s") \(diff < 0 ? "younger" : "older") than your age group"
        return "\(versus) (\(BrainAge.bandLabel[e.band] ?? "")). Measured \(e.takenAt.shortDay)."
    }
}

// The site's year of training: 53 weeks × 7 days, greener with more sessions.
private struct ActivityCard: View {
    let sessionDates: [Date]

    var body: some View {
        let calendar = Calendar.current
        let today = calendar.startOfDay(for: .now)
        let counts = Dictionary(grouping: sessionDates.map { calendar.startOfDay(for: $0) }, by: { $0 }).mapValues(\.count)
        let lastYear = counts.filter { $0.key > calendar.date(byAdding: .day, value: -365, to: today)! }
        let sessions = lastYear.values.reduce(0, +)
        VStack(alignment: .leading, spacing: 12) {
            Eyebrow("Activity")
            Text("\(sessions) session\(sessions == 1 ? "" : "s") in the last year").font(.labHeading)
            Canvas { context, size in
                let weeks = 53, gap: CGFloat = 2
                let cell = min((size.width - gap * CGFloat(weeks - 1)) / CGFloat(weeks), (size.height - gap * 6) / 7)
                let weekday = calendar.component(.weekday, from: today) - 1
                for w in 0..<weeks {
                    for d in 0..<7 {
                        let back = (weeks - 1 - w) * 7 + (weekday - d)
                        guard back >= 0, let day = calendar.date(byAdding: .day, value: -back, to: today) else { continue }
                        let n = counts[day] ?? 0
                        let level = n >= 5 ? 1.0 : n >= 3 ? 0.75 : n == 2 ? 0.5 : n == 1 ? 0.3 : 0
                        let rect = CGRect(x: CGFloat(w) * (cell + gap), y: CGFloat(d) * (cell + gap), width: cell, height: cell)
                        let fill = level == 0 ? Color.cogniRaised : Color.cogniAccent.opacity(level)
                        context.fill(Path(roundedRect: rect, cornerRadius: 1.5), with: .color(fill))
                    }
                }
            }
            .frame(height: 64)
            .accessibilityLabel("\(lastYear.count) active days in the last year")
            HStack {
                Text("\(lastYear.count) active day\(lastYear.count == 1 ? "" : "s")").font(.caption).foregroundStyle(.muted)
                Spacer()
                Text("Less").font(.caption2).foregroundStyle(.muted)
                ForEach([0, 0.3, 0.5, 0.75, 1.0], id: \.self) { level in
                    RoundedRectangle(cornerRadius: 1.5)
                        .fill(level == 0 ? Color.cogniRaised : Color.cogniAccent.opacity(level))
                        .frame(width: 9, height: 9)
                }
                Text("More").font(.caption2).foregroundStyle(.muted)
            }
        }
        .cogniCard()
    }
}

// "Where your practice goes": six training areas, each filled by minutes
// trained there weighted by accuracy (the site's rule), scaled to the largest.
private struct PracticeCard: View {
    @Environment(AppModel.self) private var model
    private let areas: [(String, [String])] = [
        ("Focus", ["Focus", "Attention"]), ("Memory", ["Memory"]), ("Speed", ["Speed"]),
        ("Logic", ["Reasoning"]), ("Verbal", ["Verbal"]), ("Math", ["Math"])
    ]

    private var weights: [Double] {
        let raw = areas.map { area in
            model.exerciseSessions.reduce(0.0) { sum, record in
                guard let tags = AppModel.exercise(record.exerciseId)?.tags,
                      tags.contains(where: area.1.contains) else { return sum }
                return sum + max(record.minutes, 0.5) * (record.accuracy ?? 0.7)
            }
        }
        let top = raw.max() ?? 0
        return raw.map { top > 0 ? $0 / top : 0 }
    }

    var body: some View {
        let w = weights
        VStack(alignment: .leading, spacing: 12) {
            Eyebrow("Training")
            Text("Where your practice goes").font(.labHeading).foregroundStyle(.ink)
            VStack(spacing: 9) {
                ForEach(Array(areas.enumerated()), id: \.offset) { i, area in
                    HStack(spacing: 10) {
                        Text(area.0).font(.subheadline).foregroundStyle(.ink).frame(width: 64, alignment: .leading)
                        GeometryReader { proxy in
                            ZStack(alignment: .leading) {
                                Capsule().fill(Color.cogniRaised)
                                Capsule().fill(Color.cogniAccent)
                                    .frame(width: max(w[i] > 0 ? 6 : 0, proxy.size.width * w[i]))
                            }
                        }
                        .frame(height: 6)
                    }
                }
            }
            Text("How much you train each area and how accurately, not a measure of ability. Your measured profile is under Measure.")
                .font(.caption)
                .foregroundStyle(.faint)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard()
    }
}

// MARK: - Data

// The site's training record, from the sessions saved on this iPhone.
private struct BrainData: View {
    private enum Range: String, CaseIterable, Identifiable {
        case day = "Day", week = "Week", month = "Month", all = "All time"
        var id: String { rawValue }
    }
    @Environment(AppModel.self) private var model
    @State private var range: Range = .week

    private var inRange: [ExerciseRecord] {
        let cal = Calendar.current
        let start: Date? = switch range {
        case .day: cal.startOfDay(for: .now)
        case .week: cal.dateInterval(of: .weekOfYear, for: .now)?.start
        case .month: cal.dateInterval(of: .month, for: .now)?.start
        case .all: nil
        }
        guard let start else { return model.exerciseSessions }
        return model.exerciseSessions.filter { $0.date >= start }
    }

    var body: some View {
        let records = inRange
        let minutes = records.reduce(0.0) { $0 + $1.minutes }
        let accuracies = records.compactMap(\.accuracy)
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 12) {
                Text("Training record").font(.labTitle).foregroundStyle(.ink)
                Picker("Range", selection: $range.animation(.snappy(duration: 0.2))) {
                    ForEach(Range.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    metric("Training time", minutes < 1 && minutes > 0 ? "<1 min" : "\(Int(minutes.rounded())) min")
                    metric("Sessions", "\(records.count)")
                    metric("Accuracy", accuracies.isEmpty ? "—" : "\(Int((accuracies.reduce(0, +) / Double(accuracies.count) * 100).rounded()))%")
                    metric("Points earned", "\(records.reduce(0) { $0 + $1.xp })")
                }
            }
            .cogniCard()

            VStack(alignment: .leading, spacing: 4) {
                Text("Progress by exercise").font(.labHeading).foregroundStyle(.ink).padding(.bottom, 6)
                let played = AppModel.exercises.filter { !model.records(for: $0.id).isEmpty }
                if played.isEmpty {
                    Text("Finish an exercise and its best result and trend show up here.")
                        .font(.subheadline)
                        .foregroundStyle(.muted)
                } else {
                    ForEach(Array(played.enumerated()), id: \.element.id) { i, exercise in
                        ExerciseProgressRow(exercise: exercise, records: model.records(for: exercise.id), best: model.bestRecord(for: exercise.id))
                        if i < played.count - 1 { Divider().padding(.leading, 44) }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .cogniCard()
        }
    }

    private func metric(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(.muted)
            Text(verbatim: value).font(.labTitle.monospacedDigit()).foregroundStyle(.ink)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.raised, in: .rect(cornerRadius: 12, style: .continuous))
    }
}

// One exercise: icon, name, best and count, and the last ten scores as a
// sparkline (lower-is-better games are flipped so up is always better).
private struct ExerciseProgressRow: View {
    let exercise: Exercise
    let records: [ExerciseRecord]
    let best: ExerciseRecord?

    var body: some View {
        let scores = records.filter { !$0.endedEarly }.compactMap { r in r.score.map { r.higherIsBetter ? $0 : -$0 } }.suffix(10)
        HStack(spacing: 12) {
            Image(systemName: exercise.symbol)
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(Color.cogniAccent)
                .frame(width: 32, height: 32)
                .background(Color.cogniRaised, in: .rect(cornerRadius: 9, style: .continuous))
            VStack(alignment: .leading, spacing: 1) {
                Text(exercise.name).font(.subheadline.weight(.medium)).foregroundStyle(.ink).lineLimit(1)
                Text("\(best.map { "Best \($0.metricValue)" } ?? "No finished run") · \(records.count) session\(records.count == 1 ? "" : "s")")
                    .font(.caption)
                    .foregroundStyle(.muted)
                    .lineLimit(1)
            }
            Spacer(minLength: 8)
            if scores.count >= 2 {
                Sparkline(values: Array(scores))
                    .frame(width: 64, height: 24)
                    .accessibilityHidden(true)
            }
        }
        .padding(.vertical, 8)
    }
}

private struct Sparkline: View {
    let values: [Double]

    var body: some View {
        Canvas { context, size in
            guard let lo = values.min(), let hi = values.max() else { return }
            let span = hi - lo == 0 ? 1 : hi - lo
            var path = Path()
            for (i, v) in values.enumerated() {
                let point = CGPoint(x: size.width * CGFloat(i) / CGFloat(values.count - 1),
                                    y: size.height - 2 - (size.height - 4) * CGFloat((v - lo) / span))
                if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
            }
            context.stroke(path, with: .color(.cogniAccent), style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
        }
    }
}
