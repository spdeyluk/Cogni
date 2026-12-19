import SwiftUI

// Home, the first tab: what to do today. The site's phone home (renderPlayHome
// in src/app/main.js): the streak, today's minutes against the 20-minute daily
// goal, and the Recommended shortlist (homeRecommendedIds), with anything
// already trained today sinking to the bottom. The person and their history
// live on My brain; the full catalogue on Exercises.
struct HomeView: View {
    @Environment(AppModel.self) private var model

    static let dailyGoalMinutes = 20.0
    private let recommendedIds = ["nback", "rrt", "mentalmath", "fallacy"]

    private var greeting: String {
        let hour = Calendar.current.component(.hour, from: .now)
        let part = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
        return model.displayName == "Guest" ? part : "\(part), \(model.displayName)"
    }

    private var todayRecords: [ExerciseRecord] {
        model.exerciseSessions.filter { Calendar.current.isDateInToday($0.date) }
    }

    private var recommendations: [(exercise: Exercise, doneToday: Bool)] {
        let done = Set(todayRecords.map(\.exerciseId))
        return recommendedIds
            .compactMap { AppModel.exercise($0) }
            .map { ($0, done.contains($0.id)) }
            .sorted { !$0.doneToday && $1.doneToday }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    TodayCard(
                        minutes: todayRecords.reduce(0) { $0 + Double($1.durationMs) / 60_000 },
                        goal: Self.dailyGoalMinutes,
                        streak: model.dayStreak,
                        activeDays: model.activeDays,
                        next: recommendations.first { !$0.doneToday }?.exercise ?? recommendations.first?.exercise
                    )
                    if model.testDueThisMonth {
                        MeasurementDueCard(firstTime: model.latest == nil)
                    }
                    RecommendedList(items: recommendations)
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            .background(Color.screen.ignoresSafeArea())
            .navigationTitle(greeting)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Text(Date.now.formatted(.dateTime.weekday(.wide).day().month(.wide)))
                        .font(.subheadline)
                        .foregroundStyle(.muted)
                        .fixedSize()
                }
                .sharedBackgroundVisibility(.hidden)
                ToolbarItem(placement: .topBarTrailing) {
                    Label("\(model.dayStreak)", systemImage: "flame.fill")
                        .labelStyle(.titleAndIcon)
                        .font(.subheadline.weight(.medium).monospacedDigit())
                        .foregroundStyle(model.dayStreak > 0 ? Color.cogniInk : Color.cogniMuted)
                        .accessibilityLabel("\(model.dayStreak) day streak")
                }
            }
        }
    }
}

// Today's minutes against the goal as a ring, this week's trained days as a
// row of dots, and one Start for the next recommended exercise.
private struct TodayCard: View {
    @Environment(AppModel.self) private var model
    let minutes: Double
    let goal: Double
    let streak: Int
    let activeDays: Set<Date>
    let next: Exercise?

    private var fraction: Double { min(1, minutes / goal) }

