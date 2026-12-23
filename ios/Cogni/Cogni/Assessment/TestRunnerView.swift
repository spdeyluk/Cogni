import SwiftUI

// The sitting on screen. One full-screen cover for the whole battery: a thin
// progress line for the battery, a thin timer line for the question, the
// subtest name and count, then whatever the phase needs — a brief, an item,
// the digit span keypad, the symbol pair, the computing reveal.
struct TestRunnerView: View {
    @State private var session: TestSession
    @State private var confirmQuit = false
    var onFinish: (TestSession) -> Void

    /// `only`: one subtest of the measurement. Closing before it begins
    /// leaves no result; stopping mid-way scores what was answered.
    init(battery: Battery, only subtestId: String? = nil, avoidIds: Set<String> = [], onFinish: @escaping (TestSession) -> Void) {
        _session = State(initialValue: TestSession(battery: battery, avoidIds: avoidIds,
                                                   startAt: UserDefaults.standard.string(forKey: "subtest"),
                                                   only: subtestId))
        self.onFinish = onFinish
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            Group {
                switch session.phase {
                case .brief: BriefView(session: session)
                case .item: ItemView(session: session)
                case .spanShow, .spanEntry, .spanVerdict: SpanView(session: session)
                case .speedTrial: SpeedView(session: session)
                case .computing, .done: ComputingView(session: session)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .background(.screen)
        .onChange(of: session.phase) { _, phase in
            if phase == .done { onFinish(session) }
        }
        .confirmationDialog(session.single ? "Stop this subtest?" : "End the sitting?", isPresented: $confirmQuit, titleVisibility: .visible) {
            if session.single {
                Button("Stop here", role: .destructive) { session.finishSubtest(abandoned: true) }
            } else {
                Button("End and discard", role: .destructive) { session.abandon() }
            }
            Button("Keep going", role: .cancel) {}
        } message: {
            Text(session.single
                 ? "Whatever you've answered is scored, but you can't come back to this subtest in this attempt."
                 : "A sitting only counts when every subtest is finished. Nothing from this one will be scored.")
        }
        .sensoryFeedback(.selection, trigger: session.questionNumber)
        .onAppear { if UserDefaults.standard.bool(forKey: "autobegin") { session.begin() } }
        #if DEBUG
        // `-autoplay 1`: a robot sits the test (random answers, spans right up to
        // length 5) so the whole flow can be screenshotted without tapping.
        .task {
            guard UserDefaults.standard.bool(forKey: "autoplay") else { return }
            while session.phase != .done {
                try? await Task.sleep(for: .milliseconds(300))
                switch session.phase {
                case .brief: session.begin()
                case .item: session.answer(displayIndex: Int.random(in: 0..<max(1, session.currentOrder.count)))
                case .spanEntry:
                    let expected = session.span.expected
                    for d in expected { session.spanKey(session.span.length <= 5 ? d : (d + 1) % 10) }
                    session.spanSubmit()
                case .speedTrial: session.speedAnswer(same: Bool.random())
                default: break
                }
            }
        }
        #endif
        .statusBarHidden(false)
        .interactiveDismissDisabled()
    }

    private var header: some View {
        VStack(spacing: 10) {
            HStack {
                Button("End", systemImage: "xmark") {
                    // Nothing has started yet: close without a trace.
                    if session.single && session.phase == .brief { session.abandon() } else { confirmQuit = true }
                }
                    .labelStyle(.iconOnly)
                    .font(.system(size: 15, weight: .medium))
                    .foregroundStyle(.muted)
                    .frame(width: 36, height: 36)
                    .background(.card, in: Circle())
                    .opacity(session.phase == .computing ? 0 : 1)
                Spacer()
                VStack(spacing: 2) {
                    Text(session.subtest.name)
                        .font(.labSmall)
                        .foregroundStyle(.ink)
                    Text(progressLabel)
                        .font(.labTag)
                        .kerning(0.6)
                        .foregroundStyle(.muted)
                }
                Spacer()
                Color.clear.frame(width: 36, height: 36)
            }
            .padding(.horizontal, 16)
            VStack(spacing: 4) {
                // Battery progress.
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule().fill(.line)
                        Capsule().fill(Color.cogniAccent)
                            .frame(width: max(4, geo.size.width * session.overallProgress))
                            .animation(.easeOut(duration: 0.4), value: session.overallProgress)
                    }
                }
                .frame(height: 3)
                // Per-question timer.
                TimelineView(.animation(minimumInterval: 0.1, paused: session.phase != .item && session.phase != .speedTrial)) { timeline in
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(.clear)
                            Capsule().fill(Color.cogniAccent.opacity(0.35))
                                .frame(width: geo.size.width * timerFraction(at: timeline.date))
                        }
                    }
                }
                .frame(height: 3)
            }
            .padding(.horizontal, 16)
        }
        .padding(.top, 8)
        .padding(.bottom, 6)
    }

    private var progressLabel: String {
        let s = session.subtest
        if session.single && session.phase == .brief { return s.ability.title }
        if s.isSpan { return session.phase == .brief ? "Subtest \(session.subtestIndex + 1) of \(session.subtests.count)" : session.spanConditionLabel }
        if s.isSpeed { return session.phase == .brief ? "Subtest \(session.subtestIndex + 1) of \(session.subtests.count)" : "\(session.speed.correct) correct" }
        if let q = s.questions, session.phase == .item { return "Question \(session.questionNumber) of \(q)" }
        return "Subtest \(session.subtestIndex + 1) of \(session.subtests.count)"
    }

    private func timerFraction(at date: Date) -> CGFloat {
        switch session.phase {
        case .item:
            let elapsed = date.timeIntervalSince(session.questionStartedAt) * 1000
            return CGFloat(max(0, 1 - elapsed / Double(session.questionLimitMs)))
        case .speedTrial:
            guard let started = session.speed.startedAt else { return 1 }
            let elapsed = date.timeIntervalSince(started) * 1000
            return CGFloat(max(0, 1 - elapsed / Double(session.speedWindowMs)))
        default:
            return 0
        }
    }
}

