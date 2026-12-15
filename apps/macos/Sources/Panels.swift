import SwiftUI
import ServiceManagement

struct Preferences: View {
    @EnvironmentObject private var store: SunsetStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @ObservedObject private var background = BackgroundSync.shared
    @ObservedObject private var updater = AppUpdater.shared

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 16) {
                Text(store.t(.settings)).font(.title2.bold())
                Spacer()
                Button {
                    dismiss()
                    DispatchQueue.main.async { store.showingImport = true }
                } label: {
                    Label(store.t(.importSchedule) + "…", systemImage: "square.and.arrow.down")
                }
                .buttonStyle(.plain).foregroundStyle(.secondary).help(store.t(.importFile))
                Button(store.t(.done)) { dismiss() }.keyboardShortcut(.cancelAction)
            }
            .padding(.horizontal, 22).padding(.vertical, 17)
            ViewThatFits(in: .vertical) {
                options.fixedSize(horizontal: false, vertical: true)
                ScrollView { options }
            }
        }
        .frame(width: 548).frame(maxHeight: 516)
        .background(scheme == .dark ? Color(white: 0.12) : Color(white: 0.965))
        .background(InitialWindowFocus())
        .onAppear { updater.check() }
    }

    private var options: some View {
        VStack(spacing: 14) {
            group {
                row(.language, "globe") {
                    Picker(store.t(.language), selection: $store.language) {
                        ForEach(Language.allCases, id: \.self) { Text($0.label).tag($0) }
                    }.pickerStyle(.menu).fixedSize()
                }
                separator
                row(.appearance, "circle.lefthalf.filled") {
                    Picker(store.t(.appearance), selection: $store.theme) {
                        Text(store.t(.system)).tag("system")
                        Text(store.t(.light)).tag("light")
                        Text(store.t(.dark)).tag("dark")
                    }.pickerStyle(.segmented).fixedSize()
                }
            }
            group {
                reminders
                if store.remoteEnabled {
                    separator
                    syncSettings
                }
            }
            if ReleaseChannel.current != nil {
                appUpdates
            } else if !store.remoteEnabled {
                Text(store.t(.snapshot)).font(.callout).foregroundStyle(.secondary)
            }
        }
        .padding(.horizontal, 20).padding(.bottom, 20)
    }

    private func group<Content: View>(@ViewBuilder content: () -> Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: 12, style: .continuous)
        return VStack(alignment: .leading, spacing: 0, content: content)
            .padding(.horizontal, 16).padding(.vertical, 2)
            .background(Color.white.opacity(scheme == .dark ? 0.055 : 0.86), in: shape)
            .overlay(shape.strokeBorder(Color.primary.opacity(0.075)))
    }

    private var separator: some View { Divider().padding(.leading, 28) }

    private func row<Control: View>(_ title: Copy, _ symbol: String, hint: Copy? = nil,
                                    @ViewBuilder control: () -> Control) -> some View {
        HStack(spacing: 10) {
            Image(systemName: symbol).foregroundStyle(.secondary)
                .frame(width: 18).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                Text(store.t(title)).fontWeight(.medium)
                if let hint { caption(hint) }
            }
            Spacer(minLength: 0)
            control().labelsHidden()
        }
        .frame(minHeight: 24).padding(.vertical, 10)
    }

    private func caption(_ text: Copy, warning: Bool = false) -> some View {
        Text(store.t(text)).font(.callout).lineSpacing(2)
            .foregroundStyle(warning ? Color.orange : Color.secondary)
            .fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder private var reminders: some View {
        row(.notify, "bell", hint: .dates) {
            Toggle(store.t(.notify), isOn: Binding(get: { store.enabled }, set: store.requestAlerts))
                .toggleStyle(.switch)
        }
        if store.denied || store.notificationFailure {
            caption(store.denied ? .denied : .failure, warning: true)
                .padding(.leading, 28).padding(.bottom, 12)
        }
        if store.enabled && !store.denied {
            VStack(alignment: .leading, spacing: 9) {
                HStack {
                    Text(store.t(.remind)).foregroundStyle(.secondary)
                    Spacer()
                    Text(store.t(.localTime)).foregroundStyle(.secondary)
                    Picker(store.t(.localTime), selection: $store.hour) {
                        ForEach(0..<24, id: \.self) { Text(String(format: "%02d:00", $0)).tag($0) }
                    }.labelsHidden().pickerStyle(.menu).fixedSize()
                }
                .font(.callout)
                HStack(spacing: 6) {
                    ForEach([0, 1, 3, 7, 14, 30, 90], id: \.self) { day in
                        reminderDay(day)
                    }
                }
            }
            .padding(.leading, 28).padding(.bottom, 14)
        }
    }

    private func reminderDay(_ day: Int) -> some View {
        let selected = store.leadDays.contains(day)
        let label = store.language.reminderOffset(day)
        let shortLabel = store.language == .english && day > 0 ? "\(day)d" : label
        return Button {
            if selected { store.leadDays.remove(day) } else { store.leadDays.insert(day) }
        } label: {
            HStack(spacing: 2) {
                if selected {
                    Image(systemName: "checkmark").font(.system(size: 9, weight: .bold)).accessibilityHidden(true)
                }
                Text(shortLabel).font(.system(size: 12, weight: selected ? .semibold : .regular))
                    .monospacedDigit().lineLimit(1).minimumScaleFactor(0.85)
            }
            .padding(.horizontal, 4)
            .foregroundStyle(selected ? (scheme == .dark ? Color.orange : Palette.selected) : .primary)
            .frame(maxWidth: .infinity).frame(height: 28)
            .background(selected ? Palette.heat.opacity(0.14) : Color.secondary.opacity(0.09),
                        in: RoundedRectangle(cornerRadius: 7, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityLabel(label).help(label)
    }

    @ViewBuilder private var syncSettings: some View {
        row(.backgroundSync, "arrow.triangle.2.circlepath",
            hint: background.busy && background.requested ? .backgroundChecking : .backgroundHint) {
            Toggle(store.t(.backgroundSync), isOn: Binding(get: { background.requested }, set: { enabled in
                Task { await background.setEnabled(enabled) }
            })).toggleStyle(.switch).disabled(background.busy || updating)
        }
        .onAppear { background.refreshStatus() }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
            background.refreshStatus()
        }
        if !background.busy && (background.failed || background.status == .requiresApproval) {
            VStack(alignment: .leading, spacing: 6) {
                caption(background.status == .requiresApproval ? .backgroundApproval : .backgroundFailed, warning: true)
                Button(store.t(.loginItems)) { SMAppService.openSystemSettingsLoginItems() }
            }.padding(.leading, 28).padding(.bottom, 12)
        }
        if store.privateSync && store.offline {
            caption(.privateSyncFailed).padding(.leading, 28).padding(.bottom, 12)
        }
    }

    private var updating: Bool {
        updater.state == .downloading || updater.state == .installing
    }

    private var updateMessage: Copy? {
        switch updater.state {
        case .idle: return nil
        case .checking: return .checkingUpdate
        case .current: return .upToDate
        case .available: return .updateRestart
        case .downloading: return .downloadingUpdate
        case .installing: return .installingUpdate
        case .checkFailed: return .checkUpdateFailed
        case .invalidUpdate: return .invalidUpdate
        case .installFailed: return .installUpdateFailed
        case .needsApplications: return .moveToApplications
        case .rolledBack: return .updateRolledBack
        }
    }

    private var appUpdates: some View {
        HStack(spacing: 12) {
            Image(nsImage: NSApplication.shared.applicationIconImage)
                .resizable().frame(width: 46, height: 46).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 6) {
                    Text("Sunset").fontWeight(.semibold)
                    Text(updater.currentVersion).monospacedDigit()
                        .accessibilityLabel(store.t(.currentVersion) + " " + updater.currentVersion)
                    if let latest = updater.latestVersion, latest != updater.currentVersion {
                        Text("· " + store.t(.latestVersion) + " " + latest)
                            .font(.callout.monospacedDigit()).foregroundStyle(.secondary)
                    }
                }
                if let message = updateMessage { caption(message) }
            }
            Spacer(minLength: 0)
            VStack(alignment: .trailing, spacing: 6) {
                if updating || updater.state == .checking {
                    ProgressView().controlSize(.small)
                } else if updater.hasUpdate && (updater.state == .available || updater.state == .installFailed) {
                    Button(store.t(.installUpdate)) { updater.install() }
                        .buttonStyle(.borderedProminent).disabled(background.busy)
                } else {
                    Button(store.t(.checkUpdate)) { updater.check(force: true) }
                }
                if let url = updater.releaseURL {
                    Link(store.t(.releaseNotes), destination: url)
                        .font(.callout).foregroundStyle(.secondary)
                }
            }.fixedSize()
        }
        .padding(.leading, 4).padding(.trailing, 12).padding(.top, 3)
        .accessibilityElement(children: .contain).accessibilityLabel(store.t(.appUpdates))
    }
}

