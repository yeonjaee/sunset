import SwiftUI
import UniformTypeIdentifiers

// Let AppKit finish choosing its initial control, then leave focus on the
// window. Only the first presentation is affected, so Tab and ⌘F still work.
struct InitialWindowFocus: NSViewRepresentable {
    final class Anchor: NSView {
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            NotificationCenter.default.removeObserver(self, name: NSWindow.didBecomeKeyNotification, object: nil)
            guard let window else { return }
            if window.isKeyWindow {
                focusWindow(nil)
            } else {
                NotificationCenter.default.addObserver(self, selector: #selector(focusWindow(_:)),
                    name: NSWindow.didBecomeKeyNotification, object: window)
            }
        }

        @objc private func focusWindow(_ notification: Notification?) {
            NotificationCenter.default.removeObserver(self, name: NSWindow.didBecomeKeyNotification, object: nil)
            DispatchQueue.main.async { [weak self] in
                guard let window = self?.window, window.isKeyWindow else { return }
                window.makeFirstResponder(nil)
            }
        }
    }

    func makeNSView(context: Context) -> Anchor { Anchor() }
    func updateNSView(_ nsView: Anchor, context: Context) {}
}

enum Palette {
    static let selected = Color(red: 0.77, green: 0.26, blue: 0.07)
    static let heat = Color(red: 0.96, green: 0.34, blue: 0.13)
    static let providers = ["deepseek", "openai", "google", "zai", "anthropic"]
    static func name(_ provider: String) -> String {
        ["deepseek": "DeepSeek", "openai": "OpenAI", "google": "Google", "zai": "Z.ai",
         "anthropic": "Anthropic", "qwen": "Qwen"][provider] ?? provider
    }
    static func color(_ provider: String) -> Color {
        switch provider {
        case "deepseek": return Color.indigo
        case "openai": return Color(red: 0.1, green: 0.59, blue: 0.47)
        case "zai": return Color.teal
        case "anthropic": return Color(red: 0.83, green: 0.44, blue: 0.28)
        case "google": return Color(red: 0.24, green: 0.5, blue: 0.95)
        default: return .purple
        }
    }
    static func status(_ code: String, scheme: ColorScheme) -> (background: Color, foreground: Color) {
        // Light background and foreground, followed by their dark counterparts.
        let colors: (UInt32, UInt32, UInt32, UInt32)
        switch code {
        case "active", "cancelled": colors = (0xDAFBE1, 0x116329, 0x143D24, 0x7EE787)
        case "scheduled": colors = (0xFFEBE9, 0xA40E26, 0x4B161D, 0xFFA198)
        case "earliest": colors = (0xFFF8C5, 0x7D4E00, 0x412F08, 0xE3B341)
        case "reroute": colors = (0xDDF4FF, 0x0550AE, 0x0C2D6B, 0xA5D6FF)
        case "retired": colors = (0xE8EBEF, 0x343B43, 0x343B43, 0xD1D9E0)
        case "deprecated": colors = (0xFFF1E5, 0x953800, 0x472700, 0xFFB77C)
        case "restricted": colors = (0xFBEFFF, 0x762C96, 0x37204D, 0xDEB7FF)
        default: colors = (0xF1F3F5, 0x59636E, 0x272C33, 0xB7C0CC)
        }
        func rgb(_ value: UInt32) -> Color {
            Color(.sRGB, red: Double(value >> 16) / 255,
                  green: Double((value >> 8) & 0xff) / 255, blue: Double(value & 0xff) / 255)
        }
        return scheme == .dark ? (rgb(colors.2), rgb(colors.3)) : (rgb(colors.0), rgb(colors.1))
    }
}

extension ModelType {
    var symbol: String {
        switch self {
        case .text: return "text.alignleft"
        case .image: return "photo"
        case .video: return "film"
        case .tts: return "speaker.wave.2"
        case .stt: return "mic"
        case .embedding: return "circle.hexagongrid"
        case .audio: return "waveform"
        case .multimodal: return "square.stack.3d.up"
        case .moderation: return "checkmark.shield"
        case .rerank: return "arrow.up.arrow.down"
        case .other: return "ellipsis.circle"
        }
    }
}

struct FilterOption: Identifiable {
    let id, title, symbol: String

    @MainActor static func types(_ store: SunsetStore) -> [Self] {
        [Self(id: "any", title: store.t(.allTypes), symbol: "square.grid.2x2")] + ModelType.allCases.map {
            Self(id: $0.rawValue, title: store.language.name($0), symbol: $0.symbol)
        }
    }

