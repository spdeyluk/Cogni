import SwiftUI

// The Exercises tab, like the site's "Explore exercises" page: the category
// chips over the library in the site's order (the tier shows as the bars on
// each card), and the playlists one switch away at the top.
struct ExercisesView: View {
    enum Section: String, CaseIterable, Identifiable {
        case exercises, routines
        var id: String { rawValue }
        var title: String { self == .exercises ? "Exercises" : "Playlists" }
    }

    @Environment(AppModel.self) private var model
    // Launch arguments for screenshots: `-section routines`, `-result nback`.
    @State private var section: Section = Section(rawValue: UserDefaults.standard.string(forKey: "section") ?? "") ?? .exercises
    @State private var resultPreview: Exercise? = AppModel.exercise(UserDefaults.standard.string(forKey: "result") ?? "")

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Picker("Section", selection: $section.animation(.snappy(duration: 0.25))) {
                        ForEach(Section.allCases) { s in
                            Text(s.title).tag(s)
                        }
                    }
                    .pickerStyle(.segmented)
                    switch section {
                    case .exercises: ExerciseLibrary()
                    case .routines: RoutinesList()
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            .background(.screen)
            .navigationTitle("Explore exercises")
            .sheet(item: $resultPreview) { exercise in
                NavigationStack {
                    SessionResultView(exercise: exercise, result: AppModel.sampleResult(for: exercise)) { resultPreview = nil }
                        .navigationTitle("Result")
                        .navigationBarTitleDisplayMode(.inline)
                }
                .presentationDetents([.large])
            }
        }
    }
}

// MARK: - Library

private struct ExerciseLibrary: View {
    @Environment(AppModel.self) private var model
    @State private var selected: Exercise?
    @State private var category: ExerciseCategory = .all
    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ScrollView(.horizontal) {
                HStack(spacing: 6) {
                    ForEach(ExerciseCategory.allCases) { c in
                        Button(c.rawValue) {
                            withAnimation(.snappy(duration: 0.25)) { category = c }
                        }
                        .buttonStyle(ChipButtonStyle(selected: category == c))
                    }
                }
                .padding(.horizontal, 16)
            }
            .scrollIndicators(.hidden)
            .padding(.horizontal, -16)
            LazyVGrid(columns: columns, spacing: 12) {
                ForEach(AppModel.exercises.filter(category.includes)) { exercise in
                    ExerciseCard(exercise: exercise, locked: !exercise.free && !model.hasPass) { selected = exercise }
                }
            }
        }
        .sheet(item: $selected) { exercise in
            ExerciseSheet(exercise: exercise, locked: !exercise.free && !model.hasPass)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }
}

private struct ExerciseCard: View {
    let exercise: Exercise
    let locked: Bool
    var onOpen: () -> Void

    var body: some View {
        Button(action: onOpen) {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    ExerciseTile(symbol: exercise.symbol, locked: locked, size: 40)
                    Spacer()
                    if locked {
                        Image(systemName: "lock.fill")
                            .font(.caption.weight(.medium))
                            .foregroundStyle(.muted)
                    }
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(exercise.tags.joined(separator: " · "))
                        .font(.caption2)
                        .foregroundStyle(.muted)
                    Text(exercise.name)
                        .font(.subheadline.weight(.medium))
                        .lineLimit(2, reservesSpace: true)
                        .multilineTextAlignment(.leading)
                    HStack(spacing: 8) {
                        TierBars(lit: exercise.tier.bars)
                            .accessibilityLabel(exercise.tier.title)
                        Text("\(exercise.minutes) min")
                            .font(.caption)
                            .foregroundStyle(.muted)
                    }
                    .padding(.top, 2)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .cogniCard(padding: 14)
        }
        .buttonStyle(.plain)
    }
}

