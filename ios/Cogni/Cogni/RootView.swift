import SwiftUI

enum AppTab: Hashable {
    case brain, exercises
}

// The site's two sections, same order as its top bar: My brain, Exercises.
// Studies is not a tab (owner, 2026-12-19): it sits in Settings › About, like
// the site's sidebar Explore section. The tab bar is the system one: it floats
// on Liquid Glass and shrinks on scroll. Settings live behind the person
// button on My brain, like the site's account card.
struct RootView: View {
    @Environment(AppModel.self) private var model
    // `-tab exercises` as a launch argument opens on that tab (used by the screenshot script).
    @State private var tab: AppTab = {
        switch UserDefaults.standard.string(forKey: "tab") {
        case "exercises": .exercises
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
