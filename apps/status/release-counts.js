// Only the signed-in owner's dashboard loads this fallback.
;(async () => {
  const target = document.getElementById('downloads')
  try {
    const response = await fetch(target.dataset.url, {
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', signal:AbortSignal.timeout(5000)
    })
    if (!response.ok) return
    const {assets} = await response.json()
    const count = name => {
      const n = assets.find(asset=>asset.name===name)?.download_count
      return Number.isSafeInteger(n) && n>=0 ? n.toLocaleString('ko-KR') : '—'
    }
    target.textContent = 'DMG '+count('Sunset.dmg')+'건 · 업데이트 ZIP '+count('Sunset.zip')+'건'
  } catch {
    // Keep the server's unavailable message.
  }
})()
