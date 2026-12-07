// Augmented experiment on the textbook's own thin-lens figure (FIGURE 23.36). The printed tree is cut out and
// can be dragged along the axis; two principal rays (green: parallel then through the far focal point, blue:
// straight through the centre) and a cut-out copy of the tree at the image position follow, by
// 1/d_o + 1/d_i = 1/f and m = −d_i/d_o. The far focal point can be dragged too. Faint ghosts of earlier
// images and the path of the image tip stay behind, so the image is seen running off to infinity at F and
// coming back virtual. Distances read in cm, with the printed f taken as 10 cm (the figure prints no scale;
// the lens equation is scale-free, so the unit only sets the numbers).
import { el, set, imageStage, sprite, fade, drag, scrub, hint, button, clamp } from './core.js'

// Measured on optics.png (804 x 371) with Pillow/numpy:
const IW = 804, IH = 371
const AY = 213.2           // optical axis: darkest row 213, 1-2 px thick
const LX = 466.5           // lens plane: thin grey line at columns 466-467, centre of the blue lens (467.3)
const F0 = 157.4           // focal length: focal dots at x 309.2 and 624.0 (dark blobs on the axis)
const X0 = 84.1            // tree trunk / object plane: centroid of dots P and R
const H0 = 89.1            // object height: P at y 124.1 above the axis
// Check: d_o = 382.4, so d_i = 1/(1/157.4 − 1/382.4) = 267.5 → x 734.0, m = −0.700 → P′ at y 275.5;
// printed P′ is at (733.9, 276.5).
const K = F0 / 10          // px per cm
// the green tree with its dots P, Q, R: per-row extent of the green pixels plus 1-2 px, simplified
const TREE = [[81,119],[80,120],[80,126],[82,129],[77,140],[75,142],[75,144],[78,147],[72,160],[69,163],[69,166],[75,167],[65,184],[65,187],[70,188],[70,189],[64,199],[60,203],[60,206],[62,207],[81,208],[80,216],[82,218],[87,218],[90,215],[90,212],[88,208],[107,207],[109,206],[109,203],[103,196],[99,189],[99,188],[105,187],[105,185],[101,180],[99,174],[95,168],[95,167],[100,166],[100,163],[98,161],[91,146],[94,145],[94,142],[87,128],[88,127],[88.6,124],[88,119]]
const BAND = 0             // the readout strip under the picture is switched off (its numbers stay, unseen)
const PADR = 300, PADT = 40   // white room right of and above the picture for the image
const CW = IW + PADR, CH = PADT + IH + BAND   // viewBox 1104 x 461
const AXIS_END = 767.5     // the printed axis stops at column 767
const AXIS_INK = '#595858' // sampled axis colour (row 213: 89,88,88)
const NGHOST = 5, GAP = 34 // ghost images: how many, and how far (px) the tree moves between them

