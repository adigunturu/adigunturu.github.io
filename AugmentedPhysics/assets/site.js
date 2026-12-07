// Shared page behaviour for the longer and the textbook versions (the stable index.html keeps its own
// inline copy of the clip loader so that it never changes).

// Clips. Every clip is a <video data-v="assets/v/KEY"> with no source in the HTML, so nothing downloads up
// front. Near the screen it gets its poster and its source; it plays while on screen, and a button at its
// corner pauses or resumes it. With reduced motion asked for, clips wait for that button.
// A clip with data-start="LABEL" waits on its first frame (data-poster) behind a button with that label.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const icon = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>' }
const vids = [...document.querySelectorAll('video[data-v]')]
// Quality. A clip with data-sd="WIDTH" also has KEY.sd.mp4, half the size. Auto plays SD on a slow or metered
// connection, or when the clip is shown no wider than its SD version, and HD otherwise. The Auto / HD / SD chip
// beside the pause button overrides this for every clip and is remembered in this browser; ?q=sd|hd does too.
const conn = navigator.connection || {}
const slow = !!(conn.saveData || /2g|3g/.test(conn.effectiveType || '') || (conn.downlink && conn.downlink < 1.5))
const MODES = ['auto', 'hd', 'sd']
let choice = 'auto'
try { choice = [new URLSearchParams(location.search).get('q'), localStorage.getItem('ap-q')].find(m => MODES.includes(m)) || 'auto' } catch {}
const want = v => !v.dataset.sd ? 'hd' : choice !== 'auto' ? choice
  : slow || v.clientWidth * (devicePixelRatio || 1) <= +v.dataset.sd * 1.15 ? 'sd' : 'hd'
const file = (v, q) => `${v.dataset.v}${q === 'sd' ? '.sd' : ''}.mp4`
const load = v => { if (!v.src) { v.preload = 'auto'; v.dataset.q = want(v); v.src = file(v, v.dataset.q); mark() } }
// the chips show what each clip is playing and which mode is picked
function mark() {
  document.querySelectorAll('.vq').forEach(g => {
    const v = g.parentNode.querySelector('video')
    g.querySelectorAll('button').forEach(b => {
      b.setAttribute('aria-checked', b.dataset.m === choice)
      if (b.dataset.m === 'auto') b.textContent = choice === 'auto' && v.dataset.q ? `Auto · ${v.dataset.q.toUpperCase()}` : 'Auto'
    })
  })
}
function pick(m) {
  choice = m
  try { m === 'auto' ? localStorage.removeItem('ap-q') : localStorage.setItem('ap-q', m) } catch {}
  vids.forEach(v => {
    if (!v.dataset.sd || !v.src) return
    const q = want(v)
    if (q === v.dataset.q) return
    const t = v.currentTime, playing = !v.paused
    v.dataset.q = q
    v.src = file(v, q)
    v.addEventListener('loadedmetadata', () => { try { v.currentTime = t } catch {} if (playing) v.play().catch(() => {}) }, { once: true })
  })
  mark()
}
vids.forEach(v => {
  const wrap = document.createElement('span')
  wrap.className = 'vwrap'
  v.before(wrap); wrap.append(v)
  const b = document.createElement('button')
  b.type = 'button'; b.className = 'vbtn'
  const show = () => { const on = !v.paused; b.innerHTML = on ? icon.pause : icon.play; b.setAttribute('aria-label', on ? 'Pause clip' : 'Play clip') }
  b.addEventListener('click', () => {
    if (v.paused) { delete v.dataset.held; load(v); v.play().catch(() => {}) } else { v.dataset.held = '1'; v.pause() }
  })
  v.addEventListener('play', show); v.addEventListener('pause', show)
  if (still) v.dataset.held = '1'
  show(); wrap.append(b)
  if (v.dataset.sd) {
    const g = document.createElement('span')
    g.className = 'vq'; g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', 'Video quality')
    for (const m of MODES) {
      const q = document.createElement('button')
      q.type = 'button'; q.dataset.m = m; q.setAttribute('role', 'radio'); q.textContent = m === 'auto' ? 'Auto' : m.toUpperCase()
      q.addEventListener('click', () => pick(m))
      g.append(q)
    }
    wrap.append(g)
  }
  if (v.dataset.start) {
    v.dataset.held = '1'
    wrap.classList.add('waiting')
    const go = document.createElement('button')
    go.type = 'button'; go.className = 'vstart'
    go.innerHTML = `${icon.play}<span></span>`
    go.lastChild.textContent = v.dataset.start
    go.addEventListener('click', () => {
      wrap.classList.remove('waiting'); go.remove()
      delete v.dataset.held; load(v)
      try { v.currentTime = 0 } catch {}
      v.play().catch(() => {})
    })
    wrap.append(go)
  }
})
const near = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return
  const v = e.target
  if (!v.poster) v.poster = v.dataset.poster || `${v.dataset.v}.poster.webp`
  if (!still) load(v)
  near.unobserve(v)
}), { rootMargin: '600px' })
const seen = new IntersectionObserver(es => es.forEach(e => {
  const v = e.target
  if (e.isIntersecting) { if (!v.dataset.held && v.src) v.play().catch(() => {}) } else v.pause()
}), { threshold: 0.2 })
vids.forEach(v => {
  near.observe(v); seen.observe(v)
  v.addEventListener('canplay', () => {
    const r = v.getBoundingClientRect()
    if (!v.dataset.held && r.top < innerHeight && r.bottom > 0) v.play().catch(() => {})
  }, { once: true })
})

