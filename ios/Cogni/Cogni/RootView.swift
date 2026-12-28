import SwiftUI

enum AppTab: Hashable {
    case shop, brain, exercises
}

// Shop · My brain · Exercises. The first tab was Home until 2026-12-28, when
// the owner made it the Shop (screen time bought with training) and moved the
// brain age to My brain. Studies is not a tab: it sits in Settings › About,
// like the site's sidebar Explore section.
// The tab bar is the system one: it floats
// on Liquid Glass and shrinks on scroll. Settings live behind the person
// button on My brain, like the site's account card.
struct RootView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    // `-tab exercises` as a launch argument opens on that tab (used by the screenshot script).
    @State private var tab: AppTab = {
        switch UserDefaults.standard.string(forKey: "tab") {
        case "brain": .brain
        case "exercises": .exercises
        default: .shop
        }
    }()

    var body: some View {
        #if DEBUG
        // `-emblems 1`: the emblem sheet instead of the app (art checks).
        if UserDefaults.standard.bool(forKey: "emblems") { EmblemGallery() } else { tabs }
        #else
        tabs
        #endif
    }

    private var tabs: some View {
        @Bindable var model = model
        return TabView(selection: $tab) {
            Tab("Shop", systemImage: "bag.fill", value: .shop) {
                ShopView()
            }
            Tab("My brain", systemImage: "brain.fill", value: .brain) {
                MyBrainView()
            }
            Tab("Exercises", systemImage: "square.grid.2x2.fill", value: .exercises) {
                ExercisesView()
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .fullScreenCover(isPresented: $model.paywallPresented) {
            PaywallView(onClose: { model.paywallPresented = false })
        }
        .background {
            // The exercise player: full screen over the tabs.
            Color.clear
                .allowsHitTesting(false)
                .fullScreenCover(item: $model.activePlay) { play in
                    ExercisePlayer(play: play) { model.activePlay = nil }
                        .environment(model)
                }
        }
        // "Take the test" from Studies: My brain consumes the flag and
        // opens Measure; the root only has to show the tab.
        .onChange(of: model.openMeasure, initial: true) { _, open in
            if open { tab = .brain }
        }
        // Screen time: re-lock if an unlock ran out while the app was away.
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { model.screenTime.refresh() }
        }
        .onChange(of: model.openExercises) { _, open in
            guard open else { return }
            model.openExercises = false
            tab = .exercises
        }
    }
}

#Preview {
    RootView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
