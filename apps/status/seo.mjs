import { copy, providers, xml } from './feeds.mjs'
import { modelContent, modelPath } from './model.mjs'

// The page shell must match the interactive calendar before JavaScript runs.
const seoLocales = {
  en: {
    title: 'AI Model Deprecation and Shutdown Calendar', locale: 'en_US',
    headline: 'Never miss a model sunset.', schedule: 'Schedule',
    card: 'Sunset · When will your AI model retire?',
    intro: 'Track API deprecations, shutdown dates and replacement models.',
    description: 'Track API deprecation notices and retirement dates for GPT, Claude, Gemini, DeepSeek, Qwen and GLM. Find replacements before deprecated models shut down.',
  },
  ko: {
    title: 'AI 모델 지원 중단 공지와 API 종료일', locale: 'ko_KR',
    headline: 'AI 모델 종료일을 놓치지 마세요.', schedule: '모델 일정',
    card: 'Sunset · 사용 중인 AI 모델, 언제 종료될까요?',
    intro: '모델 지원 중단 공지와 API 종료일, 권장 대체 모델을 확인하세요.',
    description: 'GPT, Claude, Gemini, DeepSeek, Qwen, GLM의 지원 중단 공지와 대체 모델을 확인하세요. 종료가 예고된 모델(Deprecated)의 API 종료일(Shutdown date)을 캘린더로 구독할 수 있습니다.',
  },
  ja: {
    title: 'AIモデルの非推奨化・提供終了カレンダー', locale: 'ja_JP',
    headline: 'モデルの提供終了を見逃さずに。', schedule: '日程',
    card: 'Sunset · お使いのAIモデルはいつ終了しますか？',
    intro: 'モデルの非推奨化のお知らせ、提供終了日、推奨移行先を確認できます。',
    description: 'GPT、Claude、Gemini、DeepSeek、Qwen、GLMの非推奨化のお知らせとAPIの提供終了日を確認できます。推奨される移行先を調べ、RSSやカレンダーで日程の変更を追跡できます。',
  },
  zh: {
    title: 'AI 模型弃用与下线日历', locale: 'zh_CN',
    headline: '别错过 AI 模型的下线日期。', schedule: '日程',
    card: 'Sunset · 你在用的 AI 模型何时下线？',
    intro: '查看模型弃用公告、下线日期和推荐替代模型。',
    description: '查询 GPT、Claude、Gemini、DeepSeek、Qwen 和 GLM 的官方弃用公告、API 下线日期和推荐替代模型。通过 RSS 或日历跟踪时间变更。',
  },
  fr: {
    title: 'Calendrier de dépréciation et de retrait des modèles d’IA', locale: 'fr_FR',
    headline: 'Anticipez le retrait de vos modèles.', schedule: 'Calendrier',
    card: 'Sunset · Quand votre modèle d’IA sera-t-il retiré ?',
    intro: 'Consultez les avis de dépréciation, les dates de retrait et les modèles de remplacement.',
    description: 'Suivez les avis de dépréciation et les dates de retrait des modèles GPT, Claude, Gemini, DeepSeek, Qwen et GLM via RSS. Trouvez les alternatives recommandées.',
  },
}
const seoLanguage = code => code === 'zh' ? 'zh-Hans' : code
function seoPage(url, code, provider, path) {
  const page = new URL(path || '/', url.origin)
  if (provider && !path) page.searchParams.set('provider',provider)
  if (code !== 'en') page.searchParams.set('lang',code)
  return page.href
}

const hasNotice = m => m.status !== 'unknown' && m.status !== 'active'
const schedules = models => Object.keys(providers).filter(p => models.some(m=>m.provider===p && hasNotice(m)))

function scheduleRows(models, code) {
  const names = copy[code]
  const today = new Date().toISOString().slice(0,10)
  const rank = m => m.status==='retired' || m.status==='cancelled' || (m.date && m.date<today) ? 2 : m.date ? 0 : 1
  return models.filter(hasNotice).sort((a,b)=>rank(a)-rank(b) ||
    (a.date||'').localeCompare(b.date||'')*(rank(a)===2?-1:1)).slice(0,15).map(m=>{
      const source = /^https:\/\//.test(m.source) ? m.source.replace(/\.md$/,'') : ''
      const path = modelPath(m)
      const id = path ? `<a href="${path}${code==='en'?'':'?lang='+code}">${xml(m.id)}</a>` : xml(m.id)
      const citation = source && `<a href="${xml(source)}">${xml(m.platform||providers[m.provider])}</a>`
      const region = m.region && m.region!=='global' && (names.region[m.region] || m.region)
      return '<p>'+[id,region&&xml(region),names.status[m.status],m.date&&`<time>${xml(m.date)}</time>`,
        m.replacement&&names.replacement+' · '+xml(m.replacement),citation].filter(Boolean).join(' · ')+'</p>'
    }).join('')
}

