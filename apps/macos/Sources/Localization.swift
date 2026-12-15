import Foundation

enum Copy: CaseIterable {
    case active
    case all
    case allShort
    case allStatuses
    case allTypes, modelType, compactSearch
    case appearance
    case reroute
    case cancelled
    case scheduled
    case failure
    case dark
    case dayOf
    case remind
    case deprecated
    case done
    case earliest
    case follow
    case following
    case failedImport
    case importFile
    case language
    case lastCheck
    case light
    case list
    case local
    case snapshot
    case localTime
    case milestone
    case retirement
    case month
    case noDate
    case past
    case noEvents
    case noResults
    case noUpcoming
    case notice
    case notify
    case ok
    case source
    case offline
    case open
    case original
    case providers
    case platform
    case quit
    case refresh
    case replacement
    case restricted
    case retired
    case search
    case firstStar
    case settings
    case appUpdates, currentVersion, latestVersion, releaseNotes, checkUpdate, installUpdate
    case updateAvailable, updateRestart, checkingUpdate, upToDate, downloadingUpdate, installingUpdate
    case checkUpdateFailed, invalidUpdate, installUpdateFailed, moveToApplications, updateRolledBack
    case status
    case statusGuide, guideHint, gitHubProject
    case retirementDate, earliestDate, routingDate, restrictionDate, supportedUntil
    case system
    case timeline
    case today
    case unknown
    case unfollow
    case upcoming
    case importSchedule
    case backgroundSync, backgroundChecking, backgroundHint, backgroundApproval, backgroundFailed, loginItems
    case privateSyncFailed
    case invalid
    case denied
    case dates
    case updates
    case world
    case support
    case thanks
    case sponsorImpact
    case contribute
    case copyReport
    case copied
    case model
    case correction
    case donate
    case pending
    case clear
    case previous
    case next
    case switchMode
    case reset, jump, copyID
}

enum Language: String, CaseIterable {
    case english = "en", korean = "ko", japanese = "ja", chinese = "zh-Hans", french = "fr"

    init(saved: String?) {
        self = saved.flatMap(Language.init(rawValue:)) ?? .english
    }

    var label: String {
        switch self {
        case .english: return "English"
        case .korean: return "한국어"
        case .japanese: return "日本語"
        case .chinese: return "简体中文"
        case .french: return "Français"
        }
    }

    var locale: Locale {
        Locale(identifier: pick("en_US", "ko_KR", "ja_JP", "zh_Hans_CN", "fr_FR"))
    }

    var calendar: Calendar {
        var calendar = Dates.calendar
        calendar.locale = locale
        return calendar
    }

    var weekdays: [String] {
        let days = calendar.shortWeekdaySymbols
        let start = calendar.firstWeekday - 1
        return Array(days[start...] + days[..<start])
    }

    func date(_ value: Date?) -> String {
        guard let value else { return text(.noDate) }
        return value.formatted(.dateTime.locale(locale).year().month(.abbreviated).day())
    }

    func countdown(_ days: Int) -> String {
        if days == 0 { return text(.today) }
        return pick("D-\(days)", "D-\(days)", "あと\(days)日", "还剩\(days)天", "J-\(days)")
    }

    func reminderOffset(_ days: Int) -> String {
        if days == 0 { return text(.dayOf) }
        return pick(days == 1 ? "1 day" : "\(days) days", "\(days)일 전", "\(days)日前", "\(days)天前", "J−\(days)")
    }

    private func pick(_ en: String, _ ko: String, _ ja: String, _ zh: String, _ fr: String) -> String {
        switch self {
        case .english: return en
        case .korean: return ko
        case .japanese: return ja
        case .chinese: return zh
        case .french: return fr
        }
    }