// Live figures: each <figure data-sim="NAME"> loads sims/NAME.js when it comes near the screen.
const sims = new IntersectionObserver(es => es.forEach(async e => {
  if (!e.isIntersecting) return
  const fig = e.target
  sims.unobserve(fig)
  try { (await import(`../sims/${fig.dataset.sim}.js`)).mount(fig) }
  catch (err) { console.error(err); fig.querySelector('.sim-hint').textContent = 'This figure could not be loaded.' }
}), { rootMargin: '500px' })
document.querySelectorAll('figure[data-sim]').forEach(f => sims.observe(f))

// Bars grow when they scroll into view.
const reveal = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target) } }), { threshold: 0.3 })
document.querySelectorAll('[data-reveal]').forEach(n => reveal.observe(n))

// YouTube: a picture until it is clicked, then the player.
document.querySelectorAll('.yt-facade').forEach(b => b.addEventListener('click', () => {
  const f = document.createElement('iframe')
  f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0`
  f.title = b.getAttribute('aria-label')
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
  f.allowFullscreen = true
  b.replaceWith(f)
}))

// Copy the BibTeX entry.
document.querySelectorAll('.copy').forEach(b => b.addEventListener('click', async e => {
  await navigator.clipboard.writeText(e.target.nextElementSibling.textContent)
  e.target.textContent = 'Copied'
  setTimeout(() => { e.target.textContent = 'Copy' }, 1500)
}))

// Tabs: [data-tabs] holds a role=tablist of buttons, each naming its panel in aria-controls.
document.querySelectorAll('[data-tabs]').forEach(box => {
  const tabs = [...box.querySelectorAll('[role=tab]')]
  const pick = (tab, focus) => {
    tabs.forEach(t => {
      const on = t === tab
      t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on
    })
    if (focus) tab.focus()
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => pick(t))
    t.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
      if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true) }
    })
  })
})
mark()

// Contents card: mark the section being read
const toc = document.querySelector('nav.toc')
if (toc) {
  const links = [...toc.querySelectorAll('a[href^="#"]')]
  const secs = links.map(a => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean)
  const spy = () => {
    const y = innerHeight * .3
    let cur = secs[0]
    for (const s of secs) if (s.getBoundingClientRect().top <= y) cur = s
    links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + cur.id))
  }
  addEventListener('scroll', spy, { passive: true }); addEventListener('resize', spy); spy()
}
