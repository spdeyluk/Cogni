import SwiftUI

/// What to play: one exercise, or a playlist's blocks back to back.
struct ExercisePlay: Identifiable, Hashable {
    let id = UUID()
    var queue: [String]
    /// Per block: the playlist's minutes, or nil for the exercise's own setting.
    var minutes: [Int?]
    /// Per block: an exact number of trials, or nil.
    var trials: [Int?]
    var playlistName: String?

    static func single(_ exerciseId: String) -> ExercisePlay {
        ExercisePlay(queue: [exerciseId], minutes: [nil], trials: [nil], playlistName: nil)
    }

    static func playlist(_ routine: Routine) -> ExercisePlay {
        let blocks = routine.blocks.filter { ExerciseRegistry.game($0.exerciseId) != nil }
        return ExercisePlay(queue: blocks.map(\.exerciseId), minutes: blocks.map { $0.minutes }, trials: blocks.map(\.trials), playlistName: routine.name)
    }

    var isPlaylist: Bool { playlistName != nil }
}

// The full-screen host every exercise runs in, like the site's #mini-ex
// overlay: a slim top bar (close, status), then intro → setup → 3-2-1 → game
// → result. A playlist skips each block's setup (saved settings apply) and
// moves on with "Continue playlist".
struct ExercisePlayer: View {
    enum Phase: Equatable { case intro, setup, countdown(Int), running, result }

    @Environment(AppModel.self) private var model
    let play: ExercisePlay
    var onClose: () -> Void

    @State private var index = 0
    @State private var phase: Phase = .intro
    @State private var context: ExerciseContext?
    @State private var record: ExerciseRecord?
    @State private var previousBest: ExerciseRecord?
    @State private var confirmQuit = false
    @State private var countdown: Task<Void, Never>?

    private var exerciseId: String { play.queue[index] }
    private var exercise: Exercise? { AppModel.exercise(exerciseId) }
    private var game: (any ExerciseGame.Type)? { ExerciseRegistry.game(exerciseId) }
    private var isLastBlock: Bool { index >= play.queue.count - 1 }

