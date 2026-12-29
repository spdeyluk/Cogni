import SwiftUI

// The Exercises tab, one page (owner, 2026-12-29): coins and streak in the
// corners, today's training as the arc with its %, a button that starts the
// Daily detox straight away (it is exactly 100%), your own playlists, then
// the category chips over the library.
struct ExercisesView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    // The figures keep a line of their own: tucked in beside
                    // the arc they were "too crammed at the top" (owner).
                    CornerFigures()
                    VStack(spacing: 26) {
                        TrainingArc(share: model.trainedShareToday)
                        Button("Daily detox") {
                            if let detox = AppModel.routines.first { model.activePlay = .playlist(detox) }
                        }
                        .buttonStyle(.cogniPill)
                    }
                    .padding(.top, 20)
                    .padding(.bottom, 26)
                    PlaylistRow()
                    ExerciseLibrary()
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 24)
            }
            .background(.screen)
            .toolbar(.hidden, for: .navigationBar)
        }
    }
}

// MARK: - Library

private struct ExerciseLibrary: View {
    @Environment(AppModel.self) private var model
    // `-exercise <id>` opens that exercise's sheet (screenshots).
    @State private var selected: Exercise? = AppModel.exercise(UserDefaults.standard.string(forKey: "exercise") ?? "")
    // `-category Logic` opens on that group (screenshots).
    @State private var category = ExerciseCategory(rawValue: UserDefaults.standard.string(forKey: "category") ?? "") ?? .all

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 8) {
                ForEach(ExerciseCategory.allCases) { c in
                    Button {
                        withAnimation(.snappy(duration: 0.25)) { category = c }
                    } label: {
                        Text(c.rawValue).frame(maxWidth: .infinity)
                    }
                    .buttonStyle(ChipButtonStyle(selected: category == c))
                }
            }
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible())], spacing: 10) {
                ForEach(AppModel.exercises.filter(category.includes)) { exercise in
                    ExerciseCard(exercise: exercise, locked: !exercise.free && !model.hasPass) { selected = exercise }
                }
            }
        }
        .sheet(item: $selected) { exercise in
            ExerciseSheet(exercise: exercise, locked: !exercise.free && !model.hasPass)
                // Tall enough for the banner, the brief, the record and Start.
                .presentationDetents([.fraction(0.76), .large])
                .presentationDragIndicator(.visible)
        }
    }
}

// One exercise as a tile, two to a row: one dark surface with soft white light
// falling in from the top corner, the icon lit from above over a faint pool of
// light, a hairline edge that catches the light, the name bottom left.
// Picked by the owner on 2026-12-29 from three (also: the icon huge and
// cropped, the light coloured by category) after "these boxes dont feel
// premium" of a flat grey tile with the name on a second grey strip. The tile
// is dark in light appearance too. Description and tags are on the sheet; the
// acronym in brackets is left off here.
private struct ExerciseCard: View {
    let exercise: Exercise
    let locked: Bool
    var onOpen: () -> Void

