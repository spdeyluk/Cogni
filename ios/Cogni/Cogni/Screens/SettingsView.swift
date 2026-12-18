import SwiftUI

// Settings, the site's account card + drawer as a sheet from My brain: a
// plain inset-grouped List, the most "default iOS" screen in the app on
// purpose. Identity on top, preferences, about, then the danger zone.
struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var confirmReset = false
    @AppStorage("appearance") private var appearance = "light"
    @AppStorage("onboarded") private var onboarded = false
    @AppStorage("reminders") private var reminders = true
    // `-settings studies` (screenshots) opens straight on Studies.
    @State private var path: [String] = UserDefaults.standard.string(forKey: "settings") == "studies" ? ["studies"] : []

    var body: some View {
        @Bindable var model = model
        NavigationStack(path: $path) {
            List {
                Section {
                    HStack(spacing: 14) {
                        Circle()
                            .fill(Color.cogniAccent)
                            .frame(width: 56, height: 56)
                            .overlay(
                                Text(String(model.displayName.prefix(1)).uppercased())
                                    .font(.labTitle)
                                    .foregroundStyle(Color.cogniOnAccent)
                            )
                        VStack(alignment: .leading, spacing: 4) {
                            Text(model.displayName)
                                .font(.labTitle)
                            Text("@\(model.handle)").font(.caption).foregroundStyle(.muted)
                        }
                        Spacer()
                    }
                    .padding(.vertical, 6)
                }
                .listRowBackground(Color.card)
    
                Section("Preferences") {
                    Toggle("Daily reminder", isOn: $reminders)
                    Picker("Appearance", selection: $appearance) {
                        Text("System").tag("system")
                        Text("Light").tag("light")
                        Text("Dark").tag("dark")
                    }
                    NavigationLink("Screen Time") { ScreenTimePlaceholder() }
                }
                .listRowBackground(Color.card)
    
                Section("About") {
                    NavigationLink("Studies", value: "studies")
                    Link("Discord", destination: URL(string: "https://discord.gg/cogni")!)
                    Link("Privacy policy", destination: URL(string: "https://getcogni.app/privacy")!)
                    Link("Terms", destination: URL(string: "https://getcogni.app/terms")!)
                }
                .listRowBackground(Color.card)
    
                Section {
                    Button("Reset local progress", role: .destructive) { confirmReset = true }
                } header: {
                    Text("Danger zone")
                } footer: {
                    Text("Removes your scores, the measurement in progress and your answers from this iPhone.")
                }
                .listRowBackground(Color.card)
    
                #if DEBUG
                Section("Developer") {
                    Toggle("Has a sitting", isOn: Binding(
                        get: { !model.sittings.isEmpty },
                        set: { model.sittings = $0 ? [AppModel.sampleSitting()] : [] }
                    ))
                    Toggle("Measurement under way", isOn: Binding(
                        get: { model.attempt != nil },
                        set: { model.attempt = $0 ? AppModel.sampleAttempt() : nil }
                    ))
                    Button("Replay onboarding") { onboarded = false }
                }
                .listRowBackground(Color.card)
                    #endif
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(.screen)
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: String.self) { _ in
                StudiesView(
                    onTakeTest: { dismiss(); model.openMeasure = true },
                    onExplore: { dismiss(); model.openExercises = true }
                )
            }
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
            }
            .confirmationDialog("Reset local progress?", isPresented: $confirmReset, titleVisibility: .visible) {
                Button("Reset", role: .destructive) {
                    model.sittings = []
                    SittingStore.save([])
                    model.attempt = nil
                    model.answers = ProfileAnswers()
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("This can't be undone.")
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
                    .foregroundStyle(.muted)
            }
            Section {
                Button("Choose apps to shield") {}
            }
        }
        .navigationTitle("Screen Time")
    }
}

#Preview {
    SettingsView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