    var body: some View {
        VStack(spacing: 0) {
            topBar
            ZStack {
                switch phase {
                case .intro: introView
                case .setup: setupView
                case .countdown(let n): countdownView(n)
                case .running: gameView
                case .result: resultView
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .transition(.opacity)
        }
        .background(Color.cogniScreen.ignoresSafeArea())
        .animation(.easeInOut(duration: 0.22), value: phase)
        .onAppear { enterBlock() }
        .onDisappear { countdown?.cancel() }
        .confirmationDialog("End this session?", isPresented: $confirmQuit, titleVisibility: .visible) {
            Button("End session", role: .destructive) { quit() }
            Button("Keep going", role: .cancel) {}
        } message: {
            Text("Rounds you've finished so far are still saved.")
        }
        .sensoryFeedback(.success, trigger: record?.id)
    }

    // MARK: Top bar

    private var topBar: some View {
        ZStack {
            Text(statusText)
                .font(.subheadline.weight(.medium))
                .monospacedDigit()
                .foregroundStyle(.muted)
                .lineLimit(1)
                .contentTransition(.numericText())
                .animation(.snappy, value: statusText)
                .padding(.horizontal, 60)
            HStack {
                Button {
                    if phase == .running { confirmQuit = true } else { onClose() }
                } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 15, weight: .semibold))
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(.glass)
                .buttonBorderShape(.circle)
                .accessibilityLabel(phase == .running ? "End session" : "Close")
                Spacer()
                if play.isPlaylist {
                    Text("\(index + 1) of \(play.queue.count)")
                        .font(.caption.weight(.medium))
                        .monospacedDigit()
                        .foregroundStyle(.muted)
                        .padding(.horizontal, 12)
                        .frame(height: 32)
                        .background(Color.cogniRaised, in: Capsule())
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.top, 6)
        .frame(height: 56)
        // Its own strip under the bar: along the bar's bottom edge the line
        // ran through the close button.
        .padding(.bottom, 14)
        .overlay(alignment: .bottom) {
            if phase == .running, let progress = context?.progress {
                GeometryReader { proxy in
                    Capsule().fill(Color.cogniRaised)
                    Capsule()
                        .fill(Color.cogniAccent)
                        .frame(width: max(4, proxy.size.width * min(1, max(0, progress))))
                        .animation(.linear(duration: 0.25), value: progress)
                }
                .frame(height: 4)
                .padding(.horizontal, 20)
            }
        }
    }

    private var statusText: String {
        switch phase {
        case .intro: "How to play"
        case .setup: exercise?.name ?? ""
        case .countdown: "Get ready"
        case .running: context?.status.isEmpty == false ? context!.status : (exercise?.name ?? "")
        case .result: ""   // the result says it itself, once
        }
    }

    // MARK: Phases

    private var introView: some View {
        let intro = game?.intro ?? ExerciseIntro(tag: "", title: exercise?.name ?? "", steps: [])
        return ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                // Centred under the bar's title, emblem first.
                VStack(spacing: 10) {
                    if let exercise {
                        ExerciseIcon(exercise: exercise, size: 60)
                            .padding(.bottom, 4)
                    }
                    Eyebrow(intro.tag)
                    Text(intro.title)
                        .font(.labHero)
                        .foregroundStyle(.ink)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(intro.steps.enumerated()), id: \.offset) { i, step in
                        HStack(alignment: .firstTextBaseline, spacing: 14) {
                            Text("\(i + 1)")
                                .font(.caption.weight(.medium).monospacedDigit())
                                .foregroundStyle(.muted)
                                .frame(width: 22, height: 22)
                                .background(Color.cogniRaised, in: Circle())
                                .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + 5 }
                            Text(step)
                                .font(.labBody)
                                .foregroundStyle(.ink)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(.vertical, 12)
                        if i < intro.steps.count - 1 { Divider().padding(.leading, 36) }
                    }
                }
                .cogniCard(padding: 16)
            }
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 24)
        }
        .safeAreaInset(edge: .bottom) {
            Button {
                IntroSeen.mark(exerciseId)
                afterIntro()
            } label: { Text("Start").frame(maxWidth: .infinity) }
            .buttonStyle(.cogniPill)
            .padding(.horizontal, 20)
            .padding(.bottom, CogniLayout.bottomBar)
            .background(Color.cogniScreen)
        }
    }

    @ViewBuilder
    private var setupView: some View {
        if let setup = game?.setup(begin: { startCountdown() }) {
            setup
        }
    }

    private func countdownView(_ n: Int) -> some View {
        VStack(spacing: 18) {
            Text("\(n)")
                .font(.system(size: 120, weight: .light))
                .monospacedDigit()
                .foregroundStyle(.ink)
                .contentTransition(.numericText(countsDown: true))
            if let name = exercise?.name {
                Text(name).font(.labSmall).foregroundStyle(.muted)
            }
        }
        .animation(.snappy(duration: 0.3), value: n)
        .sensoryFeedback(.impact(weight: .light), trigger: n)
    }

    @ViewBuilder
    private var gameView: some View {
        if let game, let context {
            AnyView(makeGame(game, context))
                .id(ObjectIdentifier(context))
        }
    }

    @ViewBuilder
    private var resultView: some View {
        if let record, let exercise {
            ExerciseResultView(
                exercise: exercise,
                record: record,
                previousBest: previousBest,
                playlistNext: play.isPlaylist ? (isLastBlock ? "Finish playlist" : "Continue playlist") : nil,
                onAgain: { enterSetupOrCountdown() },
                onNext: { advance() },
                onDone: { onClose() },
                onHowTo: { phase = .intro }
            )
        }
    }

    // MARK: Flow

    private func enterBlock() {
        context = nil
        record = nil
        if IntroSeen.contains(exerciseId) { enterSetupOrCountdown() } else { phase = .intro }
    }

    private func afterIntro() {
        // "How to play" from the result returns here: go round again.
        enterSetupOrCountdown()
    }

    private func enterSetupOrCountdown() {
        record = nil
        let autobegin = UserDefaults.standard.bool(forKey: "autobegin")
        if !play.isPlaylist, !autobegin, game?.setup(begin: {}) != nil {
            phase = .setup
        } else {
            startCountdown()
        }
    }

    private func startCountdown() {
        countdown?.cancel()
        countdown = Task { @MainActor in
            for n in [3, 2, 1] {
                phase = .countdown(n)
                try? await Task.sleep(for: .milliseconds(750))
                if Task.isCancelled { return }
            }
            begin()
        }
    }

    private func begin() {
        let id = exerciseId
        previousBest = model.bestRecord(for: id)
        context = ExerciseContext(
            exerciseId: id,
            minutes: play.minutes[index],
            trials: play.trials[index],
            autoplay: UserDefaults.standard.bool(forKey: "autoplay")
        ) { outcome in
            Task { @MainActor in save(outcome) }
        }
        phase = .running
    }

    private func save(_ outcome: ExerciseOutcome) {
        guard let context else { return }
        let ms = Int(Date.now.timeIntervalSince(context.startedAt) * 1000)
        // Self-play (`-autoplay 1`) is a screenshot aid: show the result, never save it.
        record = model.recordExercise(context.exerciseId, outcome: outcome, durationMs: ms, persist: !context.autoplay)
        phase = .result
    }

    private func quit() {
        if let partial = context?.partial() {
            context?.finish(partial)
        } else {
            onClose()
        }
    }

    private func advance() {
        guard !isLastBlock else { onClose(); return }
        index += 1
        enterBlock()
    }
}

