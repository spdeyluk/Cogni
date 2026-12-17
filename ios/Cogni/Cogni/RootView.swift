import SwiftUI

enum AppTab: Hashable {
    case brain, exercises, studies
}

// The site's three sections, same order as its top bar: My brain, Exercises,
// Studies. The tab bar is the system one: it floats on Liquid Glass and
// shrinks on scroll. Settings live behind the person button on My brain, like
// the site's account card.
struct RootView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("onboarded") private var onboarded = false
    // `-onboarding 1` forces the intro; `-onboarded 1` suppresses it for screenshots.
    @State private var showOnboarding = UserDefaults.standard.bool(forKey: "onboarding")
    // `-tab exercises` as a launch argument opens on that tab (used by the screenshot script).
    @State private var tab: AppTab = {
        switch UserDefaults.standard.string(forKey: "tab") {
        case "exercises": .exercises
        case "studies": .studies
        default: .brain
        }
    }()

    var body: some View {
        @Bindable var model = model
        TabView(selection: $tab) {
            Tab("My brain", systemImage: "brain.head.profile", value: .brain) {
                MyBrainView()
            }
            Tab("Exercises", systemImage: "square.grid.2x2.fill", value: .exercises) {
                ExercisesView()
            }
            Tab("Studies", systemImage: "books.vertical.fill", value: .studies) {
                StudiesView(onTakeTest: { takeTest() }, onExplore: { tab = .exercises })
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .fullScreenCover(isPresented: $model.paywallPresented) {
            PaywallView(onClose: { model.paywallPresented = false })
        }
        .overlay {
            // A second presentation needs its own host view.
            Color.clear
                .allowsHitTesting(false)
                .fullScreenCover(isPresented: $showOnboarding) {
                    OnboardingView { startTest in
                        onboarded = true
                        showOnboarding = false
                        if startTest { takeTest() }
                    }
                }
        }
        .onAppear { if !onboarded { showOnboarding = true } }
        .onChange(of: onboarded) { _, done in if !done { showOnboarding = true } }
    }

    private func takeTest() {
        tab = .brain
        model.openMeasure = true
    }
}

#Preview {
    RootView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