    private var week: [Date] {
        let cal = Calendar.current
        let start = cal.dateInterval(of: .weekOfYear, for: .now)?.start ?? cal.startOfDay(for: .now)
        return (0..<7).compactMap { cal.date(byAdding: .day, value: $0, to: start) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 18) {
                ZStack {
                    Circle().stroke(Color.cogniRaised, lineWidth: 7)
                    Circle()
                        .trim(from: 0, to: fraction)
                        .stroke(Color.cogniAccent, style: StrokeStyle(lineWidth: 7, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                        .animation(.easeOut(duration: 0.6), value: fraction)
                    VStack(spacing: 0) {
                        Text(verbatim: "\(Int(minutes.rounded()))")
                            .font(.system(size: 24, weight: .regular).monospacedDigit())
                            .foregroundStyle(.ink)
                        Text("min").font(.caption2).foregroundStyle(.muted)
                    }
                }
                .frame(width: 78, height: 78)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(Int(minutes.rounded())) of \(Int(goal)) minutes today")

                VStack(alignment: .leading, spacing: 4) {
                    Eyebrow("Today")
                    Text(headline).font(.labHeading).foregroundStyle(.ink)
                    Text(subline)
                        .font(.subheadline)
                        .foregroundStyle(.muted)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }

            HStack(spacing: 0) {
                ForEach(week, id: \.self) { day in
                    let trained = activeDays.contains(Calendar.current.startOfDay(for: day))
                    let isToday = Calendar.current.isDateInToday(day)
                    VStack(spacing: 6) {
                        Text(day.formatted(.dateTime.weekday(.narrow)))
                            .font(.caption2.weight(isToday ? .semibold : .regular))
                            .foregroundStyle(isToday ? Color.cogniInk : Color.cogniMuted)
                        Circle()
                            .fill(trained ? Color.cogniAccent : Color.cogniRaised)
                            .frame(width: 10, height: 10)
                            .overlay {
                                if isToday && !trained {
                                    Circle().strokeBorder(Color.cogniMuted, lineWidth: 1)
                                }
                            }
                    }
                    .frame(maxWidth: .infinity)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Trained \(week.filter { activeDays.contains(Calendar.current.startOfDay(for: $0)) }.count) days this week")

            if let next {
                Button {
                    model.activePlay = .single(next.id)
                } label: {
                    Text(minutes >= goal ? "Keep going: \(next.name)" : "Start \(next.name)")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
            }
        }
        .cogniCard()
    }

    private var headline: String {
        if minutes >= goal { return "Goal reached" }
        if minutes == 0 { return "\(Int(goal)) minutes today" }
        return "\(Int((goal - minutes).rounded(.up))) minutes to go"
    }

    private var subline: String {
        if minutes >= goal { return "\(Int(minutes.rounded())) minutes trained. Anything more is a bonus." }
        if minutes > 0, streak > 0 { return "Day \(streak) of your streak." }
        if streak > 0 { return "Train today to keep your \(streak)-day streak." }
        return "A short daily session is what moves the numbers."
    }
}

// This month's measurement: shown until it's taken, like the site's due card.
private struct MeasurementDueCard: View {
    @Environment(AppModel.self) private var model
    let firstTime: Bool

    var body: some View {
        Button { model.openMeasure = true } label: {
            HStack(spacing: 14) {
                Image(systemName: "brain.head.profile")
                    .font(.system(size: 18, weight: .medium))
                    .foregroundStyle(Color.cogniOnAccent)
                    .frame(width: 44, height: 44)
                    .background(Color.cogniAccent, in: .rect(cornerRadius: 12, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text(firstTime ? "Take your first measurement" : "Your \(Date.now.monthName) measurement is due")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.ink)
                        .multilineTextAlignment(.leading)
                    Text(firstTime ? "Find your IQ and your brain age." : "Same test, one sitting. See what changed.")
                        .font(.caption)
                        .foregroundStyle(.muted)
                        .multilineTextAlignment(.leading)
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.faint)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .cogniCard(padding: 14)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}

// The shortlist: four exercises with the best evidence plus mental math.
// Done today moves down and shows a check, so the list stays a stable four.
private struct RecommendedList: View {
    @Environment(AppModel.self) private var model
    let items: [(exercise: Exercise, doneToday: Bool)]

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text("Recommended").font(.labHeading).foregroundStyle(.ink)
                Spacer()
                Button("All exercises") { model.openExercises = true }
                    .font(.subheadline)
                    .foregroundStyle(.muted)
            }
            .padding(.horizontal, 4)
            .padding(.top, 6)

            VStack(spacing: 0) {
                ForEach(Array(items.enumerated()), id: \.element.exercise.id) { i, item in
                    Button { model.activePlay = .single(item.exercise.id) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: item.exercise.symbol)
                                .font(.system(size: 15, weight: .medium))
                                .foregroundStyle(Color.cogniAccent)
                                .frame(width: 38, height: 38)
                                .background(Color.cogniRaised, in: .rect(cornerRadius: 10, style: .continuous))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.exercise.name)
                                    .font(.subheadline.weight(.medium))
                                    .foregroundStyle(.ink)
                                    .lineLimit(1)
                                HStack(spacing: 6) {
                                    TierBars(lit: item.exercise.tier.bars)
                                        .accessibilityLabel(item.exercise.tier.title)
                                    Text("\(item.exercise.domain) · \(item.exercise.minutes) min")
                                        .font(.caption)
                                        .foregroundStyle(.muted)
                                }
                            }
                            Spacer(minLength: 8)
                            if item.doneToday {
                                Label("Done", systemImage: "checkmark")
                                    .labelStyle(.iconOnly)
                                    .font(.system(size: 13, weight: .semibold))
                                    .foregroundStyle(.muted)
                                    .accessibilityLabel("Done today")
                            } else {
                                Image(systemName: "play.fill")
                                    .font(.system(size: 11))
                                    .foregroundStyle(.muted)
                            }
                        }
                        .padding(.vertical, 11)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    if i < items.count - 1 { Divider().padding(.leading, 50) }
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 3)
            .background(Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
        }
    }
}

#Preview {
    HomeView()
        .environment(AppModel())
}
