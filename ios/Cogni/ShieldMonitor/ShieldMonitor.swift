import DeviceActivity
import ManagedSettings

/// Runs in the background when an unlock window bought with points ends and
/// puts the shield back up, even if Cogni itself is closed.
final class ShieldMonitor: DeviceActivityMonitor {
    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        if activity == CogniScreenTime.unlockActivity {
            CogniScreenTime.applyShield()
        }
    }
}
