import SwiftUI

enum AppTab: Hashable {
    case iq, plan, exercises, battle, profile
}

// The five sections, same order as the site's top bar. The tab bar is the
// system one: it floats on Liquid Glass, shrinks on scroll, and on the Plan
// tab carries the "Start" bar as its bottom accessory (the Music MiniPlayer
// pattern) instead of a hand-made sticky button.
struct RootView: View {
    @Environment(AppModel.self) private var model
    // `-tab plan` as a launch argument opens on that tab (used by the screenshot script).
    @State private var tab: AppTab = {
        switch UserDefaults.standard.string(forKey: "tab") {
        case "plan": .plan
        case "exercises": .exercises
        case "battle": .battle
        case "profile": .profile
        default: .iq
        }
    }()

    var body: some View {
        TabView(selection: $tab) {
            Tab("IQ Test", systemImage: "brain.head.profile", value: .iq) {
                IQHomeView()
            }
            Tab("Plan", systemImage: "map.fill", value: .plan) {
                PlanView()
            }
            Tab("Exercises", systemImage: "square.grid.2x2.fill", value: .exercises) {
                ExercisesView()
            }
            Tab("Battle", systemImage: "bolt.fill", value: .battle) {
                BattleView()
            }
            Tab("Profile", systemImage: "person.crop.circle.fill", value: .profile) {
                ProfileView()
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .tabViewBottomAccessory(isEnabled: tab == .plan) {
            PlanStartBar()
        }
    }
}

#Preview {
    RootView()
        .environment(AppModel())
        .tint(.cogniTeal)
}
