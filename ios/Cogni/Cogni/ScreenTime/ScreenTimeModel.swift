import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings
import UIKit

// Training buys screen time (owner, 2026-12-19): the apps you pick stay locked
// until you spend tokens earned by training. The currency is the token
// (Token.swift; owner, 2026-12-28): a minute trained pays 40 tokens, the daily
// goal adds a bonus (see AppModel), 20 tokens buy a minute, unlocks come in
// 5 / 15 / 60 minutes, and at most 3 hours a day can be unlocked. (For a few
// hours that day there was no currency at all, only minutes; the owner then
// asked for the token and a price list.) The site still counts its own coins
// at other rates; map them when accounts sync.
//
// The balance is derived, not stored: tokens earned by every saved session
// minus what has been spent. The spend ledger lives in UserDefaults.
@Observable
final class ScreenTimeModel {
    // Everything is times 20 (owner, 2026-12-29: "300 coins for 15 minutes is
    // much more satisfying than 15 for 15"); the worth of training is the same.
    static let tokensPerMinute = 20
    static let tokensPerTrainedMinute = 40
    static let dailyCapMinutes = 180
    static let unlockOptions = [5, 15, 60]

    /// The price of an unlock: a token a minute.
    static func cost(_ minutes: Int) -> Int { minutes * tokensPerMinute }

    /// `tokens` is missing on entries written before the token (they cost a
    /// token a minute, like now); older ones carry a "points" figure on disk
    /// that is not read.
    struct Spend: Codable, Hashable {
        var date: Date
        var minutes: Int
        var tokens: Int?
    }

    private(set) var authorized = false
    private(set) var selection = FamilyActivitySelection()
    private(set) var unlockUntil: Date?
    private(set) var spends: [Spend] = []
    /// A short message when Screen Time refused something (shown on Home).
    var problem: String?

    private static let spendsKey = "screenTime.spends.v1"
    private var relockTask: Task<Void, Never>?

    init() {
        if let data = UserDefaults.standard.data(forKey: Self.spendsKey),
           let saved = try? JSONDecoder().decode([Spend].self, from: data) {
            spends = saved
        }
        // `-screenTimeDemo 1`: pretend two apps are chosen and locked; `2`: and
        // unlocked for 23 more minutes (screenshots; Screen Time is never touched).
        let demoMode = UserDefaults.standard.integer(forKey: "screenTimeDemo")
        demo = demoMode > 0
        if demoMode == 2 { unlockUntil = Date.now.addingTimeInterval(23 * 60 + 12) }
        refresh()
    }

    private(set) var demo = false

    // MARK: State

    var selectionCount: Int { demo ? 2 : CogniScreenTime.selectionCount(selection) }
    var isSetUp: Bool { demo || (authorized && selectionCount > 0) }
    var isUnlocked: Bool { (unlockUntil ?? .distantPast) > .now }

    var spentTokens: Int { spends.reduce(0) { $0 + Self.cost($1.minutes) } }

    /// Tokens left to spend, given the tokens earned so far.
    func balance(earned: Int) -> Int { max(0, earned - spentTokens) }

    var unlockedMinutesToday: Int {
        spends.filter { Calendar.current.isDateInToday($0.date) }.reduce(0) { $0 + $1.minutes }
    }

    var remainingMinutesToday: Int { max(0, Self.dailyCapMinutes - unlockedMinutesToday) }

    /// Re-reads authorization and the shared state; re-locks if an unlock
    /// ran out while nothing was watching.
    func refresh() {
        guard !demo else { return }
        authorized = AuthorizationCenter.shared.authorizationStatus == .approved
        selection = CogniScreenTime.loadSelection()
        unlockUntil = CogniScreenTime.unlockUntil
        if let until = unlockUntil, until <= .now {
            DeviceActivityCenter().stopMonitoring([CogniScreenTime.unlockActivity])
            CogniScreenTime.applyShield()
            unlockUntil = nil
        }
        scheduleRelockCheck()
    }

    // MARK: Actions

    /// Asks for Screen Time access. Returns true when granted.
    func requestAuthorization() async -> Bool {
        do {
            try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
            authorized = AuthorizationCenter.shared.authorizationStatus == .approved
            problem = nil
        } catch {
            authorized = false
            problem = Self.explain(error)
        }
        return authorized
    }

