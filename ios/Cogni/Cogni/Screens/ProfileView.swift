import SwiftUI

// Profile is a plain inset-grouped List: the most "default iOS" screen in the
// app on purpose. Identity on top, this month's numbers, Pass, settings.
struct ProfileView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appearance") private var appearance = "dark"
    @AppStorage("onboarded") private var onboarded = false
    @AppStorage("reminders") private var reminders = true

    var body: some View {
        @Bindable var model = model
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 14) {
                        Circle()
                            .fill(.primary)
                            .frame(width: 56, height: 56)
                            .overlay(
                                Text(String(model.displayName.prefix(1)).uppercased())
                                    .font(.title2.weight(.bold))
                                    .foregroundStyle(.background)
                            )
                        VStack(alignment: .leading, spacing: 4) {
                            Text(model.displayName)
                                .font(.title3.weight(.bold))
                            HStack(spacing: 8) {
                                Pill(model.hasPass ? "Cogni Pass" : "Free", tint: model.hasPass ? .cogniTeal : .primary, filled: model.hasPass)
                                Text("@\(model.handle)").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                    }
                    .padding(.vertical, 6)
                }

                Section("This month") {
                    LabeledContent("IQ", value: model.hasPass ? (model.latest.map { "\($0.score)" } ?? "—") : "Pass")
                    LabeledContent("Sittings", value: "\(model.sittings.count)")
                    LabeledContent("Days trained", value: "\(model.daysTrained)")
                }

                if !model.hasPass {
                    Section {
                        Button {
                            model.requestPass()
                        } label: {
                            HStack(spacing: 12) {
                                TealOrb(symbol: "sparkles", size: 36)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Get Cogni Pass").font(.headline)
                                    Text("The plan, every exercise, your full report.")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.tertiary)
                            }
                        }
                        .tint(.primary)
                    }
                }

                Section("Settings") {
                    Toggle("Daily reminder", isOn: $reminders)
                    Picker("Appearance", selection: $appearance) {
                        Text("System").tag("system")
                        Text("Light").tag("light")
                        Text("Dark").tag("dark")
                    }
                    NavigationLink("Screen Time") { ScreenTimePlaceholder() }
                    NavigationLink("Account") { Text("Account").navigationTitle("Account") }
                }

                Section {
                    Link("Discord", destination: URL(string: "https://discord.gg/cogni")!)
                    Link("Privacy policy", destination: URL(string: "https://getcogni.app/privacy")!)
                    Link("Terms", destination: URL(string: "https://getcogni.app/terms")!)
                }

                Section {
                    Button("Sign out", role: .destructive) {}
                }

                #if DEBUG
                Section("Developer") {
                    Toggle("Cogni Pass", isOn: $model.hasPass)
                    Toggle("Has a sitting", isOn: Binding(
                        get: { !model.sittings.isEmpty },
                        set: { model.sittings = $0 ? [AppModel.sampleSitting()] : [] }
                    ))
                    Button("Complete current step") { model.markCurrentDone() }
                    Button("Reset plan") { model.resetPlan() }
                    Button("Replay onboarding") { onboarded = false }
                }
                #endif
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(.screen)
            .listRowBackground(Color.card)
            .navigationTitle("Profile")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Edit", systemImage: "pencil") {}
                }
            }
        }
    }
}

private struct ScreenTimePlaceholder: View {
    var body: some View {
        List {
            Section {
                Text("Pick the apps that eat your evenings. Cogni shields them and trades minutes back for finished sessions.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            Section {
                Button("Choose apps to shield") {}
            }
        }
        .navigationTitle("Screen Time")
    }
}

#Preview {
    ProfileView()
        .environment(AppModel())
        .tint(.cogniTeal)
}
