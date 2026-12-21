export const copy = {
  en: {
    all: 'All models', count: n => `${n} selected models`, replacement: 'Replacement',
    channel: 'AI model retirements, schedule changes, replacements and reminders.',
    status: { active: 'Active', scheduled: 'Confirmed shutdown', deprecated: 'Deprecated', earliest: 'Earliest possible shutdown',
      reroute: 'Automatic routing', restricted: 'New access ends', retired: 'Retired', unknown: 'Date unknown', cancelled: 'Shutdown cancelled' },
    type: { change: 'Schedule changed', replacement: 'Replacement announced', d30: '30 days to shutdown', d7: '7 days to shutdown', d1: '1 day to shutdown' },
    region: { global: 'Global', 'cn-sg': 'Beijing and Singapore', 'us-east': 'US East' },
    zoneUnknown: 'Time zone unspecified', missing: 'Feed not found', invalid: 'Invalid feed address',
  },
  ko: {
    all: '전체 모델', count: n => `선택 모델 ${n}개`, replacement: '대체 모델',
    channel: 'AI 모델의 종료 공지, 일정 변경, 대체 모델과 종료 전 알림을 제공합니다.',
    status: { active: '지원 중', scheduled: '종료 확정', deprecated: '종료 공지', earliest: '가장 이른 종료 가능일',
      reroute: '자동 전환', restricted: '신규 이용 중단', retired: '서비스 종료', unknown: '일정 미정', cancelled: '종료 계획 철회' },
    type: { change: '일정 변경', replacement: '대체 모델 발표', d30: '종료 30일 전', d7: '종료 7일 전', d1: '종료 1일 전' },
    region: { global: '전 세계', 'cn-sg': '베이징 및 싱가포르', 'us-east': '미국 동부' },
    zoneUnknown: '시간대 미표기', missing: '피드를 찾을 수 없습니다', invalid: '잘못된 피드 주소입니다',
  },
  ja: {
    all: 'すべてのモデル', count: n => `選択したモデル（${n}件）`, replacement: '移行先モデル',
    channel: 'AIモデルの提供終了、日程変更、移行先モデル、終了前のリマインダーをお知らせします。',
    status: { active: '提供中', scheduled: '提供終了日確定', deprecated: '非推奨', earliest: '最も早い場合の提供終了日',
      reroute: '自動切り替え', restricted: '新規利用の受付終了', retired: '提供終了', unknown: '日程未定', cancelled: '提供終了の撤回' },
    type: { change: '日程変更', replacement: '移行先モデルの発表', d30: '提供終了まで30日', d7: '提供終了まで7日', d1: '提供終了まで1日' },
    region: { global: '全地域', 'cn-sg': '北京とシンガポール', 'us-east': '米国東部' },
    zoneUnknown: 'タイムゾーン未記載', missing: 'フィードが見つかりません', invalid: 'フィードのアドレスが無効です',
  },
  zh: {
    all: '所有模型', count: n => `已选 ${n} 个模型`, replacement: '替代模型',
    channel: 'AI 模型下线通知、日期变更、替代模型和下线提醒。',
    status: { active: '服务中', scheduled: '下线日期已确定', deprecated: '已弃用', earliest: '最早可能下线日期',
      reroute: '自动切换', restricted: '停止新用户接入', retired: '已下线', unknown: '日期待定', cancelled: '已取消下线计划' },
    type: { change: '日期变更', replacement: '公布替代模型', d30: '距下线还有 30 天', d7: '距下线还有 7 天', d1: '距下线还有 1 天' },
    region: { global: '全球', 'cn-sg': '北京和新加坡', 'us-east': '美国东部' },
    zoneUnknown: '未注明时区', missing: '未找到订阅源', invalid: '订阅地址无效',
  },
  fr: {
    all: 'Tous les modèles', count: n => `${n} modèles sélectionnés`, replacement: 'Modèle de remplacement',
    channel: 'Avis de retrait des modèles d’IA, changements de date, modèles de remplacement et rappels.',
    status: { active: 'En service', scheduled: 'Retrait confirmé', deprecated: 'Obsolète', earliest: 'Date de retrait la plus proche possible',
      reroute: 'Redirection automatique', restricted: 'Fin des nouvelles inscriptions', retired: 'Retiré', unknown: 'Date inconnue', cancelled: 'Retrait annulé' },
    type: { change: 'Date modifiée', replacement: 'Annonce du modèle de remplacement', d30: 'Retrait dans 30 jours', d7: 'Retrait dans 7 jours', d1: 'Retrait dans 1 jour' },
    region: { global: 'Monde entier', 'cn-sg': 'Pékin et Singapour', 'us-east': 'Est des États-Unis' },
    zoneUnknown: 'Fuseau horaire non précisé', missing: 'Flux introuvable', invalid: 'Adresse de flux incorrecte',
  },
}

