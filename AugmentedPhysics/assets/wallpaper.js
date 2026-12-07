// Wallpaper behind the page: small, faint physics sketches that loop (a pendulum swings, a wave travels, a block
// slides down its ramp...). Drawn on one canvas fixed to the window; each row of the page gets its own mix of
// sketches, chosen from the row number, so nothing visibly repeats as you scroll. Only the strips beside the
// page are drawn. Still sketches with reduced motion; paused while the tab is hidden.
(() => {
  const STEP = 64                   // grid spacing (px); rows are staggered by half a step
  const INK = 'rgba(110, 104, 90, .13)'
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const cv = document.createElement('canvas')
  cv.setAttribute('aria-hidden', 'true')
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' })
  document.body.prepend(cv)
  const g = cv.getContext('2d')
  const page = document.querySelector('.page')
  let w = 0, h = 0, dpr = 1
  const size = () => {
    dpr = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight
    cv.width = w * dpr; cv.height = h * dpr
  }
  size(); addEventListener('resize', size)

  // a small hash, so a cell's sketch, tilt and phase depend only on its row and column
  const rnd = (r, c, k) => { let x = (r * 73856093) ^ (c * 19349663) ^ (k * 83492791); x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967296 }
  const TAU = Math.PI * 2
  const line = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke() }
  const circle = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TAU); fill ? g.fill() : g.stroke() }
  const arrow = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1); line([[x1, y1], [x2, y2]]); line([[x2 - 5 * Math.cos(a - .45), y2 - 5 * Math.sin(a - .45)], [x2, y2], [x2 - 5 * Math.cos(a + .45), y2 - 5 * Math.sin(a + .45)]]) }

  // each sketch fits in about 40 x 36 px around (0, 0) = its top-left; t is time in seconds
  const SK = [
    t => { const a = .55 * Math.sin(t * 2.2); line([[8, 0], [32, 0]]); const x = 20 + 26 * Math.sin(a), y = 26 * Math.cos(a); line([[20, 0], [x, y]]); circle(x, y, 3.5) },          // pendulum
    t => { const p = t * 3; g.beginPath(); for (let x = 0; x <= 40; x += 2) g.lineTo(x, 16 - 8 * Math.sin(x / 6.4 - p)); g.stroke() },                                         // travelling wave
    t => { const s = (t * .45) % 1, d = s < .8 ? s / .8 : 1; line([[0, 32], [40, 32], [0, 8], [0, 32]]); const x = 4 + 30 * d * d, y = 10 + 20 * d * d                       // block sliding down a ramp
      g.save(); g.translate(x, y); g.rotate(.54); g.strokeRect(-5, -8, 10, 7); g.restore() },
    t => { const e = 6 * Math.sin(t * 3); line([[0, 0], [0, 26]]); g.beginPath(); g.moveTo(0, 13); for (let i = 0; i < 7; i++) g.lineTo(3 + i * (24 + e) / 7, i % 2 ? 19 : 7); g.lineTo(27 + e, 13); g.stroke(); g.strokeRect(27 + e, 6, 11, 14) },   // spring and mass
    t => { g.beginPath(); g.ellipse(20, 18, 19, 11, 0, 0, TAU); g.stroke(); circle(20, 18, 4); const a = t * 1.6; circle(20 + 19 * Math.cos(a), 18 + 11 * Math.sin(a), 2.4) },     // orbit
    t => { line([[0, 6], [40, 6], [40, 32], [0, 32], [0, 6]]); g.clearRect(12, 2, 14, 8); line([[12, 6], [14, 2], [18, 10], [22, 2], [26, 10], [26, 6]])                      // circuit with moving charge
      const L = 132, s = (t * 30) % L; const p = s < 40 ? [s, 6] : s < 66 ? [40, 6 + s - 40] : s < 106 ? [40 - (s - 66), 32] : [0, 32 - (s - 106)]; circle(p[0], p[1], 1.6, true) },
    t => { const s = (t * .5) % 1; g.setLineDash([2, 3]); g.beginPath(); for (let x = 0; x <= 40; x += 3) g.lineTo(x, 32 - (1.4 * x - .034 * x * x)); g.stroke(); g.setLineDash([])   // projectile
      const x = 40 * s; circle(x, 32 - (1.4 * x - .034 * x * x), 2.2, true); line([[0, 34], [42, 34]]) },
    t => { g.beginPath(); g.moveTo(20, 2); g.quadraticCurveTo(26, 18, 20, 34); g.quadraticCurveTo(14, 18, 20, 2); g.stroke(); line([[0, 18], [40, 18]])                         // lens, light running along a ray
      g.setLineDash([3, 4]); g.lineDashOffset = -t * 12; line([[2, 9], [20, 9], [38, 26]]); g.setLineDash([]); g.lineDashOffset = 0 },
    t => { const d = 6 * Math.sin(t * 1.8); circle(20, 6, 6); line([[14, 6], [14, 24 + d]]); line([[26, 6], [26, 24 - d]]); g.strokeRect(10, 24 + d, 8, 7); g.strokeRect(22, 24 - d, 8, 9) },   // pulley
    t => { const a = t * 1.2; arrow(20, 18, 20 + 16 * Math.cos(a), 18 + 16 * Math.sin(a)); g.setLineDash([2, 3]); circle(20, 18, 16); g.setLineDash([]) },                  // rotating vector
    t => { line([[14, 4], [26, 30], [2, 30], [14, 4]]); g.setLineDash([3, 3]); g.lineDashOffset = -t * 10; line([[-4, 20], [10, 16]]); line([[10, 16], [32, 20]]); line([[10, 16], [32, 27]]); g.setLineDash([]); g.lineDashOffset = 0 },  // prism
    t => { const k = (t * .7) % 1; circle(20, 18, 3); for (let i = 0; i < 3; i++) { const r = 4 + ((k + i / 3) % 1) * 16; g.globalAlpha = 1 - (r - 4) / 16; circle(20, 18, r) } g.globalAlpha = 1 },   // ripple
    t => { const y = 28 - 22 * Math.abs(Math.sin(t * 2.4)); line([[2, 34], [38, 34]]); circle(20, y, 4) },                                                                     // bouncing ball
  ]

  let raf = 0, last = 0
  function draw(now) {
    raf = 0
    if (now - last < 33) { raf = requestAnimationFrame(draw); return }  // ~30 fps is plenty for this
    last = now
    const t = still ? 0 : now / 1000
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h)
    g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1.1; g.lineCap = g.lineJoin = 'round'
    const pr = page ? page.getBoundingClientRect() : { left: w, right: w }
    const y0 = scrollY, r0 = Math.floor((y0 - 40) / STEP), r1 = Math.ceil((y0 + h) / STEP)
    for (let r = r0; r <= r1; r++) {
      const off = r & 1 ? STEP / 2 : 0, y = r * STEP - y0
      for (let c = -1; c * STEP < w + STEP; c++) {
        const x = c * STEP + off + (rnd(r, c, 1) - .5) * 14
        if (x + 44 > pr.left - 6 && x < pr.right + 6) continue        // under the page: not seen
        const k = Math.floor(rnd(r, c, 2) * SK.length)
        g.save(); g.translate(x, y + (rnd(r, c, 3) - .5) * 14)
        g.translate(20, 18); g.rotate((rnd(r, c, 4) - .5) * .5); g.scale(.85, .85); g.translate(-20, -18)
        SK[k](t + rnd(r, c, 5) * 10)
        g.restore()
      }
    }
    if (!still && !document.hidden) raf = requestAnimationFrame(draw)
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw) }
  addEventListener('scroll', kick, { passive: true }); addEventListener('resize', kick)
  document.addEventListener('visibilitychange', kick)
  kick()
})()