// The exercise brief. Start runs the exercise; until the games are in, it
// goes straight to a sample result so the whole loop can be felt.
private struct ExerciseSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let exercise: Exercise
    let locked: Bool
    @State private var showResult = false

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    Orb(symbol: exercise.symbol, size: 52)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(exercise.name).font(.labTitle)
                        Text("\(exercise.tags.joined(separator: " · ")) · \(exercise.minutes) min")
                            .font(.subheadline)
                            .foregroundStyle(.muted)
                    }
                }
                Text(exercise.blurb)
                    .font(.subheadline)
                HStack(spacing: 8) {
                    TierBars(lit: exercise.tier.bars)
                    Text("\(exercise.tier.title). \(exercise.tier.blurb)")
                        .font(.caption)
                        .foregroundStyle(.muted)
                }
                VStack(spacing: 0) {
                    row("Your best", locked ? "—" : "\(AppModel.sampleResult(for: exercise).best)")
                    Divider()
                    row("Sessions this week", locked ? "—" : "3")
                    Divider()
                    row("Friends on the ladder", "\(AppModel.friends.count)")
                }
                .cogniCard(padding: 14)
                Spacer()
                if locked {
                    Label("Part of Cogni Pro. Four exercises stay free.", systemImage: "lock.fill")
                        .font(.footnote)
                        .foregroundStyle(.muted)
                }
                Button {
                    if locked { model.requestPass(afterDismiss: true); dismiss() } else { showResult = true }
                } label: {
                    Label(locked ? "Get Cogni Pro" : "Start", systemImage: locked ? "lock.fill" : "arrow.right")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
            }
            .padding(20)
            .background(.screen)
            .navigationTitle("Exercise")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
            .navigationDestination(isPresented: $showResult) {
                SessionResultView(exercise: exercise, result: AppModel.sampleResult(for: exercise)) { dismiss() }
                    .navigationTitle("Result")
                    .navigationBarTitleDisplayMode(.inline)
                    .navigationBarBackButtonHidden()
            }
        }
    }

    private func row(_ label: String, _ value: String) -> some View {
        HStack {
            Text(label).font(.subheadline)
            Spacer()
            Text(value).font(.subheadline.weight(.medium)).monospacedDigit().foregroundStyle(.muted)
        }
        .padding(.vertical, 9)
    }
}

// The site's tier meter: four short bars, 4 lit = Most effective, 2 = Good
// carry-over, 1 = Light work.
struct TierBars: View {
    let lit: Int

    var body: some View {
        HStack(alignment: .bottom, spacing: 2) {
            ForEach(0..<4, id: \.self) { i in
                RoundedRectangle(cornerRadius: 1, style: .continuous)
                    .fill(i < lit ? Color.cogniAccent : Color.cogniLine)
                    .frame(width: 3, height: CGFloat(5 + i * 2))
            }
        }
    }
}

// The small icon square an exercise gets everywhere: teal when open, grey when locked.
private struct ExerciseTile: View {
    let symbol: String
    var locked = false
    var size: CGFloat = 40

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.45, weight: .semibold))
            .foregroundStyle(locked ? AnyShapeStyle(.secondary) : AnyShapeStyle(Color.cogniAccent))
            .frame(width: size, height: size)
            .background(locked ? AnyShapeStyle(.primary.opacity(0.05)) : AnyShapeStyle(Color.cogniAccent.opacity(0.12)),
                        in: .rect(cornerRadius: size * 0.3, style: .continuous))
    }
}

// MARK: - Routines

private struct RoutinesList: View {
    @Environment(AppModel.self) private var model
    @State private var selected: Routine?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Presets").font(.labHeading).padding(.horizontal, 4)
            ForEach(AppModel.routines) { routine in
                RoutineCard(routine: routine, locked: !routine.free && !model.hasPass) { selected = routine }
            }
            Text("Yours").font(.labHeading).padding(.horizontal, 4).padding(.top, 8)
            CreateRoutineRow(locked: !model.hasPass)
        }
        .sheet(item: $selected) { routine in
            RoutineSheet(routine: routine, locked: !routine.free && !model.hasPass)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }
}

private struct RoutineCard: View {
    let routine: Routine
    let locked: Bool
    var onOpen: () -> Void