// MARK: - Brief

private struct BriefView: View {
    let session: TestSession

    var body: some View {
        let s = session.subtest
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Orb(symbol: s.ability.symbol, size: 52)
                    .padding(.top, 18)
                Eyebrow("\(s.ability.title) · \(detail(s))", tint: .cogniAccent)
                Text(s.name)
                    .font(.labHero)
                    .foregroundStyle(.ink)
                Text(s.summary)
                    .font(.labBody)
                    .foregroundStyle(.muted)
                Text(s.instructions)
                    .font(.labBody)
                    .foregroundStyle(.ink)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .cogniCard()
                if !s.isSpan && !s.isSpeed {
                    Label("Each question has its own clock. When it runs out, the question counts as missed.", systemImage: "timer")
                        .font(.labSmall)
                        .foregroundStyle(.muted)
                }
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 120)
        }
        .safeAreaInset(edge: .bottom) {
            Button { session.begin() } label: { Text("Begin").frame(maxWidth: .infinity) }
                .buttonStyle(.cogniPill)
                .padding(.horizontal, 20)
                .padding(.top, 12)
                .padding(.bottom, CogniLayout.bottomBar)
                .background(.screen)
        }
    }

    private func detail(_ s: SubtestSpec) -> String {
        if s.isSpan { return "\(s.spanConditions?.count ?? 3) rounds" }
        if s.isSpeed { return s.windowMs ?? 120_000 <= 60_000 ? "One minute" : "Two minutes" }
        return "\(s.questions ?? 0) questions · ~\(s.minutes) min"
    }
}

// MARK: - Adaptive item

private struct ItemView: View {
    let session: TestSession

