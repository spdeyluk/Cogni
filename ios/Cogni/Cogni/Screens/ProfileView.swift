import SwiftUI

// Profile is a plain inset-grouped List: the most "default iOS" screen in the
// app on purpose. Identity on top, this month's numbers, settings.
struct ProfileView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("appearance") private var appearance = "light"
    @AppStorage("onboarded") private var onboarded = false
    @AppStorage("reminders") private var reminders = true

    var body: some View {
        @Bindable var model = model
        NavigationStack {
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
    
                Section("This month") {
                    LabeledContent("IQ", value: model.latest.map { "\($0.score)" } ?? "—")
                    LabeledContent("Sittings", value: "\(model.sittings.count)")
                    LabeledContent("Days trained", value: "\(model.daysTrained)")
                }
                .listRowBackground(Color.card)
    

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
                .listRowBackground(Color.card)
    
                Section {
                    Link("Discord", destination: URL(string: "https://discord.gg/cogni")!)
                    Link("Privacy policy", destination: URL(string: "https://getcogni.app/privacy")!)
                    Link("Terms", destination: URL(string: "https://getcogni.app/terms")!)
                }
                .listRowBackground(Color.card)
    
                Section {
                    Button("Sign out", role: .destructive) {}
                }
                .listRowBackground(Color.card)
    
                #if DEBUG
                Section("Developer") {
                    Toggle("Has a sitting", isOn: Binding(
                        get: { !model.sittings.isEmpty },
                        set: { model.sittings = $0 ? [AppModel.sampleSitting()] : [] }
                    ))
                    Button("Complete current step") { model.markCurrentDone() }
                    Button("Reset plan") { model.resetPlan() }
                    Button("Replay onboarding") { onboarded = false }
                }
                .listRowBackground(Color.card)
                    #endif
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .background(.screen)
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
    ProfileView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
