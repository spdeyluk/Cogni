import SwiftUI

// About you and the lifestyle questions, one question per screen like the
// site's survey overlay (src/app/survey.js): an eyebrow, the question, a line
// of help, the options. A single choice moves on by itself; a multi choice
// waits for Next. Optional questions can be skipped.
struct SurveyView: View {
    let kind: SurveyKind
    var onDone: ([String: [String]]) -> Void
    var onCancel: () -> Void

    @State private var answers: [String: [String]]
    @State private var index = 0

    init(kind: SurveyKind, initial: [String: [String]] = [:], onDone: @escaping ([String: [String]]) -> Void, onCancel: @escaping () -> Void) {
        self.kind = kind
        self.onDone = onDone
        self.onCancel = onCancel
        _answers = State(initialValue: initial)
    }

    private var questions: [SurveyQuestion] {
        kind == .about ? Survey.aboutYou : Survey.lifestyle(answers: answers)
    }

    private var question: SurveyQuestion { questions[min(index, questions.count - 1)] }
    private var picked: [String] { answers[question.id] ?? [] }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            header
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    Eyebrow(question.eyebrow)
                    Text(question.title)
                        .font(.labTitle)
                        .foregroundStyle(.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    if let body = question.body {
                        Text(body).font(.subheadline).foregroundStyle(.muted)
                    }
                    VStack(spacing: 8) {
                        ForEach(question.options, id: \.self) { option in
                            optionRow(option)
                        }
                    }
                    .padding(.top, 10)
                }
                .padding(20)
                .id(question.id)
                .transition(.asymmetric(insertion: .opacity.combined(with: .offset(x: 24)), removal: .opacity))
            }
            footer
        }
        .background(.screen)
        .animation(.snappy(duration: 0.28), value: index)
    }

    private var header: some View {
        VStack(spacing: 10) {
            HStack {
                Button("Close", systemImage: "xmark", action: onCancel)
                    .labelStyle(.iconOnly)
                    .font(.system(size: 15, weight: .medium))
                    .foregroundStyle(.muted)
                    .frame(width: 36, height: 36)
                    .background(.card, in: Circle())
                Spacer()
                Text(kind == .about ? "About you" : "Your lifestyle")
                    .font(.subheadline.weight(.medium))
                Spacer()
                Text(verbatim: "\(index + 1) of \(questions.count)")
                    .font(.caption.monospacedDigit())
                    .foregroundStyle(.muted)
                    .frame(width: 52, alignment: .trailing)
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(.line)
                    Capsule().fill(Color.cogniAccent)
                        .frame(width: max(4, geo.size.width * Double(index + 1) / Double(questions.count)))
                }
            }
            .frame(height: 3)
        }
        .padding(.horizontal, 16)
        .padding(.top, 8)
        .padding(.bottom, 6)
    }

    private func optionRow(_ option: SurveyOption) -> some View {
        let on = picked.contains(option.id)
        return Button { choose(option) } label: {
            HStack {
                Text(option.label).font(.body)
                Spacer()
                if question.multi {
                    Image(systemName: on ? "checkmark.square.fill" : "square")
                        .foregroundStyle(on ? Color.cogniOnAccent : Color.cogniFaint)
                } else if on {
                    Image(systemName: "checkmark")
                }
            }
            .foregroundStyle(on ? Color.cogniOnAccent : Color.cogniInk)
            .padding(.horizontal, 16)
            .frame(minHeight: 50)
            .background(on ? Color.cogniAccent : Color.cogniCard, in: .rect(cornerRadius: 12, style: .continuous))
            .contentShape(.rect(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.selection, trigger: on)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private var footer: some View {
        HStack(spacing: 10) {
            if index > 0 {
                Button("Back") { index -= 1 }
                    .buttonStyle(.cogniQuiet)
            }
            Spacer()
            if question.multi || !picked.isEmpty || !question.required {
                Button(picked.isEmpty && !question.required ? "Skip" : isLast ? "Done" : "Next") { next() }
                    .buttonStyle(.cogniPill)
                    .disabled(question.required && picked.isEmpty)
            }
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 12)
    }

    private var isLast: Bool { index >= questions.count - 1 }

    private func choose(_ option: SurveyOption) {
        if question.multi {
            var set = picked
            if let at = set.firstIndex(of: option.id) {
                set.remove(at: at)
            } else if question.exclusive.contains(option.id) {
                set = [option.id]
            } else {
                set.removeAll { question.exclusive.contains($0) }
                set.append(option.id)
            }
            answers[question.id] = set
        } else {
            answers[question.id] = [option.id]
            // A single choice moves on after a beat, so the pick is seen.
            let at = index
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(260))
                if index == at { next() }
            }
        }
    }

    private func next() {
        if isLast {
            // Drop answers to questions that no longer apply (exerciseKind
            // after "Rarely").
            let ids = Set(questions.map(\.id))
            onDone(answers.filter { ids.contains($0.key) })
        } else {
            index += 1
        }
    }
}

#Preview {
    SurveyView(kind: .lifestyle, onDone: { _ in }, onCancel: {})
}