    static let statusChoices = [("scheduled", "calendar.badge.checkmark"), ("earliest", "calendar"),
                                ("reroute", "arrow.triangle.branch"), ("restricted", "lock"),
                                ("deprecated", "exclamationmark.triangle"), ("active", "checkmark.circle"),
                                ("retired", "archivebox"), ("cancelled", "arrow.uturn.backward"),
                                ("unknown", "questionmark.circle")]

    @MainActor static func statuses(_ store: SunsetStore) -> [Self] {
        return [Self(id: "any", title: store.t(.allStatuses), symbol: "line.3.horizontal.decrease"),
                Self(id: "due", title: store.t(.upcoming), symbol: "clock")] + statusChoices.map {
            Self(id: $0.0, title: store.status($0.0), symbol: $0.1)
        }
    }
}

struct MainView: View {
    @EnvironmentObject var store: SunsetStore
    @Environment(\.colorScheme) private var scheme
    @ObservedObject private var updater = AppUpdater.shared
    @State var filters = ModelFilter()
    @State var mode = 0
    @State var selectedDate = Date()
    @State private var showStatusGuide = false
    @FocusState private var searching: Bool

    private var paper: Color {
        scheme == .light ? Color(red: 1, green: 0.996, blue: 0.986) : Color(white: 0.104)
    }
    private var models: [Model] { store.catalog?.models ?? [] }
    private var title: String {
        switch filters.scope {
        case "all": return store.t(.all)
        case "stars": return store.t(.following)
        default: return Palette.name(filters.scope)
        }
    }
    private func choice(_ key: String, _ name: String, _ symbol: String?, _ count: Int) -> some View {
        Button {
            filters.scope = key
        } label: {
            HStack(spacing: 7) {
                if let symbol {
                    Image(systemName: symbol).frame(width: 16)
                } else {
                    Circle().fill(Palette.color(key)).frame(width: 8, height: 8).frame(width: 16)
                }
                Text(name).fontWeight(filters.scope == key ? .semibold : .regular).lineLimit(1).minimumScaleFactor(0.9)
                Spacer(minLength: 2)
                Text(String(count)).font(.caption.monospacedDigit()).foregroundStyle(.secondary).fixedSize()
            }
            .padding(.horizontal, 9).frame(height: 32)
            .background(filters.scope == key ? Palette.heat.opacity(0.14) : Color.clear, in: RoundedRectangle(cornerRadius: 8))
            .contentShape(Rectangle())
        }.buttonStyle(.plain).accessibilityAddTraits(filters.scope == key ? .isSelected : [])
    }
    private var sidebar: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Image(systemName: "sunset.fill").font(.system(size: 20, weight: .semibold)).foregroundStyle(Palette.heat)
                Text("Sunset").font(.system(size: 20, weight: .semibold, design: .rounded))
            }.padding(.leading, 10).padding(.bottom, 21)
            choice("all", store.t(.allShort), "square.grid.2x2", models.count)
            choice("stars", store.t(.following), "star", models.filter { store.favorites.contains($0.key) }.count)
            Text(store.t(.providers)).font(.caption.weight(.semibold)).tracking(0.7)
                .foregroundStyle(.secondary).padding(.top, 19).padding(.bottom, 5).padding(.leading, 10)
            let providerCounts = Dictionary(grouping: models, by: \.provider).mapValues(\.count)
            let remaining = providerCounts.keys.filter { !Palette.providers.contains($0) }.sorted()
            ForEach(Palette.providers.filter { providerCounts[$0] != nil }, id: \.self) { provider in
                choice(provider, Palette.name(provider), nil, providerCounts[provider] ?? 0)
            }
            if !remaining.isEmpty { Divider().padding(.horizontal, 9) }
            ForEach(remaining, id: \.self) { provider in
                choice(provider, Palette.name(provider), nil, providerCounts[provider] ?? 0)
            }
            Spacer()
            Button { store.showSupport = true } label: {
                Label {
                    Text(store.t(.support)).lineLimit(1).minimumScaleFactor(0.9)
                } icon: {
                    Image(systemName: "heart.fill").foregroundStyle(Palette.heat)
                }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
            }.buttonStyle(.plain).padding(.horizontal, 9).frame(height: 30)
            Button { store.showSettings = true } label: {
                Label(store.t(.settings), systemImage: "gearshape")
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .overlay(alignment: .trailing) {
                        if updater.hasUpdate {
                            Circle().fill(Palette.heat).frame(width: 7, height: 7).accessibilityHidden(true)
                        }
                    }.contentShape(Rectangle())
            }.buttonStyle(.plain).padding(.horizontal, 9).frame(height: 30).keyboardShortcut(",")
                .accessibilityValue(updater.hasUpdate ? store.t(.updateAvailable) : "")
            Divider().padding(.vertical, 6)
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(store.offline ? store.t(.offline) :
                         store.remoteEnabled ? store.t(.lastCheck) : store.t(.local))
                        .fontWeight(.medium)
                    if let date = store.remoteEnabled ? store.lastCheck : store.catalog.flatMap({ Dates.timestamp($0.updatedAt) }) {
                        Text(date.formatted(.dateTime.locale(store.locale).month(.twoDigits).day().hour().minute())).foregroundStyle(.secondary)
                    }
                }.font(.caption)
                Spacer()
                Button {
                    if store.remoteEnabled { Task { await store.refresh() } }
                    else { store.showingImport = true }
                } label: {
                    Image(systemName: store.remoteEnabled ? "arrow.clockwise" : "square.and.arrow.down")
                        .frame(width: 30, height: 30).contentShape(Rectangle())
                }.buttonStyle(.plain).disabled(store.refreshing)
                    .help(store.remoteEnabled ? store.t(.refresh) : store.t(.importFile))
            }.padding(.horizontal, 10)
        }
        .padding(.horizontal, 12).padding(.top, 18).padding(.bottom, 18)
        .frame(width: 188)
        .background(scheme == .light ? Color(red: 0.966, green: 0.956, blue: 0.932) : Color(white: 0.145))
    }

    private var modes: some View {
        HStack(spacing: 2) {
            ForEach(0..<3, id: \.self) { index in
                let selected = mode == index
                let label: Copy = [.list, .month, .timeline][index]
                Button { mode = index } label: {
                    HStack(spacing: 5) {
                        Image(systemName: ["list.bullet", "calendar", "clock"][index])
                        Text(store.t(label)).lineLimit(1)
                    }.font(.system(size: 12, weight: selected ? .semibold : .regular))
                        .padding(.horizontal, 10).frame(height: 28)
                        .background(selected ? (scheme == .light ? Color.white : Color(white: 0.28)) : Color.clear,
                                    in: RoundedRectangle(cornerRadius: 6))
                        .contentShape(Rectangle())
                }.buttonStyle(.plain).accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .padding(3).background(.secondary.opacity(0.12), in: RoundedRectangle(cornerRadius: 9))
        .fixedSize().accessibilityLabel(store.t(.switchMode))
    }

    private func filterMenu(_ title: Copy, _ options: [FilterOption], selection: Binding<String>) -> some View {
        let current = options.first { $0.id == selection.wrappedValue } ?? options[0]
        let active = current.id != "any"
        return Menu {
            Picker(store.t(title), selection: selection) {
                ForEach(options) { item in
                    if item.id == "scheduled" || item.id == "text" { Divider() }
                    Label(item.title, systemImage: item.symbol).tag(item.id)
                }
            }.pickerStyle(.inline)
            if title == .status {
                Divider()
                Button { showStatusGuide = true } label: {
                    Label(store.t(.statusGuide), systemImage: "info.circle")
                }
            }
        } label: {
            HStack(spacing: 6) {
                Image(systemName: current.symbol).frame(width: 15)
                    .foregroundStyle(active ? (scheme == .dark ? .orange : Palette.selected) : Color.secondary)
                Text(current.title).lineLimit(1).minimumScaleFactor(0.92)
                Spacer(minLength: 1)
                Image(systemName: "chevron.down").font(.caption).foregroundStyle(.secondary)
            }.padding(.horizontal, 10).frame(width: 154, height: 34)
                .background(active ? Palette.heat.opacity(0.10) : Color.secondary.opacity(0.07), in: RoundedRectangle(cornerRadius: 8))
                .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(active ? Palette.heat.opacity(0.45) : Color.secondary.opacity(0.25)))
                .contentShape(Rectangle())
        }.menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden)
            .accessibilityLabel(store.t(title)).accessibilityValue(current.title)
            .help(store.t(title) + " · " + current.title)
    }

    private func header(_ count: Int) -> some View {
        VStack(spacing: 14) {
            HStack(spacing: 9) {
                Text(title).font(.system(size: 23, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.85)
                Text(String(count)).font(.system(size: 11, weight: .medium).monospacedDigit())
                    .padding(.vertical, 3).padding(.horizontal, 7).background(.secondary.opacity(0.12), in: Capsule())
                Spacer(minLength: 0)
                modes
            }
            HStack(spacing: 8) {
                HStack(spacing: 8) {
                    Button { searching = true } label: {
                        Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                            .frame(width: 26, height: 30).contentShape(Rectangle())
                    }.buttonStyle(.plain).keyboardShortcut("f").help(store.t(.search))
                    TextField(store.t(.compactSearch), text: $filters.query)
                        .accessibilityLabel(store.t(.search)).help(store.t(.search))
                        .textFieldStyle(.plain).focused($searching)
                        .onExitCommand { filters.query = ""; searching = false }
                    if !filters.query.isEmpty {
                        Button { filters.query = "" } label: {
                            Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
                                .frame(width: 28, height: 30).contentShape(Rectangle())
                        }.buttonStyle(.plain).help(store.t(.clear))
                    }
                }.padding(.horizontal, 6).frame(height: 34)
                    .background(.secondary.opacity(0.06), in: RoundedRectangle(cornerRadius: 8))
                    .overlay(RoundedRectangle(cornerRadius: 8)
                        .strokeBorder(searching ? Palette.heat : Color.secondary.opacity(0.22)))
                filterMenu(.modelType, FilterOption.types(store), selection: $filters.type)
                filterMenu(.status, FilterOption.statuses(store), selection: $filters.status)
                Button { filters = ModelFilter(); searching = false } label: {
                    Image(systemName: "arrow.counterclockwise").font(.system(size: 13, weight: .medium))
                        .frame(width: 34, height: 34).background(.secondary.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                        .contentShape(Rectangle())
                }.buttonStyle(.plain).help(store.t(.reset)).accessibilityLabel(store.t(.reset))
                    .keyboardShortcut("f", modifiers: [.command, .shift]).disabled(!filters.isActive)
            }
        }.padding(.horizontal, 21).padding(.vertical, 16)
    }

    private func empty(_ text: String) -> some View {
        VStack(spacing: 11) {
            Image(systemName: "sun.horizon").font(.system(size: 25)).foregroundStyle(Palette.heat)
            Text(text).foregroundStyle(.secondary)
            if filters.isActive {
                Button(store.t(.reset)) { filters = ModelFilter() }
            }
        }.multilineTextAlignment(.center).padding(12).frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var columns: some View {
        HStack(spacing: 10) {
            Color.clear.frame(width: 30, height: 1)
            Text(store.t(.model))
            Spacer(minLength: 0)
            Button { showStatusGuide = true } label: {
                HStack(spacing: 5) {
                    Text(store.t(.status))
                    Image(systemName: "info.circle").font(.system(size: 12))
                }.frame(height: 28).contentShape(Rectangle())
            }.buttonStyle(.plain).help(store.t(.statusGuide)).accessibilityLabel(store.t(.statusGuide))
                .frame(width: 112, alignment: .leading)
            Text(store.t(.milestone)).frame(width: 108, alignment: .trailing)
            Color.clear.frame(width: 10, height: 1)
        }
        .font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary)
        .padding(.horizontal, 20).frame(height: 30).background(.secondary.opacity(0.05))
    }

    private func rows(_ entries: [Model]) -> some View {
        ForEach(entries, id: \.key) { model in
            ModelRow(model: model)
        }
    }

    private func list(_ entries: [Model]) -> some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0, pinnedViews: .sectionHeaders) {
                if mode == 2 {
                    let groups = Dictionary(grouping: entries, by: TimelineMonth.init)
                    ForEach(groups.keys.sorted(), id: \.self) { month in
                        let models = groups[month] ?? []
                        Section {
                            rows(models)
                        } header: {
                            HStack(spacing: 9) {
                                Image(systemName: "calendar").foregroundStyle(Palette.heat)
                                Text(month.first?.formatted(.dateTime.locale(store.locale).year().month(.wide)) ?? store.t(.noDate))
                                if month.archived { Text(store.t(.past)).font(.caption).foregroundStyle(.secondary) }
                                Spacer()
                                Text(String(models.count)).monospacedDigit().foregroundStyle(.secondary)
                            }
                            .font(.headline).padding(.horizontal, 24).frame(height: 36)
                            .background(.secondary.opacity(0.06)).background(paper)
                        }
                    }
                } else { rows(entries) }
            }
        }.id("\(filters)\(mode)\(mode == 1 ? selectedDate.description : "")")
    }

    private func month(_ entries: [Model]) -> some View {
        let cal = store.language.calendar
        let first = cal.dateInterval(of: .month, for: selectedDate)!.start
        let count = cal.range(of: .day, in: .month, for: first)!.count
        let offset = (cal.component(.weekday, from: first) - cal.firstWeekday + 7) % 7
        let byDay = Dictionary(grouping: entries.filter { $0.day != nil }, by: { $0.day! })
        let visible = byDay[cal.startOfDay(for: selectedDate)] ?? []
        let nearest = entries.first(where: { $0.day != nil })?.day
        let move: (Int) -> Void = { amount in
            let target = cal.date(byAdding: .month, value: amount, to: first)!
            selectedDate = byDay.keys.filter { cal.isDate($0, equalTo: target, toGranularity: .month) }.min() ?? target
        }
        return VStack(spacing: 0) {
            HStack(spacing: 8) {
                Text(first.formatted(.dateTime.locale(store.locale).year().month(.wide))).font(.title3.bold())
                Spacer()
                Button { move(-1) } label: { Image(systemName: "chevron.left").frame(width: 16, height: 19) }
                    .help(store.t(.previous))
                Button(store.t(.today)) { selectedDate = Date() }
                Button { move(1) } label: { Image(systemName: "chevron.right").frame(width: 16, height: 19) }
                    .help(store.t(.next))
            }.controlSize(.regular).padding(.horizontal, 21).padding(.vertical, 9)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7), spacing: 4) {
                ForEach(store.language.weekdays, id: \.self) {
                    Text($0).font(.caption.weight(.medium)).foregroundStyle(.secondary)
                }
                ForEach(0..<(offset + count), id: \.self) { n in
                    if n < offset { Color.clear.frame(height: 32) }
                    else {
                        let day = cal.date(byAdding: .day, value: n - offset, to: first)!
                        let selected = cal.isDate(day, inSameDayAs: selectedDate)
                        Button { selectedDate = day } label: {
                            HStack(spacing: 2) {
                                Text(String(n - offset + 1)).fontWeight(cal.isDateInToday(day) ? .bold : .regular)
                                Spacer(minLength: 1)
                                if let items = byDay[day] {
                                    Text(String(items.count)).font(.caption.bold()).padding(.horizontal, 5).padding(.vertical, 2)
                                        .background(selected ? Color.white.opacity(0.25) : Palette.heat.opacity(0.2), in: Capsule())
                                }
                            }.padding(.horizontal, 8).frame(maxWidth: .infinity).frame(height: 32)
                                .foregroundStyle(selected ? Color.white : .primary)
                                .background(selected ? Palette.selected : Color.secondary.opacity(0.07), in: RoundedRectangle(cornerRadius: 6))
                                .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(cal.isDateInToday(day) ? Palette.heat : .clear))
                                .contentShape(Rectangle())
                        }.buttonStyle(.plain).accessibilityAddTraits(selected ? .isSelected : [])
                    }
                }
            }.padding(.horizontal, 21).padding(.bottom, 12)
            HStack {
                Text(selectedDate.formatted(.dateTime.locale(store.locale).weekday(.wide).month(.wide).day()))
                Spacer()
                Text(String(visible.count)).foregroundStyle(.secondary)
            }.font(.headline).padding(.horizontal, 21).frame(height: 34).background(.secondary.opacity(0.07))
            if visible.isEmpty {
                VStack(spacing: 9) {
                    Text(store.t(.noEvents)).foregroundStyle(.secondary)
                    if let nearest {
                        Button(store.t(.jump) + " · " + store.language.date(nearest)) { selectedDate = nearest }
                    } else {
                        Button(store.t(.list)) { mode = 0 }
                    }
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            } else { list(visible) }
        }.onAppear {
            if visible.isEmpty, let nearest { selectedDate = nearest }
        }.onChange(of: filters) { _ in
            if visible.isEmpty, let nearest { selectedDate = nearest }
        }
    }

    var body: some View {
        HStack(spacing: 0) {
            sidebar
            Divider()
            VStack(spacing: 0) {
                let entries = filters.matches(models, favorites: store.favorites, language: store.language, prioritize: mode == 0)
                header(entries.count)
                Divider()
                if entries.isEmpty {
                    empty(filters.scope == "stars" && store.favorites.isEmpty ?
                          store.t(.firstStar) :
                          store.t(.noResults))
                } else if mode == 1 { month(entries) }
                else {
                    if mode == 0 { columns; Divider() }
                    list(entries)
                }
            }.background(paper)
        }
        .frame(minWidth: 790, minHeight: 560)
        .background(InitialWindowFocus())
        .font(.system(size: 12))
        .controlSize(.small)
        .sheet(isPresented: $store.showSupport) { SupportPanel() }
        .sheet(isPresented: $showStatusGuide) { StatusGuide() }
        .sheet(isPresented: $store.showSettings) { Preferences() }
        .sheet(isPresented: Binding(get: { store.detail != nil }, set: { if !$0 { store.detail = nil } })) {
            if let selected = store.detail { Detail(model: selected) }
        }
        .fileImporter(isPresented: $store.showingImport, allowedContentTypes: [.json]) { result in
            switch result {
            case .success(let url): store.loadFile(url)
            case .failure: store.errorMessage = store.t(.invalid)
            }
        }
        .alert(store.t(.failedImport), isPresented: Binding(get: { store.errorMessage != nil }, set: { if !$0 { store.errorMessage = nil } })) {
            Button(store.t(.ok)) { store.errorMessage = nil }
        } message: { Text(store.errorMessage ?? "") }
        .task { store.start() }
        .onReceive(NotificationCenter.default.publisher(for: .NSSystemTimeZoneDidChange)) { _ in
            store.reschedule()
        }
    }
}

