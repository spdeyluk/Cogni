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
    // The chip row fades out at whichever end has more to scroll to.
    @State private var chipsAtStart = true
    @State private var chipsAtEnd = false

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
            .onScrollGeometryChange(for: [Bool].self) { g in
                [g.contentOffset.x <= 4, g.contentOffset.x >= g.contentSize.width - g.containerSize.width - 4]
            } action: { _, ends in
                withAnimation(.easeOut(duration: 0.2)) {
                    chipsAtStart = ends[0]
                    chipsAtEnd = ends[1]
                }
            }
            .mask {
                HStack(spacing: 0) {
                    LinearGradient(colors: [.black.opacity(chipsAtStart ? 1 : 0), .black],
                                   startPoint: .leading, endPoint: .trailing)
                        .frame(width: 40)
                    Color.black
                    LinearGradient(colors: [.black, .black.opacity(chipsAtEnd ? 1 : 0)],
                                   startPoint: .leading, endPoint: .trailing)
                        .frame(width: 64)
                }
            }
            .padding(.horizontal, -16)
            // One column of full-width cards, like the site on a phone.
            LazyVStack(spacing: 12) {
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

// One exercise as the site draws it (lab.css .opp-card; owner, 2026-12-23:
// "the exercise boxes could match more to the sites one"): the category tags
// with their small colour tiles, the name, one line of what it is, then a
// darker foot with the four-bar tier meter and the tier's name. No minutes
// (owner, 2026-12-21).
private struct ExerciseCard: View {
    let exercise: Exercise
    let locked: Bool
    var onOpen: () -> Void

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)
        Button(action: onOpen) {
            VStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 10) {
                        ForEach(Array(exercise.tags.enumerated()), id: \.offset) { index, tag in
                            if index > 0 {
                                Capsule().fill(Color.cogniLine).frame(width: 2, height: 14)
                            }
                            CategoryTag(name: tag)
                        }
                        Spacer(minLength: 0)
                        if locked {
                            Image(systemName: "lock.fill")
                                .font(.caption.weight(.medium))
                                .foregroundStyle(.muted)
                        }
                    }
                    Text(exercise.name)
                        .font(.system(size: 18, weight: .medium))
                        .foregroundStyle(.ink)
                        .padding(.top, 26)
                    Text(exercise.blurb)
                        .font(.subheadline)
                        .foregroundStyle(.faint)
                        .lineLimit(1)
                        .padding(.top, 6)
                }
                .padding(18)
                .frame(maxWidth: .infinity, alignment: .leading)

                HStack(spacing: 10) {
                    TierBars(lit: exercise.tier.bars)
                    Text(exercise.tier.title)
                        .font(.footnote.weight(.medium))
                        .foregroundStyle(.ink)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 18)
                .frame(height: 44)
                .frame(maxWidth: .infinity)
                .background(Color.cogniFoot)
            }
            .background(.card)
            .clipShape(shape)
            .overlay { shape.strokeBorder(Color.primary.opacity(0.05), lineWidth: 1) }
            .contentShape(shape)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(exercise.name), \(exercise.tags.joined(separator: ", ")), \(exercise.tier.title)\(locked ? ", locked" : "")")
        .accessibilityAddTraits(.isButton)
    }
}

// A category with the site's small colour tile (lab.css .lib-ic-*): the tile
// is the colour sunk into near-black, the glyph the colour lifted toward white.
struct CategoryTag: View {
    let name: String
    @Environment(\.colorScheme) private var scheme

    private var style: (color: Color, symbol: String) {
        switch name {
        case "Memory": (Color(red: 0.486, green: 0.361, blue: 1), "square.grid.2x2.fill")
        case "Focus": (Color(red: 0.184, green: 0.486, blue: 0.965), "smallcircle.filled.circle")
        case "Verbal": (Color(red: 0.886, green: 0.286, blue: 0.541), "text.alignleft")
        case "Math": (Color(red: 0.098, green: 0.663, blue: 0.455), "plus.forwardslash.minus")
        case "Reasoning": (Color(red: 0.357, green: 0.357, blue: 0.839), "triangle.fill")
        case "Spatial": (Color(red: 0.055, green: 0.647, blue: 0.718), "cube.fill")
        case "Speed": (Color(red: 0.937, green: 0.353, blue: 0.298), "chevron.right.2")
        default: (Color.cogniMuted, "circle.fill")
        }
    }

    var body: some View {
        let dark = scheme == .dark
        HStack(spacing: 6) {
            Image(systemName: style.symbol)
                .font(.system(size: 8.5, weight: .bold))
                .foregroundStyle(dark ? style.color.mix(with: .white, by: 0.12) : style.color)
                .frame(width: 16, height: 16)
                .background(dark ? Color(red: 0.027, green: 0.027, blue: 0.039).mix(with: style.color, by: 0.3)
                                 : style.color.opacity(0.16),
                            in: .rect(cornerRadius: 4.5, style: .continuous))
                .accessibilityHidden(true)
            Text(name)
                .font(.footnote.weight(.medium))
                .foregroundStyle(.muted)
        }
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
                            Text(exercise.tags.joined(separator: " · "))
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

    // The site's meter (lab.css .opp-bars): four pills, lit ones taller.
    var body: some View {
        HStack(alignment: .center, spacing: 4) {
            ForEach(0..<4, id: \.self) { i in
                Capsule()
                    .fill(i < lit ? Color.cogniInk : Color.primary.opacity(0.18))
                    .frame(width: 5, height: i < lit ? 11 : 7)
            }
        }
        .frame(height: 11)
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
                        Text("\(routine.blocks.count) blocks · \(routine.minutes) min")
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