    var body: some View {
        Button(action: onOpen) {
            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top, spacing: 12) {
                    ExerciseTile(symbol: routine.symbol, locked: locked, size: 44)
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 8) {
                            Text(routine.name).font(.labHeading)
                        }
                        Text(routine.blurb)
                            .font(.subheadline)
                            .foregroundStyle(.muted)
                            .multilineTextAlignment(.leading)
                        Label("\(routine.blocks.count) blocks · \(routine.minutes) min", systemImage: "clock")
                            .font(.caption.weight(.medium))
                            .foregroundStyle(.muted)
                            .padding(.top, 2)
                    }
                    Spacer(minLength: 0)
                    Image(systemName: locked ? "lock.fill" : "chevron.right")
                        .font(.caption.weight(.medium))
                        .foregroundStyle(.faint)
                        .padding(.top, 4)
                }
                HStack(spacing: 6) {
                    ForEach(routine.blocks) { block in
                        if let exercise = AppModel.exercise(block.exerciseId) {
                            ExerciseTile(symbol: exercise.symbol, locked: locked, size: 28)
                        }
                    }
                    Spacer(minLength: 0)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .cogniCard(padding: 16)
        }
        .buttonStyle(.plain)
    }
}

// Custom stacks are a Pass feature on the site too.
private struct CreateRoutineRow: View {
    @Environment(AppModel.self) private var model
    let locked: Bool

    var body: some View {
        Button {
            if locked { model.requestPass() }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: "plus")
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.muted)
                    .frame(width: 44, height: 44)
                    .background(.primary.opacity(0.05), in: .rect(cornerRadius: 13, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Create new playlist").font(.labHeading)
                    Text(locked ? "Your own playlists, with Cogni Pro." : "Your own exercises, back to back.")
                        .font(.subheadline)
                        .foregroundStyle(.muted)
                }
                Spacer()
                Image(systemName: locked ? "lock.fill" : "chevron.right")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.faint)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .cogniCard(padding: 16)
        }
        .buttonStyle(.plain)
    }
}

private struct RoutineSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let routine: Routine
    let locked: Bool

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    HStack(spacing: 14) {
                        Orb(symbol: routine.symbol, size: 52)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(routine.name).font(.labTitle)
                            Text("\(routine.blocks.count) blocks · about \(routine.minutes) minutes")
                                .font(.subheadline)
                                .foregroundStyle(.muted)
                        }
                    }
                    Text(routine.blurb)
                        .font(.subheadline)
                        .foregroundStyle(.muted)
                    VStack(spacing: 0) {
                        ForEach(Array(routine.blocks.enumerated()), id: \.element.id) { i, block in
                            if let exercise = AppModel.exercise(block.exerciseId) {
                                HStack(spacing: 12) {
                                    Text("\(i + 1)")
                                        .font(.caption.weight(.medium))
                                        .monospacedDigit()
                                        .foregroundStyle(.muted)
                                        .frame(width: 16)
                                    ExerciseTile(symbol: exercise.symbol, locked: locked, size: 32)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(exercise.name).font(.subheadline.weight(.medium))
                                        Text(exercise.domain).font(.caption).foregroundStyle(.muted)
                                    }
                                    Spacer()
                                    Text("\(block.minutes) min")
                                        .font(.subheadline)
                                        .monospacedDigit()
                                        .foregroundStyle(.muted)
                                }
                                .padding(.vertical, 9)
                                if i < routine.blocks.count - 1 {
                                    Divider().padding(.leading, 28)
                                }
                            }
                        }
                    }
                    .cogniCard(padding: 14)
                    if locked {
                        Label("This routine is part of Cogni Pro. The Daily detox is free.", systemImage: "lock.fill")
                            .font(.footnote)
                            .foregroundStyle(.muted)
                    }
                    Button {
                        if locked { model.requestPass(afterDismiss: true) }
                        dismiss()
                    } label: {
                        Label(locked ? "Get Cogni Pro" : "Start routine", systemImage: locked ? "lock.fill" : "arrow.right")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.cogniPill)
                    .padding(.top, 4)
                }
                .padding(20)
            }
            .background(.screen)
            .navigationTitle("Playlist")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
        }
    }
}

#Preview {
    ExercisesView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