    private var name: String { exercise.name.components(separatedBy: " (").first ?? exercise.name }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
        Button(action: onOpen) {
            ZStack {
                Color(white: 0.07)
                RadialGradient(colors: [.white.opacity(0.2), .clear],
                               center: UnitPoint(x: 0.85, y: -0.1), startRadius: 0, endRadius: 190)
                RadialGradient(colors: [.white.opacity(0.08), .clear],
                               center: UnitPoint(x: 0.5, y: 0.4), startRadius: 0, endRadius: 80)
                LinearGradient(colors: [.white, .white.opacity(0.45)], startPoint: .top, endPoint: .bottom)
                    .frame(width: 88, height: 88)
                    .mask { ExerciseIcon(exercise: exercise, size: 88) }
                    .shadow(color: .white.opacity(0.25), radius: 14)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .padding(.bottom, 38)
                Text(name)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(.white)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                    .padding(14)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomLeading)
            }
            .frame(height: 170)
            .clipShape(shape)
            .overlay {
                shape.strokeBorder(LinearGradient(colors: [.white.opacity(0.28), .white.opacity(0.05)],
                                                  startPoint: .top, endPoint: .bottom), lineWidth: 1)
            }
            .overlay(alignment: .topTrailing) {
                if locked {
                    Image(systemName: "lock.fill").font(.caption).foregroundStyle(.white.opacity(0.6)).padding(14)
                }
            }
            .contentShape(shape)
        }
        .buttonStyle(.plain)
        .environment(\.colorScheme, .dark)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(exercise.name), \(exercise.tags.joined(separator: ", "))\(locked ? ", locked" : "")")
        .accessibilityAddTraits(.isButton)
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
                    IconBanner(title: exercise.name, subtitle: exercise.tags.joined(separator: ", ")) {
                        ExerciseIcon(exercise: exercise, size: 60)
                    }
                    Text(exercise.blurb)
                        .font(.labBody)
                        .foregroundStyle(.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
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
                .padding(.top, 8)
                .padding(.bottom, 8)
                .background(Color.cogniScreen)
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

/// NOT ON SCREEN since 2026-12-29 (owner: "for now remove the arrows"); kept
/// for when difficulty comes back.
/// How hard an exercise is: one, two or three arrows up, green, yellow or red
/// (owner's pick, 2026-12-29, over a small arc and dots; a stock dial before
/// it was "dogshit").
struct DifficultyIcon: View {
    let exerciseId: String

    var body: some View {
        let level = ExerciseDifficulty.of(exerciseId)
        let (count, colour): (Int, Color) = switch level {
        case .easy: (1, .cogniHigh)
        case .medium: (2, .cogniMid)
        case .hard: (3, .cogniLow)
        }
        VStack(spacing: -1) {
            ForEach(0..<count, id: \.self) { _ in
                Image(systemName: "chevron.compact.up")
                    .font(.system(size: 17, weight: .black))
                    .frame(height: 7)
            }
        }
        .foregroundStyle(colour)
        .accessibilityLabel(level.rawValue)
    }
}

// MARK: - Routines

// Your own playlists side by side and a card that makes a new one; with none
// yet, that card is the whole row. The Daily detox is the button above.
private struct PlaylistRow: View {
    @Environment(AppModel.self) private var model
    // `-routine <id>` opens that playlist's sheet (screenshots).
    @State private var selected: Routine? = AppModel.routines.first { $0.id == UserDefaults.standard.string(forKey: "routine") }
    // `-builder 1` opens the playlist builder (screenshots).
    @State private var building = UserDefaults.standard.bool(forKey: "builder")

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 10) {
                ForEach(model.myRoutines) { routine in
                    PlaylistCard(routine: routine, locked: false) { selected = routine }
                }
                Button {
                    if model.hasPass { building = true } else { model.requestPass() }
                } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "plus").font(.system(size: 18, weight: .bold))
                        if model.myRoutines.isEmpty { Text("New playlist").font(.system(size: 17, weight: .bold)) }
                    }
                    .foregroundStyle(.ink)
                    .frame(width: model.myRoutines.isEmpty ? nil : PlaylistCard.height,
                           height: model.myRoutines.isEmpty ? 56 : PlaylistCard.height)
                    .containerRelativeFrame(model.myRoutines.isEmpty ? .horizontal : [])
                        .background(Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
                        .contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("New playlist")
            }
        }
        .scrollIndicators(.hidden)
        .contentMargins(.horizontal, 16, for: .scrollContent)
        .padding(.horizontal, -16)     // runs to the screen's edges
        .sheet(item: $selected) { routine in
            RoutineSheet(routine: routine, locked: !routine.free && !model.hasPass)
                .presentationDetents([.fraction(0.76), .large])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $building) {
            PlaylistBuilder()
        }
    }
}

private struct PlaylistCard: View {
    static let height: CGFloat = 80
    let routine: Routine
    let locked: Bool
    var onOpen: () -> Void

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: 12) {
                RoutineIcon(routine: routine, size: 52)
                VStack(alignment: .leading, spacing: 3) {
                    Text(routine.name)
                        .font(.system(size: 17, weight: .bold))
                        .foregroundStyle(.ink)
                        .lineLimit(1)
                    Text("\(routine.blocks.count) exercise\(routine.blocks.count == 1 ? "" : "s"), \(routine.minutes) min")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(.muted)
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
                if locked {
                    Image(systemName: "lock.fill").font(.caption).foregroundStyle(.muted)
                }
            }
            .padding(.horizontal, 14)
            // Leaves the next card in view: that is what says it scrolls.
            .containerRelativeFrame(.horizontal) { width, _ in max(230, width - Self.height - 10) }
            .frame(height: Self.height)
            .background(Color.cogniCard, in: .rect(cornerRadius: 16, style: .continuous))
            .contentShape(.rect)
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
                    IconBanner(title: routine.name,
                               subtitle: "\(routine.blocks.count) blocks, about \(routine.minutes) minutes") {
                        RoutineIcon(routine: routine, size: 60)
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
                                    ExerciseIcon(exercise: exercise, size: 28)
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(exercise.name).font(.subheadline.weight(.medium))
                                        Text(exercise.domain).font(.caption).foregroundStyle(.muted)
                                    }
                                    Spacer()
                                    Text(block.length)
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
                }
                .padding(20)
            }
            .scrollBounceBehavior(.basedOnSize)
            // Pinned, like the exercise sheet's: never under the list.
            .safeAreaInset(edge: .bottom) {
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
                    Text(locked ? "Get Cogni Pro" : "Start").frame(maxWidth: .infinity)
                }
                .buttonStyle(.cogniPill)
                .padding(.horizontal, 20)
                .padding(.top, 8)
                .padding(.bottom, 8)
                .background(Color.cogniScreen)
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
                                ExerciseIcon(exercise: exercise, size: 28)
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
                    Text(blocks.isEmpty ? "In this playlist" : "In this playlist, \(blocks.reduce(0) { $0 + $1.minutes }) min")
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
                                ExerciseIcon(exercise: exercise, size: 28)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(exercise.name).font(.subheadline).foregroundStyle(.ink).lineLimit(1)
                                    Text(exercise.tags.joined(separator: ", ")).font(.caption).foregroundStyle(.muted)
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
            blocks: blocks.map { ($0.exerciseId, $0.minutes, nil) }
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