struct StatusGuide: View {
    @EnvironmentObject private var store: SunsetStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(store.t(.statusGuide)).font(.title2.bold())
                Spacer()
                Button(store.t(.done)) { dismiss() }.keyboardShortcut(.cancelAction)
            }
            Text(store.t(.guideHint)).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(FilterOption.statusChoices, id: \.0) { code, _ in
                        Divider()
                        HStack(alignment: .center, spacing: 12) {
                            StatusBadge(code: code).frame(width: 112, alignment: .leading)
                            Text(store.language.statusExplanation(code))
                                .font(.system(size: 12)).lineSpacing(1)
                                .fixedSize(horizontal: false, vertical: true)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }.padding(.vertical, 5).frame(minHeight: 42)
                            .accessibilityElement(children: .combine)
                    }
                }
            }
        }.controlSize(.regular).padding(22).frame(width: 568, height: 508)
            .background(InitialWindowFocus())
    }
}

struct Detail: View {
    @EnvironmentObject private var store: SunsetStore
    @Environment(\.dismiss) private var dismiss
    let model: Model
    @State private var copied = false

    private func field(_ title: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 16) {
            Text(title).foregroundStyle(.secondary).frame(width: 122, alignment: .leading)
            Text(value).textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Circle().fill(Palette.color(model.provider)).frame(width: 8, height: 8)
                Text(Palette.name(model.provider)).font(.headline)
                Spacer()
                Button(store.t(.done)) { dismiss() }.keyboardShortcut(.cancelAction)
            }
            HStack {
                Text(model.id).font(.title2.bold()).textSelection(.enabled).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 3)
                Button {
                    NSPasteboard.general.clearContents()
                    copied = NSPasteboard.general.setString(model.id, forType: .string)
                } label: {
                    Image(systemName: copied ? "checkmark" : "doc.on.doc").frame(width: 26, height: 24)
                }.buttonStyle(.plain).help(store.t(copied ? .copied : .copyID)).accessibilityLabel(store.t(.copyID))
            }
            Divider()
            field(store.t(.platform), model.platform + " · " + (model.region == "global" ? store.t(.world) : model.region))
            field(store.t(.modelType), store.language.name(model.kind))
            HStack(spacing: 16) {
                Text(store.t(.status)).foregroundStyle(.secondary).frame(width: 122, alignment: .leading)
                StatusBadge(code: model.status)
                if let days = model.daysRemaining(from: Date()) { Text(store.language.countdown(days)).font(.callout.bold()) }
            }
            Text(store.language.statusExplanation(model.status))
                .lineSpacing(2)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(11).background(.secondary.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
            field(store.t(.notice), model.announced.map { store.language.date(Dates.day($0)) } ?? "—")
            if let instant = model.instant {
                field(store.language.milestoneTitle(model.status),
                      instant.formatted(.dateTime.locale(store.locale).year().month().day().hour().minute().timeZone()))
                field(store.t(.original), model.dateTime ?? "—")
            } else if let date = model.day {
                field(store.language.milestoneTitle(model.status), store.language.date(date))
            }
            if let limit = model.notBefore.flatMap(Dates.day) {
                field(store.t(.supportedUntil), store.language.date(limit))
            }
            field(store.t(.replacement), model.replacement ?? "—")
            Divider()
            HStack {
                Link(destination: model.source) { Label(store.t(.source), systemImage: "arrow.up.right.square") }
                Spacer()
                Button { store.toggle(model) } label: {
                    Label(store.favorites.contains(model.key) ? store.t(.unfollow) : store.t(.follow),
                          systemImage: store.favorites.contains(model.key) ? "star.fill" : "star").padding(.vertical, 2)
                }
            }
        }.controlSize(.regular).padding(24).frame(width: 488)
            .background(InitialWindowFocus())
    }
}