/// Opens the existential so the game can be built as a concrete view.
private func makeGame<G: ExerciseGame>(_ type: G.Type, _ context: ExerciseContext) -> G {
    G(context: context)
}

/// Which exercises have shown their how-to-play (the site's cogni.miniSeen.v1).
/// `-introSeen 1` counts every exercise as seen (screenshots).
enum IntroSeen {
    private static let key = "ex.introSeen"

    static func contains(_ id: String) -> Bool {
        UserDefaults.standard.bool(forKey: "introSeen")
            || (UserDefaults.standard.stringArray(forKey: key) ?? []).contains(id)
    }

    static func mark(_ id: String) {
        var seen = Set(UserDefaults.standard.stringArray(forKey: key) ?? [])
        seen.insert(id)
        UserDefaults.standard.set(Array(seen), forKey: key)
    }
}

// MARK: - Result

// After every run: the headline, the run's number big, how it stands against
// your best, the stats the game measured, the screen time it paid. The site's renderMiniResult,
// in the app's card grammar.
struct ExerciseResultView: View {
    @Environment(AppModel.self) private var model
    let exercise: Exercise
    let record: ExerciseRecord
    let previousBest: ExerciseRecord?
    var playlistNext: String?
    var onAgain: () -> Void
    var onNext: () -> Void
    var onDone: () -> Void
    var onHowTo: () -> Void

    private var isNewBest: Bool {
        guard !record.endedEarly, let score = record.score else { return false }
        guard let best = previousBest?.score else { return true }
        return record.higherIsBetter ? score > best : score < best
    }

