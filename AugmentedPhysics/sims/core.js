// Shared helpers for the live diagrams. Every diagram is one module in this folder that exports
// mount(figure); the page calls it when the figure comes near the screen. The figure's markup is
//   <figure class="sim" data-sim="NAME">
//     <div class="sim-stage"></div>                       the SVG goes here
//     <div class="sim-bar"><p class="sim-hint"></p><div class="sim-controls"></div></div>
//     <figcaption>…</figcaption>
//   </figure>
// Colours come from CSS variables and the SVG classes in styles.css (.ink, .ray-g, .mask, .handle, …),
// so a diagram never hard-codes a colour.

export const NS = 'http://www.w3.org/2000/svg'
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

// SVG element: el('line', { x1: 0, class: 'ink' }, parent). The key `text` sets its text content.
export function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag)
  set(n, attrs)
  if (parent) parent.append(n)
  return n
}
export function set(n, attrs) {
  for (const [k, v] of Object.entries(attrs)) k === 'text' ? (n.textContent = v) : n.setAttribute(k, v)
  return n
}
// HTML element, same shape: h('button', { class: 'sim-btn', text: 'Reset' }, parent)
export function h(tag, attrs = {}, parent) {
  const n = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) k === 'text' ? (n.textContent = v) : n.setAttribute(k, v)
  if (parent) parent.append(n)
  return n
}

// The drawing surface: an SVG with a w x h viewBox inside the figure's .sim-stage.
// st.pt(event) gives the pointer position in viewBox units.
export function stage(fig, w, h, label) {
  const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, role: 'group', 'aria-label': label }, fig.querySelector('.sim-stage'))
  const pt = e => {
    const r = svg.getBoundingClientRect()
    return { x: (e.clientX - r.left) * w / r.width, y: (e.clientY - r.top) * h / r.height }
  }
  return { svg, pt, w, h, fig }
}

// Make an SVG node draggable. move(p, p0) gets the current and the starting pointer position in viewBox
// units; keys(dx, dy, big) gets arrow-key presses (dx, dy in {-1, 0, 1}; big is 10 with Shift, else 1).
export function drag(node, st, { start, move, end, keys, label } = {}) {
  node.classList.add('handle')
  if (keys) { node.setAttribute('tabindex', '0'); node.setAttribute('role', 'button') }
  if (label) node.setAttribute('aria-label', label)
  node.addEventListener('pointerdown', e => {
    if (e.button) return
    e.preventDefault()
    node.setPointerCapture(e.pointerId)
    node.classList.add('dragging')
    const p0 = st.pt(e)
    start && start(p0, e)
    const mv = e => move && move(st.pt(e), p0, e)
    const up = e => {
      node.classList.remove('dragging')
      node.removeEventListener('pointermove', mv)
      node.removeEventListener('pointerup', up)
      node.removeEventListener('pointercancel', up)
      end && end(st.pt(e), e)
    }
    node.addEventListener('pointermove', mv)
    node.addEventListener('pointerup', up)
    node.addEventListener('pointercancel', up)
  })
  if (keys) node.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (d) { e.preventDefault(); keys(d[0], d[1], e.shiftKey ? 10 : 1) }
  })
}

// A number the reader can drag sideways (or step with the arrow keys), as in the paper's bi-directional
// binding. Works on an HTML <span> in running text or an SVG <text>/<tspan>. Returns { value, set(v) };
// set(v) updates the display without calling onChange unless the second argument is true.
export function scrub(node, { min, max, step = 1, value, fmt = v => String(v), onChange, label, pxPerStep = 6 }) {
  let v = value
  const show = () => { node.textContent = fmt(v); node.setAttribute('aria-valuenow', v); node.setAttribute('aria-valuetext', fmt(v)) }
  const put = (x, fire) => {
    x = clamp(Math.round(x / step) * step, min, max)
    x = +x.toFixed(6)
    if (x === v) return
    v = x; show()
    if (fire && onChange) onChange(v)
  }
  node.classList.add('scrub')
  set(node, { tabindex: '0', role: 'slider', 'aria-valuemin': min, 'aria-valuemax': max })
  if (label) node.setAttribute('aria-label', label)
  show()
  node.addEventListener('pointerdown', e => {
    if (e.button) return
    e.preventDefault()
    node.setPointerCapture(e.pointerId)
    node.classList.add('dragging')
    const x0 = e.clientX, v0 = v
    const mv = e => put(v0 + Math.round((e.clientX - x0) / pxPerStep) * step, true)
    const up = () => {
      node.classList.remove('dragging')
      node.removeEventListener('pointermove', mv)
      node.removeEventListener('pointerup', up)
      node.removeEventListener('pointercancel', up)
    }
    node.addEventListener('pointermove', mv)
    node.addEventListener('pointerup', up)
    node.addEventListener('pointercancel', up)
  })
  node.addEventListener('keydown', e => {
    const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]
    if (d) { e.preventDefault(); put(v + d * step * (e.shiftKey ? 10 : 1), true) }
  })
  return { get value() { return v }, set: (x, fire = false) => put(x, fire) }
}

