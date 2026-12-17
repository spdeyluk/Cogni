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
    @State private var showSettings = false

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
            // `-scroll bottom` opens scrolled to the end (screenshots of the globe).
            .defaultScrollAnchor(UserDefaults.standard.string(forKey: "scroll") == "bottom" ? .bottom : .top)
            .background {
                ZStack(alignment: .top) {
                    Color.screen
                    DotMatrix().frame(height: 340)
                }
                .ignoresSafeArea()
            }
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
        model.openMeasure = false
        page = .measure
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
            ActivityCard(sessionDates: [])
            PracticeCard()
            WorldCard(iq: model.latest?.score, onTakeTest: onMeasure)
        }
    }
}

// The site's hero: the person, then IQ (once measured), day streak and Cogni XP.
private struct ProfileHero: View {
    @Environment(AppModel.self) private var model
    @State private var editing = false

    var body: some View {
        VStack(spacing: 14) {
            Circle()
                .fill(Color.cogniAccent)
                .frame(width: 64, height: 64)
                .overlay(
                    Text(String(model.displayName.prefix(1)).uppercased())
                        .font(.labTitle)
                        .foregroundStyle(Color.cogniOnAccent)
                )
            VStack(spacing: 2) {
                Text(model.displayName).font(.labTitle)
                Text("@\(model.handle)").font(.subheadline).foregroundStyle(.muted)
            }
            HStack(spacing: 0) {
                if let latest = model.latest {
                    stat("\(latest.score)", "IQ · top \(max(1, 100 - latest.percentile))%")
                }
                stat("0", "Day streak")
                stat("0", "Cogni XP")
            }
            Button("Edit profile") { editing = true }
                .buttonStyle(.cogniQuiet(.compact))
        }
        .frame(maxWidth: .infinity)
        .cogniCard(padding: 20)
        .sheet(isPresented: $editing) { EditProfileSheet() }
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(verbatim: value).font(.labTitle.monospacedDigit())
            Text(label).font(.caption).foregroundStyle(.muted)
        }
        .frame(maxWidth: .infinity)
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
            Text("\(sessions) sessions in the last year").font(.labHeading)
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
                Text("\(lastYear.count) active days").font(.caption).foregroundStyle(.muted)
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

// "Where your practice goes": six training areas, filled by sessions. The app
// doesn't run the exercises yet, so this shows the site's empty state.
private struct PracticeCard: View {
    private let areas = ["Focus", "Memory", "Speed", "Logic", "Verbal", "Math"]

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Eyebrow("Training")
            Text("Where your practice goes").font(.labHeading)
            ForEach(areas, id: \.self) { area in
                HStack(spacing: 10) {
                    Text(area).font(.subheadline).frame(width: 64, alignment: .leading)
                    Capsule().fill(.raised).frame(height: 6)
                }
            }
            Text("Train a few sessions to fill this in.")
                .font(.subheadline)
                .foregroundStyle(.muted)
            Text("Built from how much you train and how accurately — not a measure of ability. Your measured profile is under Measure.")
                .font(.caption)
                .foregroundStyle(.faint)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cogniCard()
    }
}

// MARK: - Data

// The site's training record. Everything is free, so nothing is locked; the
// numbers wait for the exercises to run in the app.
private struct BrainData: View {
    private enum Range: String, CaseIterable, Identifiable {
        case day = "Day", week = "Week", month = "Month", all = "All time"
        var id: String { rawValue }
    }
    @State private var range: Range = .week

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 12) {
                Eyebrow("Exercises")
                Text("Training record").font(.labTitle)
                Picker("Range", selection: $range) {
                    ForEach(Range.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    metric("Training time", "0 min")
                    metric("Sessions", "0")
                    metric("Accuracy", "—")
                    metric("Avg settings weight", "—")
                }
            }
            .cogniCard()

            VStack(alignment: .leading, spacing: 10) {
                Text("Progress by exercise").font(.labHeading)
                ForEach(["nback", "rrt", "cct", "ict"], id: \.self) { id in
                    if let exercise = AppModel.exercise(id) {
                        HStack(spacing: 12) {
                            Image(systemName: exercise.symbol)
                                .foregroundStyle(Color.cogniAccent)
                                .frame(width: 32, height: 32)
                                .background(Color.cogniAccent.opacity(0.12), in: .rect(cornerRadius: 9, style: .continuous))
                            VStack(alignment: .leading, spacing: 1) {
                                Text(exercise.name).font(.subheadline.weight(.medium))
                                Text("No sessions yet").font(.caption).foregroundStyle(.muted)
                            }
                            Spacer()
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
            .cogniCard()
        }
    }

    private func metric(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(.muted)
            Text(verbatim: value).font(.labTitle.monospacedDigit())
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.raised, in: .rect(cornerRadius: 12, style: .continuous))
    }
}
