// The route down the left margin: a dashed path that wanders from each section's pin to the next, like a
// walking route drawn on a map. Drawn as one SVG behind the content and redrawn when the layout changes.
// Desktop only (the pins sit in the margin there).
(() => {
  const main = document.querySelector('main')
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('route-line')
  const path = document.createElementNS(NS, 'path')
  svg.append(path)
  main.prepend(svg)

  // a smooth curve through the points (Catmull-Rom turned into cubic Béziers)
  const smooth = p => {
    let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c
      d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`
    }
    return d
  }
  // straight segments through the points, each corner rounded with radius r
  const rounded = (p, r) => {
    let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`
    for (let i = 1; i < p.length - 1; i++) {
      const [ax, ay] = p[i - 1], [bx, by] = p[i], [cx, cy] = p[i + 1]
      const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by), q = Math.min(r, l1 / 2, l2 / 2)
      if (!q) continue
      d += ` L${(bx - (bx - ax) / l1 * q).toFixed(1)},${(by - (by - ay) / l1 * q).toFixed(1)} Q${bx.toFixed(1)},${by.toFixed(1)} ${(bx + (cx - bx) / l2 * q).toFixed(1)},${(by + (cy - by) / l2 * q).toFixed(1)}`
    }
    const e = p[p.length - 1]
    return d + ` L${e[0].toFixed(1)},${e[1].toFixed(1)}`
  }
  // a seeded random number, so the path is the same on every load and doesn't jump around
  const rnd = k => { let x = Math.imul(k + 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296 }
  // how far the path may stray from the pins' line: further out into the empty margin than towards the text
  const LEFT = 46, RIGHT = 14

  function draw() {
    const wide = innerWidth > 900
    svg.style.display = wide ? '' : 'none'
    if (!wide) return
    const m = main.getBoundingClientRect()
    const pins = [...main.querySelectorAll(':scope > section > h2 .no')].map(n => n.getBoundingClientRect())
    svg.setAttribute('width', m.width); svg.setAttribute('height', main.scrollHeight)
    svg.setAttribute('viewBox', `0 0 ${m.width} ${main.scrollHeight}`)
    let d = '', k = 0
    for (let i = 0; i < pins.length - 1; i++) {
      const a = pins[i], b = pins[i + 1]
      const x0 = a.left + a.width / 2 - m.left, y0 = a.bottom - m.top + 14, x1 = b.left + b.width / 2 - m.left, y1 = b.top - m.top - 6
      if (y1 - y0 < 30) continue
      // long, lazy curves like a footpath drawn on a map: each bend is a long sweep (180–380 px of page), bends
      // differ in how far they swing, and the path sometimes keeps drifting the same way for two bends
      const pts = [[x0, y0]]
      let y = y0, side = rnd(i * 7 + 2) < .5 ? -1 : 1
      while (true) {
        y += 180 + rnd(++k) * 200
        if (y > y1 - 90) break
        const t = (y - y0) / (y1 - y0), base = x0 + (x1 - x0) * t
        const amp = 10 + rnd(++k) * 36
        pts.push([base + (side < 0 ? -Math.min(amp, LEFT) : Math.min(amp * .5, RIGHT)), y])
        side = rnd(++k) < .75 ? -side : side
      }
      pts.push([x1, y1])
      d += smooth(pts) + ' '
    }
    path.setAttribute('d', d)
  }
  let q = 0
  const later = () => { cancelAnimationFrame(q); q = requestAnimationFrame(draw) }
  addEventListener('resize', later)
  new ResizeObserver(later).observe(main)
  document.fonts && document.fonts.ready.then(later)
  addEventListener('load', later)
  later()
})()