export const providers = {
  openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google', qwen: 'Qwen',
  deepseek: 'DeepSeek', zai: 'Z.ai',
}

function select(url, path, models, lang) {
  const names = copy[lang]
  const parts = path.split('/').map(decodeURIComponent)
  const [first, id] = parts
  const self = new URL(url.pathname, url.origin)
  let selected
  let scope
  if (parts.length === 2 && first && id) {
    selected = models.filter(model => model.key === `${first}:${id}`)
    scope = id
  } else if (parts.length !== 1) {
    return null
  } else if (first === 'all') {
    selected = models
    scope = names.all
  } else if (first === 'feed') {
    const keys = new Set(url.searchParams.getAll('models').flatMap(value => value.split(',')))
    if (!keys.size || keys.has('')) return new Response(names.invalid, { status: 400 })
    selected = models.filter(model => keys.has(model.key))
    if (selected.length !== keys.size) return null
    self.searchParams.set('models', [...keys].sort().join(','))
    scope = keys.size > 3 ? names.count(keys.size) : selected.map(model => model.id).sort().join(', ')
  } else {
    selected = models.filter(model => model.provider === first)
    scope = Object.hasOwn(providers, first) ? providers[first] : selected[0]?.platform ?? first
  }
  if (!selected.length) return null
  self.searchParams.set('lang', lang)
  const format = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format
  return { selected, title: `Sunset · ${scope}`, self: self.href, lang, names, format, origin: url.origin }
}

export function detail(origin, key, lang) {
  return `${origin}/?model=${encodeURIComponent(key)}&lang=${lang}`
}

// Format the source's calendar day. Only convert an exact timestamp to UTC
// for the machine-readable ICS field, never shift date-only announcements.
export function displayDate(item, format, names) {
  const day = item.status === 'cancelled' ? item.previousDate ?? item.date : item.date
  if (!day || !Number.isFinite(Date.parse(day))) return ''
  const label = format(Date.parse(day))
  const time = item.dateTime?.match(/T(\d\d:\d\d(?::\d\d)?)(?:\.\d+)?(Z|[+-]\d\d:\d\d)$/)
  if (time) return `${label} ${time[1].replace(/^(\d\d:\d\d):00$/, '$1')} UTC${time[2] === 'Z' ? '' : time[2]}`
  if (item.localTime) return `${label} ${item.localTime} (${names.zoneUnknown})`
  return label
}

