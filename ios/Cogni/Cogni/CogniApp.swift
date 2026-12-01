import SwiftUI

@main
struct CogniApp: App {
    @State private var model = AppModel()
    // Dark is the house appearance; Profile › Appearance can override it.
    @AppStorage("appearance") private var appearance = "dark"

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(.cogniTeal)
                .preferredColorScheme(appearance == "light" ? .light : appearance == "dark" ? .dark : nil)
        }
    }
}