    private var stats: [(String, String)] {
        var rows: [(String, String)] = []
        if let level = record.level { rows.append(("Level", level)) }
        if let accuracy = record.accuracy { rows.append(("Accuracy", "\(Int((accuracy * 100).rounded()))%")) }
        if let speed = record.avgSpeedMs, speed > 0 { rows.append(("Avg speed", "\(Int(speed.rounded())) ms")) }
        if record.completedTrials > 0 { rows.append(("Trials", "\(record.completedTrials)")) }
        rows.append(("Time", Duration.milliseconds(record.durationMs).formatted(.time(pattern: .minuteSecond))))
        return Array(rows.prefix(4))
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                VStack(spacing: 14) {
                    Eyebrow(exercise.name)
                    Text(record.headline)
                        .font(.labTitle)
                        .foregroundStyle(.ink)
                        .multilineTextAlignment(.center)
                    VStack(spacing: 0) {
                        // What the number is, then the number.
                        Text(record.metricLabel.prefix(1).uppercased() + record.metricLabel.dropFirst())
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(.muted)
                        Text(record.metricValue)
                            .font(.system(size: 76, weight: .bold))
                            .monospacedDigit()
                            .foregroundStyle(.ink)
                            .minimumScaleFactor(0.5)
                            .lineLimit(1)
                    }
                    if isNewBest {
                        BestBadge(text: previousBest == nil ? "First result" : "New personal best", record: previousBest != nil)
                    } else if let best = previousBest {
                        Pill("Best \(best.metricValue)")
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.top, 8)

                HStack(spacing: 0) {
                    ForEach(Array(stats.enumerated()), id: \.offset) { i, stat in
                        VStack(spacing: 4) {
                            Text(stat.1)
                                .font(.system(size: 17, weight: .medium))
                                .monospacedDigit()
                                .foregroundStyle(.ink)
                                .lineLimit(1)
                                .minimumScaleFactor(0.7)
                            Text(stat.0)
                                .font(.caption)
                                .foregroundStyle(.muted)
                        }
                        .frame(maxWidth: .infinity)
                        if i < stats.count - 1 {
                            Rectangle().fill(Color.cogniLine).frame(width: 1, height: 28)
                        }
                    }
                }
                .cogniCard(padding: 16)

                if let sub = record.sub {
                    Text(sub)
                        .font(.labSmall)
                        .foregroundStyle(.muted)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 12)
                }
                if record.earnedTokens > 0 {
                    TokenAmount(amount: record.earnedTokens, prefix: "+", size: 16)
                        .foregroundStyle(Color.cogniInk)
                }
                if model.goalClosedRecordId == record.id {
                    HStack(spacing: 6) {
                        Text("Daily goal reached").font(.subheadline.weight(.medium))
                        TokenAmount(amount: AppModel.dailyGoalBonusTokens, prefix: "+", size: 15)
                    }
                    .foregroundStyle(Color.cogniInk)
                }
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
        }
        .scrollBounceBehavior(.basedOnSize)
        .safeAreaInset(edge: .bottom) {
            VStack(spacing: 10) {
                if let playlistNext {
                    Button(action: onNext) { Text(playlistNext).frame(maxWidth: .infinity) }
                        .buttonStyle(.cogniPill)
                } else {
                    Button(action: onAgain) { Text("Play again").frame(maxWidth: .infinity) }
                        .buttonStyle(.cogniPill)
                    HStack(spacing: 10) {
                        Button(action: onHowTo) { Text("How to play").frame(maxWidth: .infinity) }
                            .buttonStyle(.cogniQuiet)
                        Button(action: onDone) { Text("Done").frame(maxWidth: .infinity) }
                            .buttonStyle(.cogniQuiet)
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 20)
            .padding(.bottom, CogniLayout.bottomBar)
            .background(Color.cogniScreen)
        }
    }
}

/// "First result" or "New personal best": springs in after the number, then
/// one glint of light crosses it. The personal best is gold.
private struct BestBadge: View {
    let text: String
    let record: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var shown = false
    @State private var glint = false

    var body: some View {
        Label(text, systemImage: record ? "trophy.fill" : "star.fill")
            .font(.system(size: 18, weight: .bold))
            .foregroundStyle(record ? Color.black : .cogniOnAccent)
            .padding(.horizontal, 20)
            .frame(height: 46)
            .background(record ? Token.mid : Color.cogniAccent, in: .capsule)
            .overlay {
                GeometryReader { geo in
                    LinearGradient(colors: [.clear, (record ? Color.white : .cogniSwitch).opacity(0.65), .clear],
                                   startPoint: .leading, endPoint: .trailing)
                        .frame(width: 60)
                        .rotationEffect(.degrees(18))
                        .offset(x: glint ? geo.size.width + 40 : -100)
                }
                .clipShape(.capsule)
                .allowsHitTesting(false)
            }
            .scaleEffect(shown ? 1 : 0.4)
            .opacity(shown ? 1 : 0)
            .padding(.top, 6)
            .onAppear {
                guard !reduceMotion else { shown = true; return }
                withAnimation(.spring(response: 0.5, dampingFraction: 0.55).delay(0.35)) { shown = true }
                withAnimation(.easeInOut(duration: 0.8).delay(0.95)) { glint = true }
            }
    }
}
