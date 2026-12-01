import SwiftUI

// Cogni for iPhone — native SwiftUI, iOS 26.
//
// The content layer borrows the website's grammar (white cards on a quiet
// grouped background, hairlines, one teal accent). The functional layer is
// left to the system: tab bar, navigation bars, sheets and buttons pick up
// Liquid Glass on their own, so nothing here paints its own glass.
@main
struct CogniApp: App {
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(.cogniTeal)
        }
    }
}