// Animation loop that only runs while the figure is on screen and the tab is visible.
// step(dt, t): dt in seconds (never more than 1/30), t the time this loop has been running.
export function loop(fig, step) {
  let raf = 0, last = 0, t = 0, seen = false
  const tick = now => {
    const dt = Math.min((now - last) / 1000, 1 / 30)
    last = now; t += dt
    step(dt, t)
    raf = requestAnimationFrame(tick)
  }
  const sync = () => {
    const run = seen && !document.hidden
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(tick) }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0 }
  }
  new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; sync() }, { rootMargin: '80px' }).observe(fig)
  document.addEventListener('visibilitychange', sync)
}

// The line of help under the diagram, and its buttons.
export const hint = (fig, text) => { fig.querySelector('.sim-hint').textContent = text }
export function button(fig, text, onClick, cls = '') {
  const b = h('button', { type: 'button', class: `sim-btn ${cls}`.trim(), text }, fig.querySelector('.sim-controls'))
  b.addEventListener('click', onClick)
  return b
}

// A two-headed dimension arrow with a label, as textbooks draw lengths. Returns its <g>.
export function dimension(parent, x1, y1, x2, y2, text, off = 14) {
  const g = el('g', { class: 'dim' }, parent)
  const a = Math.atan2(y2 - y1, x2 - x1), s = 7
  const head = (x, y, dir) => `M${x + dir * s * Math.cos(a - 0.4)},${y + dir * s * Math.sin(a - 0.4)} L${x},${y} L${x + dir * s * Math.cos(a + 0.4)},${y + dir * s * Math.sin(a + 0.4)}`
  el('path', { class: 'ink thin', d: `M${x1},${y1} L${x2},${y2} ${head(x1, y1, 1)} ${head(x2, y2, -1)}` }, g)
  const mx = (x1 + x2) / 2 + off * Math.sin(a), my = (y1 + y2) / 2 - off * Math.cos(a)
  g.label = el('text', { class: 'lbl', x: mx, y: my, 'text-anchor': 'middle', 'dominant-baseline': 'middle', text }, g)
  return g
}

// ---------------------------------------------------------------------------------------------
// Diagrams built on an original figure image (sims/fig_*.js). The picture is the backdrop; whatever
// moves is a cut-out of that same picture, so nothing is redrawn by hand.

// A stage whose backdrop is the figure image. The SVG's viewBox is w x h (default: the image's own
// size); the image (iw x ih pixels) is drawn at (x, y) scaled by `scale`. Draw overlays into st.pic,
// a <g> in IMAGE PIXEL coordinates, and pass st.picStage to drag() so pointers arrive in image pixels.
let uid = 0
export function imageStage(fig, src, iw, ih, label, { w = iw, h = ih, x = 0, y = 0, scale = 1 } = {}) {
  const st = stage(fig, w, h, label)
  st.src = src; st.iw = iw; st.ih = ih
  st.defs = el('defs', {}, st.svg)
  st.pic = el('g', { transform: `translate(${x},${y}) scale(${scale})` }, st.svg)
  st.image = el('image', { href: src, x: 0, y: 0, width: iw, height: ih }, st.pic)
  st.toPic = p => ({ x: (p.x - x) / scale, y: (p.y - y) / scale })
  st.picStage = { ...st, pt: e => st.toPic(st.pt(e)), w: iw, h: ih }
  return st
}

// A movable copy of a region of the figure. `pts` is a polygon [[x, y], …] in image pixels around the
// object. Returns a <g> (inside st.pic unless `parent` is given) that shows only that region; set its
// `transform` to move or turn it (g.cx, g.cy is the polygon's centre, g.box its bounds).
// `cover` paints over the original first, so the page shows only the copy: a CSS colour, or
// { fill, pts } to cover a different polygon than the cut-out.
export function sprite(st, pts, { cover, parent = st.pic } = {}) {
  const id = `figclip${++uid}`, path = p => 'M' + p.map(q => q.join(',')).join('L') + 'Z'
  el('path', { d: path(pts) }, el('clipPath', { id, clipPathUnits: 'userSpaceOnUse' }, st.defs))
  let patch = null
  if (cover) patch = el('path', { d: path(cover.pts || pts), fill: cover.fill || cover, stroke: cover.fill || cover, 'stroke-width': 1.5 }, parent)
  const g = el('g', {}, parent)
  el('image', { href: st.src, x: 0, y: 0, width: st.iw, height: st.ih, 'clip-path': `url(#${id})` }, g)
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1])
  g.box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
  g.cx = g.box.x + g.box.w / 2; g.cy = g.box.y + g.box.h / 2
  g.patch = patch
  return g
}

// Fade the printed figure back (0 = untouched, 1 = white) so a live overlay reads clearly on top of it.
export function fade(st, amount, colour = '#fff') {
  if (!st.veil) st.veil = el('rect', { x: 0, y: 0, width: st.iw, height: st.ih, fill: colour, 'pointer-events': 'none' }, st.pic)
  st.veil.setAttribute('opacity', amount)
}
