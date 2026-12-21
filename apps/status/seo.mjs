// The page shell must match the interactive calendar before JavaScript runs.
const seoLocales = {
  en: {
    title: 'AI Model Deprecation and Shutdown Calendar', locale: 'en_US',
    headline: 'Never miss a model sunset.',
    card: 'Sunset · When will your AI model retire?',
    intro: 'Track API deprecations, shutdown dates and replacement models.',
    description: 'Track API deprecation notices and retirement dates for GPT, Claude, Gemini, DeepSeek, Qwen and GLM. Find replacements before deprecated models shut down.',
  },
  ko: {
    title: 'AI 모델 지원 중단 공지와 API 종료일', locale: 'ko_KR',
    headline: 'AI 모델 종료일을 놓치지 마세요.',
    card: 'Sunset · 사용 중인 AI 모델, 언제 종료될까요?',
    intro: '모델 지원 중단 공지와 API 종료일, 권장 대체 모델을 확인하세요.',
    description: 'GPT, Claude, Gemini, DeepSeek, Qwen, GLM의 지원 중단 공지와 대체 모델을 확인하세요. 종료가 예고된 모델(Deprecated)의 API 종료일(Shutdown date)을 캘린더로 구독할 수 있습니다.',
  },
  ja: {
    title: 'AIモデルの非推奨化・提供終了カレンダー', locale: 'ja_JP',
    headline: 'モデルの提供終了を見逃さずに。',
    card: 'Sunset · お使いのAIモデルはいつ終了しますか？',
    intro: 'モデルの非推奨化のお知らせ、提供終了日、推奨移行先を確認できます。',
    description: 'GPT、Claude、Gemini、DeepSeek、Qwen、GLMの非推奨化のお知らせとAPIの提供終了日を確認できます。推奨される移行先を調べ、RSSやカレンダーで日程の変更を追跡できます。',
  },
  zh: {
    title: 'AI 模型弃用与下线日历', locale: 'zh_CN',
    headline: '别错过 AI 模型的下线日期。',
    card: 'Sunset · 你在用的 AI 模型何时下线？',
    intro: '查看模型弃用公告、下线日期和推荐替代模型。',
    description: '查询 GPT、Claude、Gemini、DeepSeek、Qwen 和 GLM 的官方弃用公告、API 下线日期和推荐替代模型。通过 RSS 或日历跟踪时间变更。',
  },
  fr: {
    title: 'Calendrier de dépréciation et de retrait des modèles d’IA', locale: 'fr_FR',
    headline: 'Anticipez le retrait de vos modèles.',
    card: 'Sunset · Quand votre modèle d’IA sera-t-il retiré ?',
    intro: 'Consultez les avis de dépréciation, les dates de retrait et les modèles de remplacement.',
    description: 'Suivez les avis de dépréciation et les dates de retrait des modèles GPT, Claude, Gemini, DeepSeek, Qwen et GLM via RSS. Trouvez les alternatives recommandées.',
  },
}
const seoLanguage = code => code === 'zh' ? 'zh-Hans' : code
const seoPage = (url, code) => url.origin + (code === 'en' ? '/' : '/?lang=' + code)

export function seoHTML(html, url, preview) {
  if (!html.includes('<!--SEO-->')) return html
  const requested = url.searchParams.get('lang')?.toLowerCase().split('-')[0]
  const code = Object.hasOwn(seoLocales, requested) ? requested : 'en'
  const lang = seoLanguage(code)
  const {title, headline, intro, description, locale, card} = seoLocales[code]
  const name = 'Sunset · ' + title
  const canonical = seoPage(url, code)
  const image = url.origin + '/assets/share-' + code + '.jpg'
  const alternates = Object.keys(seoLocales).map(key =>
    `<link rel="alternate" hreflang="${seoLanguage(key)}" href="${seoPage(url, key)}">`)
  const schema = {
    '@context': 'https://schema.org', '@type': 'WebApplication',
    name: 'Sunset', url: canonical, inLanguage: lang, description, image,
    applicationCategory: 'DeveloperApplication', operatingSystem: 'Any',
  }
  // Only allowlisted, static language strings and the URL origin enter the head.
  const meta = `<title>${name}</title>
<meta name="description" content="${description}">
<meta name="robots" content="${preview ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">
<link rel="canonical" href="${canonical}">
${alternates.join('\n')}
<link rel="alternate" hreflang="x-default" href="${url.origin}/">
<link rel="alternate" type="application/rss+xml" title="Sunset RSS" href="/rss/all.xml?lang=${code}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Sunset">
<meta property="og:locale" content="${locale}">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${card}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${name}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${card}">
<script type="application/ld+json">${JSON.stringify(schema)}</script>`
  return html.replace('<html lang="en">', `<html lang="${lang}">`)
    .replace('<!--SEO-->', () => meta).replace('<!--HEADLINE-->', headline).replace('<!--INTRO-->', intro)
}

export function seoFile(url, preview) {
  if (url.pathname === '/robots.txt') {
    const rules = preview ? 'Disallow: /' : `Allow: /\nSitemap: ${url.origin}/sitemap.xml`
    return new Response('User-agent: *\n' + rules + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }
  if (url.pathname !== '/sitemap.xml') return null
  if (preview) return new Response(null, { status: 404 })
  const entries = Object.keys(seoLocales).map(key => `<url><loc>${seoPage(url, key)}</loc></url>`)
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
