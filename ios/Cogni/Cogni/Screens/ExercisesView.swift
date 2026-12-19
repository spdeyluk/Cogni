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
    // Launch argument for screenshots: `-section routines`.
    @State private var section: Section = Section(rawValue: UserDefaults.standard.string(forKey: "section") ?? "") ?? .exercises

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
        }
    }
}

// MARK: - Library

private struct ExerciseLibrary: View {
    @Environment(AppModel.self) private var model
    // `-exercise <id>` opens that exercise's sheet (screenshots).
    @State private var selected: Exercise? = AppModel.exercise(UserDefaults.standard.string(forKey: "exercise") ?? "")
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

// The exercise brief: what it trains, your record on it, Start. Start closes
// the sheet and RootView opens the player.
private struct ExerciseSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    let exercise: Exercise
    let locked: Bool

    private var best: ExerciseRecord? { model.bestRecord(for: exercise.id) }
    private var last: ExerciseRecord? { model.records(for: exercise.id).last }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 14) {
                        Orb(symbol: exercise.symbol, size: 52)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(exercise.name).font(.labTitle).foregroundStyle(.ink)
                            Text("\(exercise.tags.joined(separator: " · ")) · \(exercise.minutes) min")
                                .font(.subheadline)
                                .foregroundStyle(.muted)
                        }
                    }
                    Text(exercise.blurb)
                        .font(.labBody)
                        .foregroundStyle(.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        TierBars(lit: exercise.tier.bars)
                        Text("\(exercise.tier.title). \(exercise.tier.blurb)")
                            .font(.caption)
                            .foregroundStyle(.muted)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    VStack(spacing: 0) {
                        row("Your best", best?.metricValue ?? "Not played yet")
                        Divider()
                        row("Sessions this week", "\(model.sessionsThisWeek(for: exercise.id))")
                        Divider()
                        row("Last played", last.map { $0.date.formatted(.relative(presentation: .named)) } ?? "Never")
                    }
                    .cogniCard(padding: 14)
                    if locked {
                        Label("Part of Cogni Pro. Four exercises stay free.", systemImage: "lock.fill")
                            .font(.footnote)
                            .foregroundStyle(.muted)
                    }
                }
                .padding(20)
            }
            .scrollBounceBehavior(.basedOnSize)
            .safeAreaInset(edge: .bottom) {
                Button {
                    if locked { model.requestPass(afterDismiss: true); dismiss() } else { start() }
                } label: {
                    Text(locked ? "Get Cogni Pro" : "Start").frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
                .padding(.horizontal, 20)
                .padding(.bottom, 8)
            }
            .background(.screen)
            .navigationTitle("Exercise")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
            }
        }
    }

    private func start() {
        let id = exercise.id
        dismiss()
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(350))
            model.activePlay = .single(id)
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
    // `-builder 1` opens the playlist builder (screenshots).
    @State private var building = UserDefaults.standard.bool(forKey: "builder")

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Presets").font(.labHeading).padding(.horizontal, 4)
            ForEach(AppModel.routines) { routine in
                RoutineCard(routine: routine, locked: !routine.free && !model.hasPass) { selected = routine }
            }
            Text("Yours").font(.labHeading).padding(.horizontal, 4).padding(.top, 8)
            ForEach(model.myRoutines) { routine in
                RoutineCard(routine: routine, locked: false) { selected = routine }
            }
            CreateRoutineRow(locked: !model.hasPass) { building = true }
        }
        .sheet(item: $selected) { routine in
            RoutineSheet(routine: routine, locked: !routine.free && !model.hasPass)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $building) {
            PlaylistBuilder()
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
    var onCreate: () -> Void

    var body: some View {
        Button {
            if locked { model.requestPass() } else { onCreate() }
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
    @State private var confirmDelete = false

    private var isMine: Bool { model.myRoutines.contains { $0.id == routine.id } }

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
                        if !locked {
                            let play = ExercisePlay.playlist(routine)
                            Task { @MainActor in
                                try? await Task.sleep(for: .milliseconds(350))
                                model.activePlay = play
                            }
                        }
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
                if isMine {
                    ToolbarItem(placement: .destructiveAction) {
                        Button("Delete", systemImage: "trash", role: .destructive) { confirmDelete = true }
                    }
                }
            }
            .confirmationDialog("Delete \(routine.name)?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete playlist", role: .destructive) {
                    model.myRoutines.removeAll { $0.id == routine.id }
                    dismiss()
                }
            } message: {
                Text("Your results from it stay in your training record.")
            }
        }
    }
}