struct StatusBadge: View {
    @EnvironmentObject private var store: SunsetStore
    @Environment(\.colorScheme) private var scheme
    let code: String

    var body: some View {
        let colors = Palette.status(code, scheme: scheme)
        Text(store.status(code)).font(.system(size: 11, weight: .semibold))
            .foregroundStyle(colors.foreground)
            .padding(.vertical, 4).padding(.horizontal, 8)
            .background(colors.background, in: RoundedRectangle(cornerRadius: 5))
            .fixedSize()
            .help(store.language.statusExplanation(code))
    }
}

private struct ModelRow: View {
    @EnvironmentObject private var store: SunsetStore
    @Environment(\.colorScheme) private var scheme
    @State private var hovered = false
    let model: Model

    var body: some View {
        let followed = store.favorites.contains(model.key)
        let action = store.t(followed ? .unfollow : .follow)
        HStack(spacing: 10) {
            Button { store.toggle(model) } label: {
                Image(systemName: followed ? "star.fill" : "star")
                    .font(.system(size: 14))
                    .foregroundStyle(followed ? Palette.heat : .secondary)
                    .frame(width: 30, height: 34).contentShape(Rectangle())
            }.buttonStyle(.plain).help(action).accessibilityLabel(action + " " + model.id)
            Button { store.detail = model } label: {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(model.id).font(.system(size: 13, weight: .medium))
                            .lineLimit(2).fixedSize(horizontal: false, vertical: true)
                            .help(model.id)
                        HStack(spacing: 6) {
                            Circle().fill(Palette.color(model.provider)).frame(width: 6, height: 6)
                            Text(model.platform).lineLimit(1)
                            Text("·")
                            Text(store.language.name(model.kind)).fixedSize()
                        }.font(.system(size: 11)).foregroundStyle(.secondary)
                    }.padding(.vertical, 10)
                    Spacer(minLength: 0)
                    StatusBadge(code: model.status).frame(width: 112, alignment: .leading)
                    VStack(alignment: .trailing, spacing: 4) {
                        Text(store.language.date(model.day)).font(.system(size: 12, weight: .medium).monospacedDigit())
                        if let days = model.daysRemaining(from: Date()) {
                            Text(store.language.countdown(days)).font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(scheme == .light ? Palette.selected : .orange)
                        }
                    }.frame(width: 108, alignment: .trailing)
                    Image(systemName: "chevron.right").font(.caption).foregroundStyle(.secondary).frame(width: 10)
                }.frame(minHeight: 58).contentShape(Rectangle())
            }.buttonStyle(.plain)
        }
        .padding(.horizontal, 20)
        .background(hovered ? Palette.heat.opacity(0.06) : Color.clear)
        .onHover { hovered = $0 }
        .overlay(alignment: .bottom) { Divider().padding(.horizontal, 20) }
    }
}
