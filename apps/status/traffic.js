// Send only a fixed channel and a daily first-visit flag. No device or account ID.
;(() => {
  if (navigator.globalPrivacyControl || navigator.doNotTrack === '1') return
  const tag = new URLSearchParams(location.search).get('utm_source')?.toLowerCase()
  function channel() {
    if (['geeknews','tistory','homepage','github'].includes(tag)) return tag
    if (!document.referrer) return 'direct'
    const host = new URL(document.referrer).hostname
    if (host === 'news.hada.io') return 'geeknews'
    if (host.endsWith('.tistory.com')) return 'tistory'
    if (host === 'yeonjaee.github.io') return 'homepage'
    if (host === 'github.com') return 'github'
    if (/(^|\.)(google\.[a-z.]+|bing\.com|naver\.com|duckduckgo\.com)$/.test(host)) return 'search'
    return host === location.hostname ? 'direct' : 'other'
  }
  const source = channel()
  const send = event => fetch('/_traffic?event='+event+'&source='+source, {
    method:'POST', keepalive:true, referrerPolicy:'no-referrer', redirect:'error'
  }).catch(()=>null)
  async function visit() {
    if (document.visibilityState !== 'visible') return
    document.removeEventListener('visibilitychange',visit)
    const day = new Date(Date.now()+9*3600000).toISOString().slice(0,10)
    const key = typeof data !== 'undefined' && data.preview ? 'sunset.visitDay' : 'sunset.publicVisitDay'
    // Reserve today before the network round trip, including when another tab is still loading.
    const reserve = () => {
      try {
        if (localStorage.getItem(key) === day) return false
        localStorage.setItem(key,day)
        return true
      } catch { return false }
    }
    const first = navigator.locks ? await navigator.locks.request(key,reserve).catch(reserve) : reserve()
    const response = await send(first ? 'first' : 'view')
    if (first && response?.status !== 204) {
      try { if (localStorage.getItem(key) === day) localStorage.removeItem(key) } catch {}
    }
  }
  document.addEventListener('visibilitychange',visit)
  visit()
  document.addEventListener('click', event => {
    const link = event.target.closest('.macActions a')
    if (!link) return
    if (link.hasAttribute('download')) link.search = '?source='+source
    else send('releases')
  },true)
})()
