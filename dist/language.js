// A shared link can override the language without changing the recipient's preference.
;(() => {
  const url = new URL(location.href)
  const valid = value => ['ja', 'en'].includes(value) ? value : null
  let saved
  try { saved = valid(localStorage.getItem('shinpu.lang')) } catch {}
  const lang = valid(url.searchParams.get('lang')) || saved ||
    (/^en(?:-|$)/i.test(navigator.language) ? 'en' : 'ja')
  window.guideLang = document.documentElement.lang = lang
  const toggle = document.getElementById('language')
  toggle.onclick = () => {
    const target = lang === 'ja' ? 'en' : 'ja'
    try { localStorage.setItem('shinpu.lang', target) } catch {}
    const next = new URL(location.href)
    next.searchParams.set('lang', target)
    // Only carry over the selected stop, never the conversation or a GPS fix.
    const pin = document.querySelector('#pins [aria-pressed="true"] b')
    if (pin) next.searchParams.set('stop', pin.textContent)
    else next.searchParams.delete('stop')
    location.assign(next.href)
  }
  if (lang !== 'en') return
  toggle.lang = 'ja'
  toggle.textContent = '日本語'
  toggle.setAttribute('aria-label', '日本語に切り替える')
  for (const el of document.querySelectorAll('[data-ja-only]')) el.remove()
  for (const el of document.querySelectorAll('[data-en-only]')) el.hidden = false
  for (const el of document.querySelectorAll('[data-en]')) {
    // Translate direct text only. Keep the original SVG, input and link children.
    const text = [...el.childNodes].find(n => n.nodeType === 3 && n.data.trim())
    if (text) text.data = el.dataset.en
  }
  for (const name of ['aria-label','title','placeholder']) {
    const key = 'data-en-' + name
    for (const el of document.querySelectorAll('[' + key + ']'))
      el.setAttribute(name, el.getAttribute(key))
  }
})()
