import SwiftUI

@main
struct CogniApp: App {
    @State private var model = AppModel()
    // Light is the house appearance (the kled.ai look); Profile › Appearance can override it.
    @AppStorage("appearance") private var appearance = "light"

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