struct SupportPanel: View {
    @EnvironmentObject private var store: SunsetStore
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false

    private var sponsor: URL? {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: "SunsetSponsorURL") as? String,
              let url = URL(string: raw), url.scheme == "https", url.host != nil, url.user == nil, url.password == nil else { return nil }
        return url
    }

    @ViewBuilder private var gitHub: some View {
        if let repository = Bundle.main.object(forInfoDictionaryKey: "SunsetRepository") as? String,
           let destination = URL(string: "https://github.com/" + repository) {
            Link(destination: destination) {
                Label(store.t(.gitHubProject), systemImage: "arrow.up.right.square")
            }.buttonStyle(.bordered).help(destination.absoluteString)
        }
    }

    var body: some View {
        VStack(spacing: 14) {
            HStack {
                Label(store.t(.support), systemImage: "heart.fill").foregroundStyle(Palette.heat).fontWeight(.semibold)
                Spacer()
                Button(store.t(.done)) { dismiss() }.keyboardShortcut(.cancelAction)
            }
            VStack(spacing: 8) {
                Image(systemName: "sunset.fill").font(.system(size: 35, weight: .medium)).foregroundStyle(Palette.heat)
                Text(store.t(.thanks)).font(.system(size: 19, weight: .semibold, design: .rounded))
                if let sponsor {
                    Text(store.t(.sponsorImpact)).lineSpacing(2).foregroundStyle(.secondary)
                    Link(destination: sponsor) { Label(store.t(.donate), systemImage: "heart.fill") }
                        .buttonStyle(.borderedProminent).padding(.top, 4)
                } else {
                    Text(store.t(.pending)).font(.callout)
                }
            }.frame(maxWidth: .infinity).padding(.vertical, 20).padding(.horizontal, 12)
                .background(LinearGradient(colors: [Color.orange.opacity(0.16), Palette.heat.opacity(0.06)],
                                           startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 14))
            Text(store.t(.contribute)).lineSpacing(2)
            HStack(spacing: 12) {
                Button {
                    let text = [Copy.model, .platform, .correction, .source].map { store.t($0) + " — " }.joined(separator: "\n")
                    NSPasteboard.general.clearContents()
                    copied = NSPasteboard.general.setString(text, forType: .string)
                } label: {
                    Label(store.t(copied ? .copied : .copyReport), systemImage: copied ? "checkmark" : "doc.on.doc")
                }
                gitHub
            }
        }.multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            .padding(22).frame(width: 420)
            .background(InitialWindowFocus())
    }
}