    func name(_ type: ModelType) -> String {
        switch type {
        case .text: return pick("Text", "텍스트", "テキスト", "文本", "Texte")
        case .multimodal: return pick("Multimodal", "멀티모달", "マルチモーダル", "多模态", "Multimodal")
        case .image: return pick("Image", "이미지", "画像", "图像", "Image")
        case .video: return pick("Video", "동영상", "動画", "视频", "Vidéo")
        case .tts: return pick("TTS", "음성 합성 (TTS)", "音声合成 (TTS)", "语音合成 (TTS)", "Synthèse vocale")
        case .stt: return pick("STT", "음성 인식 (STT)", "音声認識 (STT)", "语音识别 (STT)", "Transcription")
        case .audio: return pick("Audio", "오디오", "オーディオ", "音频", "Audio")
        case .embedding: return pick("Embedding", "임베딩", "埋め込み", "向量嵌入", "Vectorisation")
        case .rerank: return pick("Reranking", "재정렬", "再ランキング", "重排序", "Reclassement")
        case .moderation: return pick("Moderation", "콘텐츠 검수", "コンテンツ審査", "内容审核", "Modération")
        case .other: return pick("Other", "기타", "その他", "其他", "Autre")
        }
    }

    func statusExplanation(_ code: String) -> String {
        switch code {
        case "scheduled":
            return pick("The provider confirmed the retirement date.\nSwitch to another model before then.",
                        "제공사가 종료일을 확정했습니다.\n종료일 전에 다른 모델로 전환하세요.",
                        "提供終了日が確定しました。\n終了日までに別のモデルに移行してください。",
                        "提供商已确定下线日期。\n请提前切换到其他模型。",
                        "La date de retrait est confirmée.\nPassez à un autre modèle avant cette date.")
        case "earliest":
            return pick("This is the earliest possible retirement date.\nService may continue beyond it.",
                        "표시된 날짜부터 지원이 종료될 수 있습니다.\n실제 종료일은 더 늦어질 수 있습니다.",
                        "表示の日付は、提供が終了する最も早い日です。\nその後も利用できる場合があります。",
                        "这是最早可能下线的日期。\n此后服务仍可能继续。",
                        "C’est la première date de retrait possible.\nLe service peut se poursuivre au-delà.")
        case "reroute":
            return pick("Requests to this ID go to another model.\nThe date, if shown, marks the switch.",
                        "이 ID로 보낸 요청은 다른 모델로 전달됩니다.\n날짜가 표시되면 해당 날짜에 전환됩니다.",
                        "この ID へのリクエストは別のモデルに転送されます。\n日付がある場合は、切り替え日を示します。",
                        "发往此 ID 的请求会转至其他模型。\n如有日期，则为切换日期。",
                        "Les requêtes vers cet ID vont vers un autre modèle.\nLa date éventuelle indique le début de la redirection.")
        case "restricted":
            return pick("New access is limited.\nCheck the provider’s terms for existing users.",
                        "신규 이용이 제한됩니다.\n기존 사용자의 이용 조건은 공식 문서에서 확인하세요.",
                        "新規利用に制限があります。\n既存ユーザーの利用条件は公式資料をご確認ください。",
                        "新用户的访问受限。\n现有用户的使用条件请参阅官方文档。",
                        "Les nouveaux accès sont limités.\nVérifiez les conditions des comptes existants.")
        case "deprecated":
            return pick("The provider announced a retirement.\nThe date is still unconfirmed.",
                        "제공사가 지원 종료를 공지했습니다.\n종료일은 아직 확정되지 않았습니다.",
                        "提供終了が告知されました。\n終了日はまだ決まっていません。",
                        "提供商已发布弃用公告。\n下线日期尚未确定。",
                        "Le fournisseur a annoncé le retrait du modèle.\nLa date reste à confirmer.")
        case "active":
            return pick("Support may continue past the minimum date.\nNo retirement date is confirmed.",
                        "최소 지원 기한이 지나도 지원이 계속될 수 있습니다.\n종료일은 아직 확정되지 않았습니다.",
                        "最低提供期限を過ぎても提供が続く場合があります。\n終了日はまだ決まっていません。",
                        "最短支持期限过后，服务仍可能继续。\n下线日期尚未确定。",
                        "Le support peut se poursuivre au-delà de la date minimale.\nAucune date de retrait n’est confirmée.")
        case "retired":
            return pick("The provider ended support on this platform.",
                        "제공사가 이 플랫폼에서 모델 지원을 종료했습니다.",
                        "このプラットフォームでの提供は終了しました。",
                        "该模型已在此平台下线。",
                        "Le fournisseur a retiré le modèle de cette plateforme.")
        case "cancelled":
            return pick("The provider cancelled the retirement.\nThe previous date no longer applies.",
                        "제공사가 종료 계획을 철회했습니다.\n이전 종료일은 더 이상 적용되지 않습니다.",
                        "提供終了の告知は撤回されました。\n以前の終了日は無効です。",
                        "提供商已撤销下线计划。\n原定日期不再适用。",
                        "Le fournisseur a annulé le retrait.\nLa date annoncée ne s’applique plus.")
        default:
            return pick("Public notices don’t confirm the current status.",
                        "공개 자료만으로는 현재 지원 상태를 확인하기 어렵습니다.",
                        "公開情報だけでは現在の提供状況を確認できません。",
                        "根据公开信息无法确认当前支持状态。",
                        "Les annonces ne précisent pas le statut du modèle.")
        }
    }