export function mount(fig) {
  const src = new URL('../assets/figs/optics.png', import.meta.url).href
  const st = imageStage(fig, src, IW, IH, 'Textbook figure of a thin lens forming an inverted image of a tree. Drag the tree or the far focal point.', { w: CW, h: CH, y: PADT })
  const pic = st.pic, ps = st.picStage
  st.svg.insertBefore(el('rect', { x: 0, y: 0, width: CW, height: CH, fill: '#fff' }), st.svg.firstChild.nextSibling)
  fade(st, 0)                                                      // the veil sits right above the print

  const clip = 'figclip-optics-area'
  el('rect', { x: 0, y: -PADT, width: CW, height: PADT + IH }, el('clipPath', { id: clip }, st.defs))
  const over = el('g', { 'clip-path': `url(#${clip})`, 'pointer-events': 'none', display: 'none' }, pic)
  el('line', { x1: AXIS_END, y1: AY, x2: CW, y2: AY, stroke: AXIS_INK, 'stroke-width': 1.3 }, over)   // the axis carried on into the margin
  const trail = el('path', { fill: 'none', stroke: 'var(--ray-g)', 'stroke-width': 1.2, 'stroke-dasharray': '2 4', opacity: .7 }, over)
  const ghosts = Array.from({ length: NGHOST }, () => sprite(st, TREE, { parent: over }))
  // switched off: no faint earlier images and no dotted path of the image tip
  for (const g of ghosts) g.style.display = 'none'
  trail.style.display = 'none'
  const image = sprite(st, TREE, { parent: over })
  const gV = el('path', { class: 'ray-g ray-v' }, over), bV = el('path', { class: 'ray-b ray-v' }, over)
  const gR = el('path', { class: 'ray-g' }, over), bR = el('path', { class: 'ray-b' }, over)
  const heads = [0, 1, 2, 3].map(i => el('path', { class: i < 2 ? 'ray-g' : 'ray-b', d: 'M-7,-4.5 L0,0 L-7,4.5' }, over))

  // focal-point handles on the printed dots; their live dots appear once the reader has acted
  const foci = [-1, 1].map(side => {
    const g = el('g', {}, pic)
    el('circle', { class: 'halo', r: 13 }, g)
    g.dot = el('circle', { r: 4.2, fill: 'none', stroke: 'var(--hot)', 'stroke-width': 2, visibility: 'hidden' }, g)
    el('circle', { r: 14, fill: 'transparent' }, g)
    g.side = side
    return g
  })

  const obj = el('g', {}, pic)
  const ring = el('ellipse', { class: 'pulse', cx: X0, cy: 169, rx: 36, ry: 58, fill: 'none', stroke: 'var(--teal-accent)', 'stroke-width': 2.5, 'pointer-events': 'none' }, obj)
  el('ellipse', { class: 'halo', cx: X0, cy: 169, rx: 34, ry: 56 }, obj)
  const tree = sprite(st, TREE, { parent: obj })
  el('rect', { x: 58, y: 116, width: 54, height: 104, fill: 'transparent' }, obj)

  // readout strip
  const ry = PADT + IH + 32
  const row = el('text', { class: 'num', x: 14, y: ry, style: 'font-size: 15px; display: none' }, st.svg)
  const sub = (base, s, after) => { el('tspan', { text: base }, row); el('tspan', { text: s, 'font-size': 11, dy: 4 }, row); el('tspan', { dy: -4, text: after }, row) }
  sub('d', 'o', ' = ')
  const dNum = el('tspan', {}, row)
  el('tspan', { text: ' cm   f = ' }, row)
  const fNum = el('tspan', {}, row)
  el('tspan', { text: ' cm   ' }, row)
  sub('d', 'i', ' = ')
  const diT = el('tspan', {}, row)
  const kind = el('text', { class: 'num', x: CW - 14, y: ry, 'text-anchor': 'end', style: 'font-size: 15px; fill: var(--teal); font-weight: 600; display: none' }, st.svg)

  let xo = X0, f = F0, touched = false, did = { real: false, inf: false, virt: false, focus: false }
  let ghostAt = X0, gi = 0, segs = [[]], lastSide = 1

  const dScrub = scrub(dNum, { min: 2.5, max: 28, step: .1, value: 24.3, fmt: v => v.toFixed(1), label: 'Object distance in centimetres',
    onChange: v => { act(); moveTo(LX - v * K) } })
  const fScrub = scrub(fNum, { min: 3.2, max: 20.3, step: .1, value: 10, fmt: v => v.toFixed(1), label: 'Focal length in centimetres',
    onChange: v => { act(); setF(v * K) } })

  button(fig, 'Reset', reset)

  const P = (...q) => q.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const far = (a, d) => { const n = Math.hypot(d.x, d.y) || 1; return { x: a.x + d.x / n * 2500, y: a.y + d.y / n * 2500 } }
  const head = (n, a, b) => set(n, { transform: `translate(${((a.x + b.x) / 2).toFixed(1)},${((a.y + b.y) / 2).toFixed(1)}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI).toFixed(1)})` })
  const fmt = (v, n = 1) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 && n > 1 ? 1 : n)
  const place = (g, x, m) => set(g, { transform: `translate(${x.toFixed(2)},${AY}) scale(${Math.abs(m).toFixed(4)},${m.toFixed(4)}) translate(${-X0},${-AY})` })

  // the image for the current state (inf: the tree stands on F, rays leave parallel)
  function solve() {
    const dO = LX - xo, den = dO - f
    if (Math.abs(den) < 0.25) return { dO, inf: true }
    const di = f * dO / den, m = -di / dO
    const x = LX + di, ty = AY - m * H0
    return { dO, di, m, x, ty, virt: di < 0, show: Math.abs(m) < 4.6 && x > -40 && x < CW - 10 && ty > -PADT - 4 && ty < IH + 8 }
  }

  function draw() {
    const s = solve()
    const T = { x: xo, y: AY - H0 }, Lp = { x: LX, y: AY - H0 }, C = { x: LX, y: AY }
    const dg = { x: f, y: H0 }, db = { x: s.dO, y: H0 }
    const gEnd = far(Lp, dg), bEnd = far(C, db)
    set(gR, { d: P(T, Lp, gEnd) }); set(bR, { d: P(T, C, bEnd) })
    const mid = (a, b) => { const n = Math.hypot(b.x - a.x, b.y - a.y); return { x: a.x + (b.x - a.x) * 90 / n, y: a.y + (b.y - a.y) * 90 / n } }
    head(heads[0], T, Lp); head(heads[1], Lp, mid(Lp, gEnd)); head(heads[2], T, C); head(heads[3], C, mid(C, bEnd))
    if (s.virt) {
      const I = { x: s.x, y: s.ty }
      set(gV, { d: P(Lp, s.show ? I : far(Lp, { x: -dg.x, y: -dg.y })) })
      set(bV, { d: P(T, s.show ? I : far(T, { x: -db.x, y: -db.y })) })
    } else { set(gV, { d: '' }); set(bV, { d: '' }) }
    set(image, { visibility: s.show ? 'visible' : 'hidden', opacity: s.virt ? .7 : 1 })
    if (s.show) place(image, s.x, s.m)
    for (const g of foci) set(g, { transform: `translate(${(LX + g.side * f).toFixed(1)},${AY})` })
    set(obj, { transform: `translate(${(xo - X0).toFixed(1)},0)` })

    dScrub.set(s.dO / K); fScrub.set(f / K)
    diT.textContent = s.inf ? '∞' : `${fmt(s.di / K)} cm   m = ${fmt(s.m, 2)}`
    kind.textContent = s.inf ? 'image at infinity' : (s.virt ? 'virtual, upright' : 'real, inverted')
    if (touched) { did.real ||= !s.inf && !s.virt && Math.abs(xo - X0) > 20; did.inf ||= s.inf || (!s.virt && Math.abs(s.m) > 3); did.virt ||= s.virt }
    say(s)
    return s
  }

  // ghosts and the tip path, laid down as the tree moves
  function track(s) {
    if (s.inf || !s.show) { if (segs[segs.length - 1].length) segs.push([]) }
    else {
      const side = s.virt ? -1 : 1
      if (side !== lastSide && segs[segs.length - 1].length) segs.push([])
      lastSide = side
      segs[segs.length - 1].push([s.x, s.ty])
      if (Math.abs(xo - ghostAt) >= GAP) {
        ghostAt = xo
        const g = ghosts[gi++ % NGHOST]
        place(g, s.x, s.m)
        set(g, { visibility: 'visible', opacity: s.virt ? .16 : .22 })
      }
    }
    set(trail, { d: segs.filter(q => q.length > 1).map(q => 'M' + q.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')).join(' ') })
  }
  function clearTrail() {
    segs = [[]]; ghostAt = xo; gi = 0
    for (const g of ghosts) set(g, { visibility: 'hidden' })
    set(trail, { d: '' })
  }

  function say(s) {
    if (!touched) return hint(fig, 'Drag the tree toward the lens.')
    if (s.inf) return hint(fig, 'The tree stands on the focal point: the rays leave parallel and the image is at infinity. Keep going.')
    if (!s.show && !s.virt) return hint(fig, 'The image has run off the page; near the focal point it races away. Keep going, or drag the far focal point closer.')
    if (s.virt) return hint(fig, did.focus ? 'Inside f the rays spread apart; traced back (dashed) they meet at an upright, enlarged virtual image.'
      : 'Inside f the rays spread; traced back (dashed) they meet at a virtual image. Now drag the far focal point.')
    if (!did.inf) return hint(fig, 'Push the tree toward the near focal point and watch the image grow and run away.')
    if (!did.virt) return hint(fig, 'Now pull the tree inside the focal length: the image comes back, upright, on the tree’s side.')
    if (!did.focus) return hint(fig, 'Drag the far focal point to make the lens stronger or weaker.')
    return hint(fig, 'Move the tree far away: the image settles just beyond the far focal point.')
  }

  function act() {
    if (touched) return
    touched = true
    fade(st, .55)
    ring.style.display = 'none'
    set(over, { display: 'inline' })
    for (const g of foci) set(g.dot, { visibility: 'visible' })
  }
  function moveTo(x) { xo = clamp(x, 24, LX - 42); track(draw()) }
  function setF(v) { f = clamp(v, 50, 320); did.focus = true; clearTrail(); track(draw()) }

  function reset() {
    xo = X0; f = F0; touched = false; did = { real: false, inf: false, virt: false, focus: false }
    fade(st, 0)
    ring.style.display = ''
    set(over, { display: 'none' })
    for (const g of foci) set(g.dot, { visibility: 'hidden' })
    clearTrail(); lastSide = 1
    draw()
  }

  let a0 = 0
  drag(obj, ps, {
    label: 'The tree, the object. Drag it along the axis or use the arrow keys.',
    start: () => { act(); a0 = xo },
    move: (p, p0) => moveTo(a0 + p.x - p0.x),
    keys: (dx, dy, big) => { act(); moveTo(xo + dx * 2 * big) }
  })
  for (const g of foci) drag(g, ps, {
    label: `${g.side > 0 ? 'Far' : 'Near'} focal point. Drag sideways or use the arrow keys to change the focal length.`,
    start: () => { act(); a0 = f },
    move: (p, p0) => setF(a0 + g.side * (p.x - p0.x)),
    keys: (dx, dy, big) => { act(); setF(f + g.side * dx * 2 * big) }
  })

  reset()
}
