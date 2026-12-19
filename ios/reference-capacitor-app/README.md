# Reference only — not compiled

Kept from the Capacitor wrapper app that was retired on 2026-12-01 when the
native SwiftUI app in `ios/Cogni` replaced it. Reuse when those features land
natively:

- `PurchasesPlugin.swift` — StoreKit 2: product ids `com.spidey.cogni.pro.yearly` / `.weekly`, transaction listener, `apple-verify` hand-off.
- `ScreenTimeShared.swift`, `ScreenTimePlugin.swift`, `ShieldMonitor.swift` (ported 2026-12-19 to `ios/Cogni/Shared`, `ios/Cogni/ShieldMonitor` and `Cogni/ScreenTime/ScreenTimeModel.swift`) — Family Controls / ManagedSettings shielding, the DeviceActivity monitor extension (bundle `com.spidey.cogni.shieldmonitor`, app group `group.com.spidey.cogni`).
- `App.entitlements` — the capabilities the App ID already carries (family-controls, app group).
- `NativeLiquidGlassNavBar.swift` — the earlier UIKit glass nav bar experiment; the new app uses the system bars instead.
