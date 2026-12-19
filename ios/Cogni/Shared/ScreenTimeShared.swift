import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings

// Shared by the app and the ShieldMonitor extension through the app group
// (ported from ios/reference-capacitor-app/ScreenTimeShared.swift). The app
// picks the apps and starts unlock windows; the extension puts the shield
// back when a window ends, even with Cogni closed.
nonisolated enum CogniScreenTime {
    static let appGroupId = "group.com.spidey.cogni"
    static let selectionKey = "cogni.screenTime.selection.v1"
    static let unlockUntilKey = "cogni.screenTime.unlockUntil.v1"
    static let shieldActiveKey = "cogni.screenTime.shieldActive.v1"
    static var unlockActivity: DeviceActivityName { DeviceActivityName("cogni.unlock") }

    static var defaults: UserDefaults? { UserDefaults(suiteName: appGroupId) }

    static var shieldStore: ManagedSettingsStore {
        ManagedSettingsStore(named: ManagedSettingsStore.Name("cogni.shield"))
    }

    static func loadSelection() -> FamilyActivitySelection {
        guard let data = defaults?.data(forKey: selectionKey),
              let selection = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data)
        else { return FamilyActivitySelection() }
        return selection
    }

    static func saveSelection(_ selection: FamilyActivitySelection) {
        guard let data = try? JSONEncoder().encode(selection) else { return }
        defaults?.set(data, forKey: selectionKey)
    }

    static func selectionCount(_ selection: FamilyActivitySelection) -> Int {
        selection.applicationTokens.count + selection.categoryTokens.count + selection.webDomainTokens.count
    }

    /// Unlock end as a date, or nil when nothing is unlocked.
    static var unlockUntil: Date? {
        let t = defaults?.double(forKey: unlockUntilKey) ?? 0
        return t > 0 ? Date(timeIntervalSince1970: t) : nil
    }

    /// Puts the shield on the chosen apps (or clears it if none are chosen)
    /// and ends any unlock.
    static func applyShield() {
        let selection = loadSelection()
        let store = shieldStore
        if selectionCount(selection) > 0 {
            store.shield.applications = selection.applicationTokens.isEmpty ? nil : selection.applicationTokens
            store.shield.applicationCategories = selection.categoryTokens.isEmpty ? nil : .specific(selection.categoryTokens)
            store.shield.webDomains = selection.webDomainTokens.isEmpty ? nil : selection.webDomainTokens
            defaults?.set(true, forKey: shieldActiveKey)
        } else {
            store.clearAllSettings()
            defaults?.set(false, forKey: shieldActiveKey)
        }
        defaults?.set(0.0, forKey: unlockUntilKey)
    }

    /// Lifts the shield until `until`; the extension re-applies it then.
    static func clearShield(until: Date) {
        shieldStore.clearAllSettings()
        defaults?.set(false, forKey: shieldActiveKey)
        defaults?.set(until.timeIntervalSince1970, forKey: unlockUntilKey)
    }
}
