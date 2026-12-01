import SwiftUI

// The exercise library, grouped by domain. Two-up cards; locked ones carry
// a small lock and open the Pass sheet.
struct ExercisesView: View {
    @Environment(AppModel.self) private var model
    private let columns = [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)]

    private var domains: [String] {
        var seen: [String] = []
        for e in AppModel.exercises where !seen.contains(e.domain) { seen.append(e.domain) }
        return seen
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    ForEach(domains, id: \.self) { domain in
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Text(domain).font(.headline)
                                Spacer()
                                Text("\(AppModel.exercises.filter { $0.domain == domain }.count)")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.secondary)
                            }
                            .padding(.horizontal, 4)
                            LazyVGrid(columns: columns, spacing: 12) {
                                ForEach(AppModel.exercises.filter { $0.domain == domain }) { exercise in
                                    ExerciseCard(exercise: exercise, locked: !exercise.free && !model.hasPass)
                                }
                            }
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .padding(.bottom, 24)
            }
            .background(.screen)
            .navigationTitle("Exercises")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Routine", systemImage: "list.bullet.rectangle") {}
                }
            }
        }
    }
}

private struct ExerciseCard: View {
    let exercise: Exercise
    let locked: Bool

    var body: some View {
        Button {
        } label: {
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Image(systemName: exercise.symbol)
                        .font(.title3.weight(.semibold))
                        .foregroundStyle(locked ? AnyShapeStyle(.secondary) : AnyShapeStyle(Color.cogniTeal))
                        .frame(width: 40, height: 40)
                        .background(locked ? AnyShapeStyle(.primary.opacity(0.05)) : AnyShapeStyle(Color.cogniTeal.opacity(0.12)), in: .rect(cornerRadius: 12, style: .continuous))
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

#Preview {
    ExercisesView()
        .environment(AppModel())
        .tint(.cogniTeal)
}
