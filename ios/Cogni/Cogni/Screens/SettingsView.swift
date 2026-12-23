import SwiftUI

// Settings, the site's account card + drawer as a sheet from My brain: a
// plain inset-grouped List, the most "default iOS" screen in the app on
// purpose. Identity on top, preferences, about, then the danger zone.
struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var confirmReset = false
    @AppStorage("appearance") private var appearance = "light"
    @AppStorage("reminders") private var reminders = true
    // `-settings studies` (screenshots) opens straight on Studies.
    @State private var path: [String] = ["studies", "profile"].contains(UserDefaults.standard.string(forKey: "settings") ?? "")
        ? [UserDefaults.standard.string(forKey: "settings") ?? ""] : []

    var body: some View {
        @Bindable var model = model
        NavigationStack(path: $path) {
            List {
                Section {
                    // The one place the name and username are edited.
                    NavigationLink(value: "profile") {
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
                            Text("Edit").font(.subheadline).foregroundStyle(.muted)
                        }
                        .padding(.vertical, 6)
                    }
                    .accessibilityLabel("Edit profile, \(model.displayName)")
                }
                .listRowBackground(Color.card)
    
                Section("Preferences") {
                    Toggle("Daily reminder", isOn: $reminders)
                        .tint(.cogniSwitch)
                    Picker("Appearance", selection: $appearance) {
                        Text("System").tag("system")
                        Text("Light").tag("light")
                        Text("Dark").tag("dark")
                    }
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
                }
                .listRowBackground(Color.card)
                    #endif
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(.screen)
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .navigationDestination(for: String.self) { page in
                if page == "profile" {
                    EditProfilePage()
                } else {
                    StudiesView(
                        onTakeTest: { dismiss(); model.openMeasure = true },
                        onExplore: { dismiss(); model.openExercises = true }
                    )
                }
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

#Preview {
    SettingsView()
        .environment(AppModel())
        .tint(.cogniAccent)
}

// Name and username, pushed from the profile row above.
private struct EditProfilePage: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var handle = ""

    var body: some View {
        Form {
            Section {
                TextField("Display name", text: $name)
                    .textContentType(.name)
                TextField("Username", text: $handle)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            } footer: {
                Text("Shown on your profile.")
            }
        }
        .navigationTitle("Edit profile")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("Save") {
                    let n = name.trimmingCharacters(in: .whitespacesAndNewlines)
                    let h = handle.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "@", with: "")
                    if !n.isEmpty { model.displayName = n }
                    if !h.isEmpty { model.handle = h.lowercased() }
                    dismiss()
                }
            }
        }
        .onAppear { name = model.displayName; handle = model.handle }
    }
}