// The person's own playlist: a name, the exercises in order, minutes each.
// Like the site's playlist builder, as a native editable list.
private struct PlaylistBuilder: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var blocks: [RoutineBlock] = []

    private var available: [Exercise] {
        AppModel.exercises.filter { e in !blocks.contains { $0.exerciseId == e.id } && ExerciseRegistry.game(e.id) != nil }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    TextField("Playlist name", text: $name)
                        .font(.labHeading)
                        .submitLabel(.done)
                }
                .listRowBackground(Color.card)

                Section {
                    if blocks.isEmpty {
                        Text("Add exercises from the list below.")
                            .font(.subheadline)
                            .foregroundStyle(.muted)
                    }
                    ForEach($blocks) { $block in
                        if let exercise = AppModel.exercise(block.exerciseId) {
                            HStack(spacing: 12) {
                                Image(systemName: exercise.symbol)
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundStyle(Color.cogniAccent)
                                    .frame(width: 30, height: 30)
                                    .background(Color.cogniRaised, in: .rect(cornerRadius: 8, style: .continuous))
                                Text(exercise.name).font(.subheadline).lineLimit(1)
                                Spacer(minLength: 4)
                                Stepper(value: $block.minutes, in: 1...30) {
                                    Text("\(block.minutes) min").font(.subheadline).monospacedDigit().foregroundStyle(.muted)
                                }
                                .fixedSize()
                            }
                        }
                    }
                    .onMove { blocks.move(fromOffsets: $0, toOffset: $1) }
                    .onDelete { blocks.remove(atOffsets: $0) }
                } header: {
                    Text(blocks.isEmpty ? "In this playlist" : "In this playlist · \(blocks.reduce(0) { $0 + $1.minutes }) min")
                } footer: {
                    if blocks.count > 1 { Text("Drag to reorder. Swipe to remove.") }
                }
                .listRowBackground(Color.card)

                Section("Add exercises") {
                    ForEach(available) { exercise in
                        Button {
                            withAnimation(.snappy) {
                                blocks.append(RoutineBlock(exerciseId: exercise.id, minutes: exercise.minutes))
                            }
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: exercise.symbol)
                                    .font(.system(size: 13, weight: .medium))
                                    .foregroundStyle(.muted)
                                    .frame(width: 30, height: 30)
                                    .background(Color.cogniRaised, in: .rect(cornerRadius: 8, style: .continuous))
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(exercise.name).font(.subheadline).foregroundStyle(.ink).lineLimit(1)
                                    Text(exercise.tags.joined(separator: " · ")).font(.caption).foregroundStyle(.muted)
                                }
                                Spacer()
                                Image(systemName: "plus.circle")
                                    .font(.system(size: 18, weight: .light))
                                    .foregroundStyle(.muted)
                            }
                        }
                    }
                }
                .listRowBackground(Color.card)
            }
            .environment(\.editMode, .constant(blocks.count > 1 ? .active : .inactive))
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(Color.screen)
            .navigationTitle("New playlist")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save() }
                        .disabled(blocks.isEmpty)
                }
            }
        }
    }

    private func save() {
        let title = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let names = blocks.compactMap { AppModel.exercise($0.exerciseId)?.name }
        let routine = Routine(
            id: "mine-\(UUID().uuidString)",
            name: title.isEmpty ? "My playlist" : title,
            blurb: names.prefix(3).joined(separator: ", ") + (names.count > 3 ? " and \(names.count - 3) more." : "."),
            symbol: "square.stack.3d.up.fill",
            free: true,
            blocks: blocks.map { ($0.exerciseId, $0.minutes) }
        )
        model.myRoutines.append(routine)
        dismiss()
    }
}

#Preview {
    ExercisesView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