export function seoHTML(html, url, preview, models=[], {verification='',model,events=[]}={}) {
  if (!html.includes('<!--SEO-->')) return html
  const requested = url.searchParams.get('lang')?.toLowerCase().split('-')[0]
  const code = Object.hasOwn(seoLocales, requested) ? requested : 'en'
  const lang = seoLanguage(code)
  const {title, headline, intro, locale, card} = seoLocales[code]
  const available = model ? [] : schedules(models)
  const provider = model?.provider || available.find(p=>p===url.searchParams.get('provider'))
  const path = model && modelPath(model)
  const content = model && modelContent(model,events,code,url.origin)
  const pageURL = key => seoPage(url,key,provider,path)
  const prefix = provider ? providers[provider]+' · ' : ''
  const family = {openai:'OpenAI GPT',google:'Google Gemini',anthropic:'Anthropic Claude'}[provider] || providers[provider]
  const description = content?.description ?? (provider ? family+' · '+intro : seoLocales[code].description)
  const name = content?.name ?? (provider ? prefix+title+' | Sunset' : 'Sunset · '+title)
  const canonical = pageURL(code)
  const links = ['',...available].map(p=>
    `<a href="${xml(seoPage(url,code,p))}"${p===(provider||'')?' aria-current="page"':''}>${providers[p] || copy[code].all}</a>`).join(' ')
  const image = url.origin + '/assets/share-' + code + '.jpg'
  const alternates = Object.keys(seoLocales).map(key =>
    `<link rel="alternate" hreflang="${seoLanguage(key)}" href="${xml(pageURL(key))}">`)
  const schema = model ? {
    '@context':'https://schema.org','@type':'WebPage',name,url:canonical,inLanguage:lang,description,image,
    about:{'@type':'Thing',name:model.id,identifier:model.key},citation:model.source,dateModified:model.updatedAt,
  } : {
    '@context': 'https://schema.org', '@type': 'WebApplication',
    name: 'Sunset', url: canonical, inLanguage: lang, description, image,
    applicationCategory: 'DeveloperApplication', operatingSystem: 'Any',
  }
  const tag = !preview && !model && /^[\w-]{20,120}$/.test(verification)
    ? `<meta name="google-site-verification" content="${verification}">\n` : ''
  const rss = content?.rss ?? `/rss/${provider||'all'}.xml?lang=${code}`
  const meta = `${tag}<title>${xml(name)}</title>
<meta name="description" content="${xml(description)}">
<meta name="robots" content="${preview ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">
<link rel="canonical" href="${xml(canonical)}">
${alternates.join('\n')}
<link rel="alternate" hreflang="x-default" href="${xml(pageURL('en'))}">
<link rel="alternate" type="application/rss+xml" title="Sunset RSS" href="${rss}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Sunset">
<meta property="og:locale" content="${locale}">
<meta property="og:title" content="${xml(name)}">
<meta property="og:description" content="${xml(description)}">
<meta property="og:url" content="${xml(canonical)}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${card}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${xml(name)}">
<meta name="twitter:description" content="${xml(description)}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${card}">
<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>`
  if (model) {
    const fields = {...content.fields,rss,home:seoPage(url,code),schedule:seoLocales[code].schedule,
      providerUrl:xml(seoPage(url,code,provider)),
      languages:Object.keys(seoLocales).map(key=>
        `<a href="${xml(pageURL(key))}" lang="${seoLanguage(key)}"${key===code?' aria-current="page"':''}>${key.toUpperCase()}</a>`).join(' ')}
    return html.replace('<html lang="en">', `<html lang="${lang}">`)
      .replace('<!--TRAFFIC-->',preview?'':'<script defer src="/traffic.js"></script>')
      .replace(/{{(\w+)}}/g,(_,key)=>fields[key]).replace('<!--SEO-->',()=>meta)
  }
  return html.replace('<html lang="en">', `<html lang="${lang}">`)
    .replace('<!--SEO-->', () => meta).replace('<!--HEADLINE-->', provider ? prefix+seoLocales[code].schedule : headline).replace('<!--INTRO-->', intro)
    .replace('<!--PROVIDERS-->', () => links)
    .replace('<!--SCHEDULE-->', () => scheduleRows(provider ? models.filter(m=>m.provider===provider) : models, code))
}

export function seoFile(url, preview, models=[]) {
  if (url.pathname === '/robots.txt') {
    const rules = preview ? 'Disallow: /' : `Allow: /\nSitemap: ${url.origin}/sitemap.xml`
    return new Response('User-agent: *\n' + rules + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }
  if (url.pathname !== '/sitemap.xml') return null
  if (preview) return new Response(null, { status: 404 })
  const entries = ['',...schedules(models)].flatMap(p=>Object.keys(seoLocales).map(key =>
    `<url><loc>${xml(seoPage(url, key, p))}</loc></url>`))
  for (const model of models) {
    const path=modelPath(model)
    if (!path) continue
    for (const key of Object.keys(seoLocales)) {
      entries.push(`<url><loc>${xml(seoPage(url,key,null,path))}</loc></url>`)
    }
  }
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