export function xml(text) {
  return String(text).replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function rss({ selected, title, self, lang, names, format, origin }, data) {
  const byKey = new Map(selected.map(model => [model.key, model]))
  const items = data.events.filter(event => byKey.has(event.key))
  // A newly tracked model may have no announcements. Give subscribers its
  // current status without creating a new item on every poll.
  const recorded = new Set(items.map(event => event.key))
  for (const model of selected) {
    if (!recorded.has(model.key)) {
      items.push({ ...model, guid: `status-${model.key}`, publishedAt: model.updatedAt })
    }
  }
  items.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.guid.localeCompare(b.guid))
  const entries = items.map(event => {
    const model = byKey.get(event.key)
    const status = event.status ?? model.status
    const state = names.status[status] ?? names.status.unknown
    const when = displayDate(event, format, names)
    const previous = event.type === 'change' && when && event.previousDate !== event.date
      ? displayDate({ date: event.previousDate }, format, names) : ''
    const date = previous ? `${previous} → ${when}` : when
    const reminder = status === 'scheduled' && ['d30', 'd7', 'd1'].includes(event.type)
    const action = reminder || ['change', 'replacement'].includes(event.type) ? names.type[event.type] : ''
    const subject = [model.id, action, !reminder && state, date].filter(Boolean).join(' · ')
    const description = [model.platform, names.region[model.region] ?? model.region, state,
      event.replacement && `${names.replacement} ${event.replacement}`, event.source ?? model.source]
      .filter(Boolean).join(' · ')
    return `<item>
<guid isPermaLink="false">${xml(event.guid)}</guid>
<pubDate>${new Date(event.publishedAt).toUTCString()}</pubDate>
<title>${xml(subject)}</title>
<link>${xml(detail(origin, model.key, lang))}</link>
<description>${xml(description)}</description>
</item>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${xml(title)}</title>
<link>${xml(origin)}/?lang=${lang}</link>
<atom:link href="${xml(self)}" rel="self" type="application/rss+xml"/>
<language>${lang}</language>
<description>${names.channel}</description>
<lastBuildDate>${new Date(items[0].publishedAt).toUTCString()}</lastBuildDate>
${entries.join('\n')}
</channel>
</rss>\n`
}

function icalText(text) {
  return text.replace(/[\\,;]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
}

function utc(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'
}

// RFC 5545 §3.1. Count bytes including continuation spaces, never splitting
// a multibyte code point between lines.
function fold(line) {
  if (line.length <= 75 && /^[\x00-\x7F]*$/.test(line)) return line
  let output = ''
  let bytes = 0
  for (const char of line) {
    const code = char.codePointAt(0)
    const length = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4
    if (bytes + length > 75) {
      output += '\r\n '
      bytes = 1
    }
    output += char
    bytes += length
  }
  return output
}

function calendar({ selected, title, names, format, lang, origin }) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sunset//Model Calendar//EN',
    'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icalText(title)}`, `X-WR-CALDESC:${icalText(names.channel)}`]
  for (const model of selected) {
    const cancelled = model.status === 'cancelled'
    const date = cancelled ? model.previousDate ?? model.date : model.date
    if (!date) continue
    const stamp = utc(model.updatedAt)
    const description = [model.platform, names.region[model.region] ?? model.region, displayDate(model, format, names),
      model.replacement && `${names.replacement} ${model.replacement}`,
      model.source].filter(Boolean).join('\n')
    const confirmed = ['scheduled', 'retired', 'reroute', 'restricted'].includes(model.status)
    lines.push('BEGIN:VEVENT',
      `UID:sunset-${encodeURIComponent(model.key)}@sunset`,
      `SEQUENCE:${model.revision}`, `DTSTAMP:${stamp}`, `LAST-MODIFIED:${stamp}`,
      model.dateTime ? `DTSTART:${utc(model.dateTime)}` : `DTSTART;VALUE=DATE:${date.replaceAll('-', '')}`,
      `STATUS:${cancelled ? 'CANCELLED' : confirmed ? 'CONFIRMED' : 'TENTATIVE'}`,
      'TRANSP:TRANSPARENT',
      `SUMMARY:${icalText(model.id)} · ${names.status[model.status] ?? names.status.unknown}`,
      `DESCRIPTION:${icalText(description)}`,
      `URL:${detail(origin, model.key, lang)}`, 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function feedResponse(request, data) {
  const url = new URL(request.url)
  const isRss = url.pathname.startsWith('/rss/')
  if (!isRss && !url.pathname.startsWith('/calendar/')) return null
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const match = url.pathname.match(isRss ? /^\/rss\/(.+)\.xml$/ : /^\/calendar\/(.+)\.ics$/)
  const requested = url.searchParams.get('lang')?.toLowerCase().split('-')[0]
  const lang = Object.hasOwn(copy, requested) ? requested : 'en'
  if (!match) return new Response(copy[lang].missing, { status: 404 })
  let scope
  try {
    scope = select(url, match[1], data.models, lang)
  } catch (error) {
    if (error instanceof URIError) return new Response(copy[lang].invalid, { status: 400 })
    throw error
  }
  if (scope instanceof Response) return scope
  if (!scope) return new Response(copy[lang].missing, { status: 404 })
  const type = isRss ? 'application/rss+xml' : 'text/calendar'
  const body = request.method === 'HEAD' ? null : isRss ? rss(scope, data) : calendar(scope)
  return new Response(body, { headers: {
    'Content-Type': `${type}; charset=utf-8`,
    'Content-Language': lang,
    'Cache-Control': 'public, max-age=0, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  } })
}