    func milestoneTitle(_ code: String) -> String {
        switch code {
        case "scheduled", "retired": return text(.retirementDate)
        case "earliest": return text(.earliestDate)
        case "restricted": return text(.restrictionDate)
        case "reroute": return text(.routingDate)
        default: return text(.milestone)
        }
    }

    func text(_ key: Copy) -> String {
        switch key {
        case .statusGuide: return pick("Status guide", "상태 안내", "ステータスの説明", "状态说明", "Guide des statuts")
        case .guideHint: return pick("Only confirmed retirement dates trigger countdowns and reminders.",
                                     "종료일이 확정된 모델에만 남은 일수와 사전 알림을 제공합니다.",
                                     "カウントダウンと事前通知は終了日が確定したモデルのみが対象です。",
                                     "只有已确认的下线日期才会触发倒计时和提前提醒。",
                                     "Seules les dates de retrait confirmées déclenchent le décompte et les rappels.")
        case .gitHubProject: return pick("GitHub repository", "GitHub 저장소", "GitHub リポジトリ", "GitHub 仓库", "Dépôt GitHub")
        case .retirementDate: return pick("Retirement date", "종료일", "提供終了日", "下线日期", "Date de retrait")
        case .earliestDate: return pick("Earliest retirement", "가장 이른 종료 가능일", "最短終了日", "最早下线日期", "Retrait au plus tôt")
        case .routingDate: return pick("Routing change", "전환일", "切替日", "切换日期", "Redirection")
        case .restrictionDate: return pick("Access change", "제한 시작일", "制限開始日", "限制开始日期", "Début de restriction")
        case .supportedUntil: return pick("Supported at least until", "최소 지원 기한", "最低提供期限", "至少支持至", "Maintien garanti jusqu’au")
        case .reset: return pick("Reset filters", "필터 초기화", "絞り込みを解除", "重置筛选", "Effacer les filtres")
        case .jump: return pick("Go to event", "일정으로 이동", "予定を表示", "前往日期", "Voir la date")
        case .copyID: return pick("Copy model ID", "모델 ID 복사", "モデル ID をコピー", "复制模型 ID", "Copier l’ID du modèle")
        case .active: return pick("Active", "지원 중", "利用可能", "可用", "Disponible")
        case .all: return pick("All models", "전체 모델", "すべてのモデル", "全部模型", "Tous les modèles")
        case .allShort: return self == .french ? "Tous" : text(.all)
        case .allStatuses: return pick("All statuses", "전체 상태", "すべての状態", "全部状态", "Tous les statuts")
        case .allTypes: return pick("All types", "전체 유형", "すべての種類", "全部类型", "Tous les types")
        case .modelType: return pick("Model type", "모델 유형", "モデルの種類", "模型类型", "Type de modèle")
        case .compactSearch: return pick("Model name or API ID", "모델명 또는 API ID", "モデル名・API ID", "模型名称或 API ID", "Modèle ou ID d’API")
        case .appearance: return pick("Appearance", "화면 모드", "外観", "外观", "Apparence")
        case .reroute: return pick("Auto-routing", "자동 전환", "自動切替", "自动切换", "Redirection")
        case .cancelled: return pick("Cancelled", "종료 철회", "終了撤回", "已撤销", "Annulé")
        case .scheduled: return pick("Confirmed", "종료 확정", "終了確定", "确认下线", "Fin confirmée")
        case .failure:
            return pick("Couldn’t schedule alerts.\nCheck your notification permissions.",
                        "알림을 예약할 수 없습니다.\n알림 권한을 확인하세요.",
                        "通知を設定できません。\n通知の許可設定をご確認ください。",
                        "无法安排提醒。\n请检查通知权限。",
                        "Impossible de programmer les alertes.\nVérifiez les autorisations de notification.")
        case .dark: return pick("Dark", "다크", "ダーク", "深色", "Sombre")
        case .dayOf: return pick("Day of", "당일", "当日", "当天", "Jour J")
        case .remind: return pick("Remind me before retirement", "종료일 기준 미리 알림", "終了日のリマインダー", "下线提醒", "Rappels avant le retrait")
        case .deprecated: return pick("Deprecated", "종료 공지", "終了告知", "已弃用", "Obsolète")
        case .done: return pick("Done", "완료", "完了", "完成", "Terminé")
        case .earliest: return pick("Earliest", "종료 가능", "最短終了日", "最早下线", "Au plus tôt")
        case .follow: return pick("Follow", "관심 모델 추가", "フォロー", "关注", "Suivre")
        case .following: return pick("Following", "관심 모델", "フォロー中", "已关注", "Modèles suivis")
        case .failedImport: return pick("Import failed", "가져오기 실패", "読み込み失敗", "导入失败", "Échec de l’importation")
        case .importFile: return pick("Import sunset.json", "sunset.json 가져오기", "sunset.json を読み込む", "导入 sunset.json", "Importer sunset.json")
        case .language: return pick("Language", "언어", "言語", "语言", "Langue")
        case .lastCheck: return pick("Last checked", "마지막 확인", "最終確認", "上次检查", "Dernier contrôle")
        case .light: return pick("Light", "라이트", "ライト", "浅色", "Clair")
        case .list: return pick("List", "목록", "一覧", "列表", "Liste")
        case .local: return pick("Local data", "로컬 데이터", "ローカルデータ", "本地数据", "Données locales")
        case .snapshot: return pick("Local snapshot", "로컬 일정 파일", "保存済みのデータ", "本地快照", "Copie locale")
        case .localTime: return pick("Local time", "현지 시각", "現地時刻", "本地时间", "Heure locale")
        case .milestone: return pick("Milestone", "일정", "予定日", "日期", "Date prévue")
        case .retirement: return pick("Model retirement", "모델 지원 종료", "モデルの提供終了", "模型下线", "Fin du modèle")
        case .month: return pick("Month", "월별", "月別", "月历", "Mois")
        case .noDate: return pick("No date", "미정", "未定", "待定", "À définir")
        case .past: return pick("Past dates", "지난 일정", "過去の予定", "过往日期", "Dates passées")
        case .noEvents: return pick("No events on this day", "이 날은 등록된 일정이 없습니다", "この日の予定はありません", "当天无安排", "Rien de prévu ce jour")
        case .noResults: return pick("No models match your filters.", "조건에 맞는 모델이 없습니다.", "条件に合うモデルがありません。", "没有符合条件的模型。", "Aucun modèle ne correspond à vos filtres.")
        case .noUpcoming: return pick("No upcoming dates for followed models", "관심 모델의 예정된 일정이 없습니다", "フォロー中のモデルに予定はありません", "关注的模型暂无即将到来的日期", "Aucune date à venir pour les modèles suivis")
        case .notice: return pick("Notice", "공지일", "告知日", "公告日期", "Annonce")
        case .notify: return pick("Notify me about models I follow", "관심 모델 알림", "フォロー中のモデルの通知", "接收已关注模型的通知", "Notifications des modèles suivis")
        case .ok: return pick("OK", "확인", "OK", "确定", "OK")
        case .source: return pick("Official source", "공식 문서", "公式資料", "官方来源", "Source officielle")
        case .offline: return pick("Offline · cached", "오프라인 · 캐시", "オフライン・保存済み", "离线缓存", "Hors ligne")
        case .open: return pick("Open Sunset", "Sunset 열기", "Sunset を開く", "打开 Sunset", "Ouvrir Sunset")
        case .original: return pick("Original time", "공식 공지 시각", "公式発表時刻", "公告时间", "Heure annoncée")
        case .providers: return pick("PROVIDERS", "제공사", "プロバイダー", "提供商", "FOURNISSEURS")
        case .platform: return pick("Platform", "플랫폼", "プラットフォーム", "平台", "Plateforme")
        case .quit: return pick("Quit Sunset", "Sunset 종료", "Sunset を終了", "退出 Sunset", "Quitter Sunset")
        case .refresh: return pick("Refresh", "새로고침", "更新", "刷新", "Actualiser")
        case .replacement: return pick("Replacement", "대체 모델", "移行先", "替代模型", "Remplacement")
        case .restricted: return pick("Restricted", "신규 이용 제한", "新規利用制限", "限制新用户", "Accès limité")
        case .retired: return pick("Retired", "지원 종료", "提供終了", "已下线", "Retiré")
        case .search: return pick("Search by model or API ID", "모델 이름 또는 API ID 검색", "モデル名または API ID で検索", "搜索模型名或 API ID", "Rechercher un modèle ou un ID d’API")
        case .firstStar: return pick("Select a star to follow a model.", "별표를 눌러 관심 모델을 추가하세요.", "星を押してモデルをフォローしましょう。", "点击星标即可关注模型。", "Cliquez sur une étoile pour suivre un modèle.")
        case .settings: return pick("Settings", "설정", "設定", "设置", "Réglages")
        case .appUpdates: return pick("App updates", "앱 업데이트", "アプリの更新", "应用更新", "Mises à jour de l’app")
        case .currentVersion: return pick("Current version", "현재 버전", "現在のバージョン", "当前版本", "Version installée")
        case .latestVersion: return pick("Latest version", "최신 버전", "最新バージョン", "最新版本", "Dernière version")
        case .releaseNotes: return pick("Release notes", "변경 사항 보기", "更新内容を見る", "查看更新内容", "Notes de version")
        case .checkUpdate: return pick("Check for updates", "업데이트 확인", "更新を確認", "检查更新", "Vérifier les mises à jour")
        case .installUpdate: return pick("Update", "업데이트", "アップデート", "更新", "Mettre à jour")
        case .updateAvailable: return pick("Update available", "새 버전이 있습니다", "更新があります", "有可用更新", "Mise à jour disponible")
        case .updateRestart:
            return pick("Sunset will restart after the update.",
                        "업데이트 후 Sunset이 다시 실행됩니다.",
                        "更新後にSunsetが再起動します。",
                        "更新后，Sunset 将自动重启。",
                        "Sunset redémarrera après la mise à jour.")
        case .checkingUpdate: return pick("Checking for updates…", "업데이트를 확인하고 있습니다…", "更新を確認中…", "正在检查更新…", "Recherche de mises à jour…")
        case .upToDate: return pick("Sunset is up to date.", "최신 버전을 사용 중입니다.", "最新バージョンです。", "已是最新版本。", "Sunset est à jour.")
        case .downloadingUpdate: return pick("Downloading the update…", "업데이트를 다운로드하고 있습니다…", "ダウンロード中…", "正在下载更新…", "Téléchargement en cours…")
        case .installingUpdate: return pick("Installing and restarting Sunset…", "설치 후 Sunset을 다시 실행합니다…", "インストール後にSunsetを再起動します…", "正在安装并重启 Sunset…", "Installation et redémarrage de Sunset…")
        case .checkUpdateFailed:
            return pick("Couldn’t check for updates.\nCheck your connection and try again.",
                        "업데이트를 확인하지 못했습니다.\n네트워크 연결을 확인한 뒤 다시 시도하세요.",
                        "更新を確認できません。\n接続を確認して再試行してください。",
                        "无法检查更新。\n请检查网络连接并重试。",
                        "Échec de la vérification.\nVérifiez votre connexion et réessayez.")
        case .invalidUpdate:
            return pick("The update couldn’t be verified.\nYour current version is unchanged.",
                        "업데이트 파일을 검증하지 못해\n현재 버전을 유지했습니다.",
                        "更新ファイルを検証できなかったため、\n現在のバージョンを維持しました。",
                        "无法验证更新文件。\n已保留当前版本。",
                        "Impossible de vérifier la mise à jour.\nLa version actuelle a été conservée.")
        case .installUpdateFailed:
            return pick("Update failed.\nRetry to update and restart Sunset.",
                        "업데이트에 실패했습니다.\n다시 시도하면 설치 후 Sunset이 재실행됩니다.",
                        "更新に失敗しました。\n再試行すると更新後にSunsetが再起動します。",
                        "更新失败。\n重试后将安装更新并重启 Sunset。",
                        "Échec de la mise à jour.\nRéessayez pour mettre à jour et relancer Sunset.")
        case .moveToApplications:
            return pick("To update, move Sunset to Applications and reopen it.",
                        "Sunset을 응용 프로그램 폴더로 옮긴 후\n다시 실행해 업데이트하세요.",
                        "Sunsetをアプリケーションフォルダに移し、\n開き直して更新してください。",
                        "请将 Sunset 移至“应用程序”文件夹，\n然后重新打开以更新。",
                        "Déplacez Sunset dans Applications, puis rouvrez l’app pour la mettre à jour.")
        case .updateRolledBack:
            return pick("The new version couldn’t start.\nSunset restored the previous version.",
                        "새 버전을 실행하지 못해\n이전 버전으로 복구했습니다.",
                        "新しいバージョンを起動できなかったため、\n以前のバージョンに戻しました。",
                        "新版本无法启动。\n已恢复至上一版本。",
                        "La nouvelle version n’a pas pu démarrer.\nLa version précédente a été restaurée.")
        case .status: return pick("Status", "상태", "状態", "状态", "Statut")
        case .system: return pick("System", "시스템", "システム", "系统", "Système")
        case .timeline: return pick("Timeline", "타임라인", "時系列", "时间线", "Chronologie")
        case .today: return pick("Today", "오늘", "今日", "今天", "Aujourd’hui")
        case .unknown: return pick("Unannounced", "미정", "未発表", "未公布", "Non annoncé")
        case .unfollow: return pick("Unfollow", "관심 해제", "フォロー解除", "取消关注", "Ne plus suivre")
        case .upcoming: return pick("Upcoming", "다가오는 일정", "今後の予定", "近期安排", "À venir")
        case .importSchedule: return pick("Import schedule", "일정 가져오기", "日程の読み込み", "导入日程", "Importer le calendrier")
        case .backgroundSync: return pick("Sync in the background", "백그라운드 동기화", "バックグラウンド同期", "后台同步", "Synchronisation en arrière-plan")
        case .backgroundChecking:
            return pick("Checking that background sync can start…",
                        "백그라운드 동기화가 실행되는지 확인하고 있습니다…",
                        "バックグラウンド同期を開始できるか確認しています…",
                        "正在检查后台同步能否启动…",
                        "Vérification du démarrage de la synchronisation en arrière-plan…")
        case .backgroundHint:
            return pick("Check for changes every hour, even when Sunset is closed.",
                        "앱을 종료해도 매시간 일정을 확인합니다.",
                        "アプリの終了後も毎時、日程の変更を確認します。",
                        "退出应用后仍会每小时检查日程变化。",
                        "Vérification horaire, même après la fermeture de Sunset.")
        case .backgroundApproval: return pick("Allow Sunset to run in the background in System Settings.", "시스템 설정에서 Sunset의 백그라운드 실행을 허용하세요.", "システム設定でSunsetのバックグラウンド実行を許可してください。", "请在系统设置中允许 Sunset 在后台运行。", "Autorisez Sunset à fonctionner en arrière-plan dans Réglages Système.")
        case .backgroundFailed:
            return pick("Couldn’t change background sync.\nMove Sunset to Applications and check System Settings.",
                        "백그라운드 동기화 설정을 바꾸지 못했습니다.\nSunset을 응용 프로그램 폴더로 옮기고 시스템 설정을 확인하세요.",
                        "バックグラウンド同期を変更できません。\nSunset をアプリケーションに移し、システム設定をご確認ください。",
                        "无法更改后台同步。\n请将 Sunset 移到应用程序文件夹并检查系统设置。",
                        "Impossible de modifier la synchronisation en arrière-plan.\nDéplacez Sunset dans Applications et vérifiez les réglages système.")
        case .loginItems: return pick("Open Login Items…", "로그인 항목 열기…", "ログイン項目を開く…", "打开登录项…", "Ouvrir les éléments de connexion…")
        case .privateSyncFailed:
            return pick("Showing the saved schedule.\nCheck your connection and GitHub access, then refresh.",
                        "저장된 일정을 표시하고 있습니다.\n네트워크 연결과 GitHub 접근 권한을 확인한 뒤 새로고침하세요.",
                        "保存済みの予定を表示しています。\n接続と GitHub のアクセス権を確認し、更新してください。",
                        "正在显示已保存的日程。\n请检查网络连接和 GitHub 访问权限，然后刷新。",
                        "Sunset affiche le calendrier enregistré.\nVérifiez votre connexion et votre accès à GitHub, puis actualisez.")
        case .invalid: return pick("Use a valid, current sunset.json file.", "최신 sunset.json 파일을 확인해 주세요.", "最新の有効な sunset.json を使ってください。", "请使用有效的最新 sunset.json 文件。", "Utilisez un fichier sunset.json valide et à jour.")
        case .denied:
            return pick("Allow notifications from Sunset in System Settings.",
                        "시스템 설정에서 Sunset의 알림을 허용하세요.",
                        "システム設定で Sunset の通知を許可してください。",
                        "请在系统设置中允许 Sunset 发送通知。",
                        "Autorisez les notifications de Sunset dans Réglages Système.")
        case .dates:
            return pick("Get schedule changes and reminders for confirmed dates.",
                        "일정 변경과 확정된 종료일을 알려드립니다.",
                        "日程の変更と確定した終了日をお知らせします。",
                        "接收日程变更和已确认下线日期的提醒。",
                        "Recevez les changements et les rappels de retrait confirmé.")
        case .updates: return pick("Followed models updated", "관심 모델 업데이트", "フォロー中のモデルの更新", "已关注模型更新", "Mises à jour des modèles suivis")
        case .world: return pick("Global", "전 세계", "全世界", "全球", "Monde")
        case .support: return pick("Support Sunset", "Sunset 후원하기", "Sunset を応援", "支持 Sunset", "Soutenir Sunset")
        case .thanks:
            return pick("Thank you for supporting Sunset",
                        "Sunset을 응원해 주셔서 감사합니다",
                        "応援ありがとうございます",
                        "感谢您支持 Sunset",
                        "Merci de soutenir Sunset")
        case .sponsorImpact:
            return pick("Your support helps us verify retirement dates\nand track more providers.",
                        "후원 덕분에 공식 공지를 검토하고\n더 많은 제공사의 일정을 추가할 수 있습니다.",
                        "ご支援は、終了日の確認や\n新しいプロバイダーの追加に役立ちます。",
                        "您的支持能帮助我们核实下线日期，\n并跟踪更多提供商的公告。",
                        "Votre soutien nous aide à vérifier les dates\net à suivre davantage de fournisseurs.")
        case .contribute:
            return pick("Spotted an incorrect date?\nShare the official notice with us on GitHub.",
                        "일정이 잘못됐나요?\nGitHub에 공식 공지 링크와 함께 알려 주세요.",
                        "日付に誤りがありますか？\n公式告知のリンクを添えて GitHub でご報告ください。",
                        "发现日期有误？\n请在 GitHub 上附上官方公告链接并告知我们。",
                        "Une date est incorrecte ?\nSignalez-la sur GitHub avec le lien vers l’annonce officielle.")
        case .copyReport:
            return pick("Copy report template",
                        "수정 양식 복사",
                        "報告書式をコピー",
                        "复制更正模板",
                        "Copier le modèle")
        case .copied: return pick("Copied", "복사 완료", "コピーしました", "已复制", "Copié")
        case .model: return pick("Model ID", "모델 ID", "モデル ID", "模型 ID", "ID du modèle")
        case .correction: return pick("Correct date", "정확한 날짜", "正しい日付", "正确日期", "Date corrigée")
        case .donate:
            return pick("Sponsor on GitHub",
                        "GitHub에서 후원하기",
                        "GitHub で支援する",
                        "通过 GitHub 赞助",
                        "Soutenir sur GitHub")
        case .pending: return pick("Donations are not open yet.", "후원은 아직 준비 중입니다.", "寄付の受付は準備中です。", "捐助渠道尚未开放。", "Les dons ne sont pas encore ouverts.")
        case .clear: return pick("Clear search", "검색 지우기", "検索をクリア", "清除搜索", "Effacer la recherche")
        case .previous: return pick("Previous month", "이전 달", "前の月", "上月", "Mois précédent")
        case .next: return pick("Next month", "다음 달", "次の月", "下月", "Mois suivant")
        case .switchMode: return pick("View", "보기", "表示", "视图", "Affichage")
        }
    }
}