    var body: some View {
        if let item = session.currentItem {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text(verbatim: item.prompt)
                        .font(item.isVisual || item.isLoneWord ? .labHeading : .labTitle)
                        .foregroundStyle(.ink)
                        .frame(maxWidth: .infinity, alignment: item.isVisual || item.isLoneWord ? .center : .leading)
                        .padding(.top, 10)
                    if item.isLoneWord {
                        Text("Which option is closest in meaning?")
                            .font(.labSmall)
                            .foregroundStyle(.muted)
                            .frame(maxWidth: .infinity)
                    }
                    stage(item)
                    options(item)
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
            }
            .id(item.id)
            .transition(.opacity)
            .animation(.easeInOut(duration: 0.18), value: item.id)
        }
    }

    @ViewBuilder
    private func stage(_ item: BankItem) -> some View {
        if let matrix = item.matrix {
            MatrixView(matrix: matrix, width: 276).frame(maxWidth: .infinity)
        } else if let figure = item.figure {
            CellView(cell: figure.target, size: 132)
                .padding(14)
                .background(.card, in: .rect(cornerRadius: 16, style: .continuous))
                .frame(maxWidth: .infinity)
        } else if let weights = item.weights {
            WeightsView(weights: weights).frame(maxWidth: .infinity)
        }
    }

    @ViewBuilder
    private func options(_ item: BankItem) -> some View {
        let cells: [Cell]? = item.matrix?.optionCells ?? item.figure?.optionCells ?? item.weights?.optionCells
        if let cells {
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                ForEach(Array(session.currentOrder.enumerated()), id: \.offset) { display, source in
                    if source < cells.count {
                        OptionTile(cell: cells[source], label: "Option \(display + 1)", size: 72) { session.answer(displayIndex: display) }
                    }
                }
            }
        } else {
            VStack(spacing: 8) {
                ForEach(Array(session.currentOrder.enumerated()), id: \.offset) { display, source in
                    if source < item.options.count {
                        Button { session.answer(displayIndex: display) } label: {
                            Text(verbatim: item.options[source])
                                .font(.labBody)
                                .foregroundStyle(.ink)
                                .multilineTextAlignment(.leading)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 14)
                                .background(.card, in: .rect(cornerRadius: 12, style: .continuous))
                                .contentShape(.rect(cornerRadius: 12, style: .continuous))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }
}

// MARK: - Digit span

private struct SpanView: View {
    let session: TestSession

    var body: some View {
        VStack(spacing: 20) {
            Spacer(minLength: 10)
            Text(prompt)
                .font(.labHeading)
                .foregroundStyle(.ink)
            Group {
                switch session.phase {
                case .spanShow:
                    digitsRow(session.span.current, color: .cogniInk)
                case .spanEntry:
                    entryRow
                case .spanVerdict(let correct):
                    if correct {
                        Label("Correct", systemImage: "checkmark")
                            .font(.labTitle)
                            .foregroundStyle(Color.cogniAccent)
                    } else {
                        VStack(spacing: 6) {
                            digitsRow(session.span.expected, color: .cogniMuted)
                            Text("was the answer").font(.labSmall).foregroundStyle(.muted)
                        }
                    }
                default: EmptyView()
                }
            }
            .frame(height: 70)
            Spacer()
            keypad
                .opacity(session.phase == .spanEntry ? 1 : 0.15)
                .allowsHitTesting(session.phase == .spanEntry)
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 24)
        .animation(.easeInOut(duration: 0.2), value: session.phase)
    }

    private var prompt: String {
        switch session.phase {
        case .spanShow: "Remember the digits"
        case .spanEntry: session.spanPrompt
        default: " "
        }
    }

    private func digitsRow(_ digits: [Int], color: Color) -> some View {
        Text(verbatim: digits.map(String.init).joined(separator: "  "))
            .font(.system(size: 36, weight: .regular, design: .monospaced))
            .foregroundStyle(color)
            .minimumScaleFactor(0.5)
            .lineLimit(1)
    }

    private var entryRow: some View {
        HStack(spacing: 10) {
            ForEach(0..<max(1, session.span.current.count), id: \.self) { i in
                let typed = i < session.span.entry.count ? String(session.span.entry[i]) : nil
                Text(verbatim: typed ?? "")
                    .font(.system(size: 30, weight: .regular, design: .monospaced))
                    .foregroundStyle(.ink)
                    .frame(width: 26, height: 44)
                    .overlay(alignment: .bottom) {
                        Rectangle().fill(typed == nil ? Color.cogniLine : Color.cogniAccent).frame(height: 2)
                    }
            }
        }
    }

    private var keypad: some View {
        let cols = [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)]
        return LazyVGrid(columns: cols, spacing: 10) {
            ForEach(1...9, id: \.self) { n in key("\(n)") { session.spanKey(n) } }
            key("delete.left", symbol: true) { session.spanDelete() }
            key("0") { session.spanKey(0) }
            Button { session.spanSubmit() } label: {
                Image(systemName: "checkmark")
                    .font(.system(size: 20, weight: .medium))
                    .frame(maxWidth: .infinity, minHeight: 56)
            }
            .buttonStyle(.cogniPill)
            .disabled(session.span.entry.isEmpty)
        }
    }

    private func key(_ text: String, symbol: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Group {
                if symbol { Image(systemName: text).font(.system(size: 20, weight: .regular)) }
                else { Text(verbatim: text).font(.system(size: 24, weight: .regular)) }
            }
            .foregroundStyle(.ink)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(.card, in: .rect(cornerRadius: 12, style: .continuous))
            .contentShape(.rect(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Symbol match

private struct SpeedView: View {
    let session: TestSession

    var body: some View {
        VStack(spacing: 24) {
            Spacer()
            Text("Same or different?")
                .font(.labHeading)
                .foregroundStyle(.muted)
            HStack(spacing: 36) {
                symbol(session.speed.left)
                symbol(session.speed.right)
            }
            Spacer()
            HStack(spacing: 10) {
                big("Same") { session.speedAnswer(same: true) }
                big("Different") { session.speedAnswer(same: false) }
            }
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 24)
    }

    private func symbol(_ s: String) -> some View {
        Text(verbatim: s)
            .font(.system(size: 72, weight: .regular))
            .foregroundStyle(.ink)
            .frame(width: 130, height: 130)
            .background(.card, in: .rect(cornerRadius: 20, style: .continuous))
    }

    private func big(_ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(.ink)
                .frame(maxWidth: .infinity, minHeight: 72)
                .background(.card, in: .rect(cornerRadius: 14, style: .continuous))
                .contentShape(.rect(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Computing

private struct ComputingView: View {
    let session: TestSession
    @State private var revealed = 0

    var body: some View {
        let abilities = Ability.allCases.filter { session.report?.indices[$0] != nil }
        VStack(alignment: .leading, spacing: 18) {
            Spacer()
            Eyebrow("Scoring", tint: .cogniAccent)
            Text(revealed >= abilities.count ? "Done." : "Analysing responses…")
                .font(.labHero)
                .foregroundStyle(.ink)
                .contentTransition(.opacity)
            VStack(spacing: 12) {
                ForEach(Array(abilities.enumerated()), id: \.element) { i, ability in
                    HStack(spacing: 12) {
                        Image(systemName: ability.symbol).foregroundStyle(Color.cogniAccent).frame(width: 24)
                        Text(ability.title).font(.labBody).foregroundStyle(.ink)
                        Spacer()
                        GeometryReader { geo in
                            ZStack(alignment: .leading) {
                                Capsule().fill(.line)
                                Capsule().fill(Color.cogniAccent).frame(width: i < revealed ? geo.size.width : 0)
                            }
                        }
                        .frame(width: 90, height: 3)
                        Image(systemName: "checkmark")
                            .font(.caption.weight(.medium))
                            .foregroundStyle(Color.cogniAccent)
                            .opacity(i < revealed ? 1 : 0)
                    }
                    .animation(.easeOut(duration: 0.5), value: revealed)
                }
            }
            .cogniCard()
            Spacer()
        }
        .padding(.horizontal, 20)
        .task {
            for _ in abilities.indices {
                try? await Task.sleep(for: .milliseconds(620))
                revealed += 1
            }
        }
    }
}
