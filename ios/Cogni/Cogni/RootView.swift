import SwiftUI

enum AppTab: Hashable {
    case iq, plan, exercises, profile
}

// The four sections, same order as the site's top bar (Battle is parked for now). The tab bar is the
// system one: it floats on Liquid Glass, shrinks on scroll, and on the Plan
// tab carries the "Start" bar as its bottom accessory (the Music MiniPlayer
// pattern) instead of a hand-made sticky button.
struct RootView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("onboarded") private var onboarded = false
    @AppStorage("iqBattery") private var batteryRaw = Battery.full.rawValue
    // `-onboarding 1` forces the intro; `-onboarded 1` suppresses it for screenshots.
    @State private var showOnboarding = UserDefaults.standard.bool(forKey: "onboarding")
    // `-tab plan` as a launch argument opens on that tab (used by the screenshot script).
    @State private var tab: AppTab = {
        switch UserDefaults.standard.string(forKey: "tab") {
        case "plan": .plan
        case "exercises": .exercises
        case "profile": .profile
        default: .iq
        }
    }()

    var body: some View {
        @Bindable var model = model
        TabView(selection: $tab) {
            Tab("Measure", systemImage: "brain.head.profile", value: .iq) {
                IQHomeView()
            }
            Tab("Plan", systemImage: "map.fill", value: .plan) {
                PlanView()
            }
            Tab("Train", systemImage: "dumbbell.fill", value: .exercises) {
                ExercisesView()
            }
            Tab("Profile", systemImage: "person.crop.circle.fill", value: .profile) {
                ProfileView()
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .tabViewBottomAccessory(isEnabled: tab == .plan) {
            PlanStartBar()
        }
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
                        if startTest {
                            tab = .iq
                            model.pendingTest = Battery(rawValue: batteryRaw) ?? .full
                        }
                    }
                }
        }
        .onAppear { if !onboarded { showOnboarding = true } }
        .onChange(of: model.pendingTest) { _, pending in if pending != nil { tab = .iq } }
        .onChange(of: onboarded) { _, done in if !done { showOnboarding = true } }
    }
}

#Preview {
    RootView()
        .environment(AppModel())
        .tint(.cogniAccent)
}
