import AppKit
import SwiftUI
import UserNotifications

private final class NotificationDelegate: NSObject, NSApplicationDelegate, UNUserNotificationCenterDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        UNUserNotificationCenter.current().delegate = self
        AppUpdater.shared.start()
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        AppUpdater.shared.state == .installing ? .terminateCancel : .terminateNow
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }
}

@main
enum SunsetLauncher {
    @MainActor static func main() async {
        if CommandLine.arguments.dropFirst().contains("--background-sync") {
            guard BackgroundSync.shared.agentDidLaunch() else { return }
            await SunsetStore.runBackground()
            return
        }
        Sunset.main()
    }
}

struct Sunset: App {
    @NSApplicationDelegateAdaptor(NotificationDelegate.self) private var delegate
    @StateObject private var store = SunsetStore()

    var body: some Scene {
        Window("Sunset", id: "main") {
            MainView()
                .environmentObject(store)
                .environment(\.locale, store.locale)
                .preferredColorScheme(store.colorScheme)
                .tint(Palette.heat)
        }
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: 928, height: 636)
        MenuBarExtra("Sunset", systemImage: "sunset.fill") {
            QuickMenu().environmentObject(store).environment(\.locale, store.locale)
        }
    }
}

private struct QuickMenu: View {
    @EnvironmentObject private var store: SunsetStore
    @Environment(\.openWindow) private var openWindow

    private func show() {
        openWindow(id: "main")
        NSApp.activate(ignoringOtherApps: true)
    }

    var body: some View {
        Button(store.t(.open)) { show() }
        Divider()
        let coming = store.catalog?.models.filter { $0.isUpcoming && store.favorites.contains($0.key) }
            .sorted { ($0.date ?? "") < ($1.date ?? "") } ?? []
        if coming.isEmpty {
            Text(store.t(.noUpcoming))
        } else {
            Text(store.t(.following))
            ForEach(Array(coming.prefix(8)), id: \.key) { model in
                Button("\(store.language.date(model.day))   \(model.id) · \(store.status(model.status))") {
                    show()
                    store.detail = model
                }
            }
        }
        Divider()
        Button(store.t(.settings) + "…") { show(); store.showSettings = true }
        Button(store.t(.quit)) { NSApp.terminate(nil) }.keyboardShortcut("q")
    }
}
