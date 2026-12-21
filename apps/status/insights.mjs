const channels = {direct:'직접 방문',geeknews:'GeekNews',homepage:'개인 홈페이지',tistory:'티스토리',
  github:'GitHub',search:'검색',other:'기타'}
const kstDay = time => new Date(time+9*3600000).toISOString().slice(0,10)
const countFields = ['views','browsers','dmg','releases','rss','calendar']

// One row per day and channel. The original URL, IP, account and selected models never enter D1.
export async function countTraffic(request, env, preview, time, event) {
  if (!env.DB || request.headers.get('DNT') === '1' || request.headers.get('Sec-GPC') === '1' ||
      /bot\b|spider|crawler|preview|headless/i.test(request.headers.get('user-agent') || '') ||
      /prefetch/i.test(request.headers.get('sec-purpose') || request.headers.get('purpose') || '')) return false
  const tag = new URL(request.url).searchParams.get('source')
  const channel = event === 'rss' || event === 'calendar' ? 'feed'
    : Object.hasOwn(channels,tag) ? tag : 'direct'
  const flags = countFields.map(key => Number(key === event ||
    (key === 'views' && ['first','view'].includes(event)) || (key === 'browsers' && event === 'first')))
  try {
    await env.DB.prepare(`INSERT INTO sunset_traffic
      (audience,day,source,views,browsers,dmg,releases,rss,calendar) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(audience,day,source) DO UPDATE SET
      views=views+excluded.views,browsers=browsers+excluded.browsers,dmg=dmg+excluded.dmg,
      releases=releases+excluded.releases,rss=rss+excluded.rss,calendar=calendar+excluded.calendar`)
      .bind(preview?'preview':'public',kstDay(time),channel,...flags).run()
    return true
  } catch {
    console.warn('Sunset aggregate unavailable')
    return false
  }
}

export async function recordView(request, env, preview, time) {
  const url = new URL(request.url)
  const event = url.searchParams.get('event')
  if (request.headers.get('origin') !== url.origin ||
      !['first','view','releases'].includes(event) || !Object.hasOwn(channels,url.searchParams.get('source'))) {
    return new Response(null,{status:400})
  }
  const saved = await countTraffic(request,env,preview,time,event)
  return new Response(null,{status:saved?204:202,headers:{'Cache-Control':'no-store'}})
}

// The public download button leads to Releases. Keep asset totals separate from referral clicks.
async function releaseCounts(repository,remote,headers) {
  if (!repository) return ''
  const url = 'https://api.github.com/repos/'+repository+'/releases/latest'
  try {
    const response = await remote(url,{
      headers:{'user-agent':'Sunset-Insights'},signal:AbortSignal.timeout(3500),redirect:'error'
    })
    if (!response.ok) throw new Error()
    const release = await response.json()
    const count = name => {
      const n = release.assets.find(asset=>asset.name===name)?.download_count
      return Number.isSafeInteger(n) && n>=0 ? n.toLocaleString('ko-KR') : '—'
    }
    return '<aside>GitHub 최신 릴리스 누적 다운로드<p>DMG '+count('Sunset.dmg')+'건 · 업데이트 ZIP '+count('Sunset.zip')+'건</p></aside>'
  } catch {
    // The hosting service shares GitHub's anonymous request quota.
    headers['Content-Security-Policy'] += "; script-src 'self'; connect-src "+url
    return `<aside>GitHub 최신 릴리스 누적 다운로드<p id="downloads" data-url="${url}" aria-live="polite">GitHub 다운로드 수를 확인할 수 없습니다.</p></aside>
      <script src="/release-counts.js" defer></script>`
  }
}

export async function insights(request, env, preview, time, template, repository, remote) {
  const headers = {'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',
    'Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'",
    'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer'}
  const span = new URL(request.url).searchParams.get('days') === '7' ? 7 : 30
  if (!env.SUNSET_INSIGHTS_OWNER) return new Response('소유자 설정을 확인해 주세요.',{status:503,headers})
  const email = request.headers.get('oai-authenticated-user-email')
  if (!email || !request.headers.get('oai-authenticated-user-id')) {
    const dest = span === 7 ? '/insights?days=7' : '/insights'
    return new Response(null,{status:302,headers:{...headers,Location:'/signin-with-chatgpt?return_to='+encodeURIComponent(dest)}})
  }
  if (email.toLowerCase() !== env.SUNSET_INSIGHTS_OWNER.trim().toLowerCase()) {
    return new Response(`<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>인사이트 · Sunset</title><main style="max-width:32rem;margin:12vh auto;padding:1rem;font:1rem/1.6 system-ui">
      <h1>Sunset 인사이트</h1><p>사이트 소유자의 ChatGPT 계정으로만 볼 수 있습니다.</p>
      <a href="/signout-with-chatgpt?return_to=%2Finsights" target="_top">다른 계정으로 로그인</a> · <a href="/">일정 보기</a></main></html>`,{status:403,headers})
  }
  const days = Array.from({length:span},(_,i)=>kstDay(time-(span-i-1)*86400000))
  let rows
  try {
    const query = env.DB.prepare('SELECT * FROM sunset_traffic WHERE audience=? AND day BETWEEN ? AND ?')
    rows = (await query.bind(preview?'preview':'public',days[0],days.at(-1)).all()).results
  } catch {
    return new Response('집계 데이터를 불러올 수 없습니다.',{status:503,headers})
  }
  const totals = list => Object.fromEntries(countFields.map(key=>[key,list.reduce((n,row)=>n+Number(row[key]),0)]))
  const sum = totals(rows)
  const daily = days.map(day=>({day,...totals(rows.filter(row=>row.day===day))}))
  const max = Math.max(1,...daily.map(d=>d.views))
  const sources = Object.entries(channels).map(([key,name])=>({name,...totals(rows.filter(r=>r.source===key))}))
    .filter(r=>r.views || r.dmg || r.releases).sort((a,b)=>b.views-a.views)
  const fmt = n=>n.toLocaleString('ko-KR')
  const values = {
    period:days[0]+' — '+days.at(-1), scope:preview?'비공개 미리보기':'공개 사이트',
    tabs:[7,30].map(n=>`<a href="?days=${n}" aria-current="${n===span}">${n}일</a>`).join(''),
    summary:[['오늘 방문 브라우저',daily.at(-1).browsers],['페이지 조회',sum.views],['DMG 요청',sum.dmg],['릴리스 이동',sum.releases]]
      .map(([label,n])=>`<div>${label}<strong>${fmt(n)}</strong></div>`).join(''),
    bars:daily.map(d=>`<div title="${d.day} · 조회 ${d.views} · 방문 브라우저 ${d.browsers}">
      <i style="height:${100*d.views/max}%"></i><span style="height:${100*d.browsers/max}%"></span></div>`).join(''),
    dates:[0,Math.floor(span/2),span-1].map(i=>`<span>${days[i].slice(5).replace('-','/')}</span>`).join(''),
    table:sources.map(r=>`<tr><th scope="row">${r.name}</th><td>${fmt(r.views)}</td><td>${fmt(r.dmg)}</td><td>${fmt(r.releases)}</td></tr>`).join('') ||
      '<tr><td colspan="4">아직 집계된 방문이 없습니다.</td></tr>',
    releaseCounts:preview ? '' : await releaseCounts(repository,remote,headers),
    rss:fmt(sum.rss), calendar:fmt(sum.calendar)
  }
  return new Response(template.replace(/{{(\w+)}}/g,(_,name)=>values[name]),{headers})
}
