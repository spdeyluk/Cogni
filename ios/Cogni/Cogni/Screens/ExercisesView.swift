import SwiftUI

// The training tab, like the site's exercise page: the library grouped by
// domain, and the routines (the Daily detox and the other stacks) one switch
// away at the top.
struct ExercisesView: View {
    enum Section: String, CaseIterable, Identifiable {
        case exercises, routines
        var id: String { rawValue }
        var title: String { self == .exercises ? "Exercises" : "Routines" }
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
            .navigationTitle("Exercises")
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
    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            ForEach(ExerciseTier.allCases) { tier in
                VStack(alignment: .leading, spacing: 10) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(tier.title).font(.headline)
                        Text(tier.blurb).font(.caption).foregroundStyle(.secondary)
                    }
                    .padding(.horizontal, 4)
                    LazyVGrid(columns: columns, spacing: 12) {
                        ForEach(AppModel.exercises.filter { $0.tier == tier }) { exercise in
                            ExerciseCard(exercise: exercise, locked: !exercise.free && !model.hasPass) { selected = exercise }
                        }
                    }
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
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)
                    }
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(exercise.name)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                    Text("\(exercise.minutes) min")
                        .font(.caption)
                        .foregroundStyle(.secondary)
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
                    TealOrb(symbol: exercise.symbol, size: 52)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(exercise.name).font(.title3.weight(.semibold))
                        Text("\(exercise.domain) · \(exercise.minutes) min · \(exercise.tier.title)")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                Text(exercise.tier.blurb)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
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
                    Label("Part of Cogni Pass. Four exercises stay free.", systemImage: "lock.fill")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Button {
                    if locked { model.requestPass(afterDismiss: true); dismiss() } else { showResult = true }
                } label: {
                    Label(locked ? "Get Cogni Pass" : "Start", systemImage: locked ? "lock.fill" : "arrow.right")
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
            Text(value).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(.secondary)
        }
        .padding(.vertical, 9)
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
            .foregroundStyle(locked ? AnyShapeStyle(.secondary) : AnyShapeStyle(Color.cogniTeal))
            .frame(width: size, height: size)
            .background(locked ? AnyShapeStyle(.primary.opacity(0.05)) : AnyShapeStyle(Color.cogniTeal.opacity(0.12)),
                        in: .rect(cornerRadius: size * 0.3, style: .continuous))
    }
}

// MARK: - Routines

private struct RoutinesList: View {
    @Environment(AppModel.self) private var model
    @State private var selected: Routine?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Stacks of exercises that run back to back. Pick one, press start, put the phone face down between blocks.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .padding(.horizontal, 4)
            ForEach(AppModel.routines) { routine in
                RoutineCard(routine: routine, locked: !routine.free && !model.hasPass) { selected = routine }
            }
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
                            Text(routine.name).font(.headline)
                            if routine.free { Pill("Free", tint: .cogniTeal) }
                        }
                        Text(routine.blurb)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.leading)
                        Label("\(routine.blocks.count) blocks · \(routine.minutes) min", systemImage: "clock")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .padding(.top, 2)
                    }
                    Spacer(minLength: 0)
                    Image(systemName: locked ? "lock.fill" : "chevron.right")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.tertiary)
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
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(.secondary)
                    .frame(width: 44, height: 44)
                    .background(.primary.opacity(0.05), in: .rect(cornerRadius: 13, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Create a routine").font(.headline)
                    Text(locked ? "Your own training stacks, with Cogni Pass." : "Your own training stack, block by block.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: locked ? "lock.fill" : "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.tertiary)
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
                        TealOrb(symbol: routine.symbol, size: 52)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(routine.name).font(.title3.weight(.semibold))
                            Text("\(routine.blocks.count) blocks · about \(routine.minutes) minutes")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                    }
                    Text(routine.blurb)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    VStack(spacing: 0) {
                        ForEach(Array(routine.blocks.enumerated()), id: \.element.id) { i, block in
                            if let exercise = AppModel.exercise(block.exerciseId) {
                                HStack(spacing: 12) {
                                    Text("\(i + 1)")
                                        .font(.caption.weight(.bold))
                                        .monospacedDigit()
                                        .foregroundStyle(.secondary)
                                        .frame(width: 16)
                                    ExerciseTile(symbol: exercise.symbol, locked: locked, size: 32)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(exercise.name).font(.subheadline.weight(.semibold))
                                        Text(exercise.domain).font(.caption).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Text("\(block.minutes) min")
                                        .font(.subheadline)
                                        .monospacedDigit()
                                        .foregroundStyle(.secondary)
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
                        Label("This routine is part of Cogni Pass. The Daily detox is free.", systemImage: "lock.fill")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    Button {
                        if locked { model.requestPass(afterDismiss: true) }
                        dismiss()
                    } label: {
                        Label(locked ? "Get Cogni Pass" : "Start routine", systemImage: locked ? "lock.fill" : "arrow.right")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.cogniPill)
                    .padding(.top, 4)
                }
                .padding(20)
            }
            .background(.screen)
            .navigationTitle("Routine")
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
        .tint(.cogniTeal)
}