    /// Why access failed, in plain words. The simulator can never grant it
    /// (owner, 2026-12-23: "weird i have the setting enabled", on the simulator).
    private static func explain(_ error: Error) -> String {
        #if targetEnvironment(simulator)
        return "Locking apps doesn't work in the simulator. Run Cogni on your iPhone to set it up."
        #else
        switch error as? FamilyControlsError {
        case .authorizationCanceled:
            return "You didn't allow Screen Time access. Tap Choose apps to try again."
        case .restricted:
            return "Screen Time is restricted on this iPhone, so Cogni can't lock apps here."
        case .authorizationConflict:
            return "Another app already manages Screen Time on this iPhone. Turn that off first."
        case .networkError:
            return "Couldn't reach Apple to confirm. Check your connection and try again."
        case .invalidAccountType, .authenticationMethodUnavailable:
            return "Screen Time needs this iPhone signed in to iCloud with a passcode set."
        default:
            return "Screen Time access wasn't given. Turn it on in Settings › Screen Time, then try again."
        }
        #endif
    }

    /// Saves the picked apps and locks them right away (ends any unlock).
    func save(_ newSelection: FamilyActivitySelection) {
        CogniScreenTime.saveSelection(newSelection)
        DeviceActivityCenter().stopMonitoring([CogniScreenTime.unlockActivity])
        CogniScreenTime.applyShield()
        refresh()
    }

    /// Spends tokens on `minutes` of unlocked time. Returns false (and spends
    /// nothing) if the balance or today's cap doesn't allow it, or Screen
    /// Time refused the timer.
    @discardableResult
    func unlock(minutes: Int, earned: Int) -> Bool {
        let cost = Self.cost(minutes)
        guard isSetUp, minutes <= remainingMinutesToday, balance(earned: earned) >= cost else { return false }
        let now = Date.now
        // Extending a running unlock adds to its end.
        let start = max(now, unlockUntil ?? now)
        let end = start.addingTimeInterval(TimeInterval(minutes * 60))
        if !demo {
            let center = DeviceActivityCenter()
            center.stopMonitoring([CogniScreenTime.unlockActivity])
            let units: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
            // DeviceActivity refuses a window shorter than 15 minutes, and
            // the 5-minute unlock is shorter: such a window is started in
            // the past so it is long enough and still ends on time.
            // NOT YET TRIED ON A DEVICE (the simulator has no Screen Time).
            let windowStart = min(now, end.addingTimeInterval(-15 * 60))
            let schedule = DeviceActivitySchedule(
                intervalStart: Calendar.current.dateComponents(units, from: windowStart),
                intervalEnd: Calendar.current.dateComponents(units, from: end),
                repeats: false)
            do {
                try center.startMonitoring(CogniScreenTime.unlockActivity, during: schedule)
            } catch {
                problem = "Screen Time couldn't start the timer, so nothing was spent."
                return false
            }
            CogniScreenTime.clearShield(until: end)
        }
        spends.append(Spend(date: now, minutes: minutes, tokens: cost))
        saveSpends()
        unlockUntil = end
        problem = nil
        scheduleRelockCheck()
        return true
    }

    /// Ends an unlock early. Unused minutes are not refunded, like the site.
    func lockNow() {
        if !demo {
            DeviceActivityCenter().stopMonitoring([CogniScreenTime.unlockActivity])
            CogniScreenTime.applyShield()
        }
        unlockUntil = nil
        relockTask?.cancel()
    }

    func openSettings() {
        if let url = URL(string: UIApplication.openSettingsURLString) {
            UIApplication.shared.open(url)
        }
    }

    // MARK: Private

    private func saveSpends() {
        // Keep about a year of history; older spends no longer matter for the cap.
        let cutoff = Calendar.current.date(byAdding: .day, value: -400, to: .now) ?? .distantPast
        spends.removeAll { $0.date < cutoff }
        if let data = try? JSONEncoder().encode(spends) {
            UserDefaults.standard.set(data, forKey: Self.spendsKey)
        }
    }

    /// While the app is open, flips the card back to "Locked" when time runs
    /// out (the extension does the real re-lock).
    private func scheduleRelockCheck() {
        relockTask?.cancel()
        guard let until = unlockUntil, until > .now else { return }
        relockTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(until.timeIntervalSinceNow + 0.5))
            guard !Task.isCancelled else { return }
            if self?.demo == true { self?.unlockUntil = nil } else { self?.refresh() }
        }
    }
}
