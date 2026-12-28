import SwiftUI

@main
struct CogniApp: App {
    @State private var model = AppModel()
    // Dark is the house appearance (black and white, owner 2026-12-28); Profile › Appearance can override it.
    @AppStorage("appearance") private var appearance = "dark"

    init() { LabAppearance.install() }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(.cogniAccent)
                .preferredColorScheme(appearance == "light" ? .light : appearance == "dark" ? .dark : nil)
        }
    }
}
