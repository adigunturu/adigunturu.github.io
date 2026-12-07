// The paper's signature example on the textbook's own figure: a cart at the top of an inclined track that
// rests on a post. Clicking the cart turns it into a dynamic object (its segmentation mask flashes blue): a
// cut-out of the figure that rolls down the track, to scale and in real time.
// The physics is stepped live, so the figure can be changed while the cart moves: lift the raised end of the
// track (or drag the printed 20 cm) and the cart speeds up at once; click the track and a slider sets its
// coefficient of friction μ (as in the original tool, friction belongs to the static surface you click): the
// cart crawls, stops when tan θ drops below μ, and breaks loose again when the track is lifted. A small distance–time graph shows the run
// so far and what will happen next; drag its dot to scrub time.
import { el, set, drag, scrub, loop, hint, button, clamp, imageStage, sprite } from './core.js'

export function mount(fig) {
  const IW = 1190, IH = 520
  const BG = '#ebf4ee'                                      // the figure's page colour, sampled (235,244,238)
  // Measured from the pixels (least-squares fits to the dark outline, residual 0.1 px):
  const yTop = x => 0.10969 * x + 113.14                   // top outline (ink spans yTop − 3 … yTop + 2)
  const yBot = x => 0.11002 * x + 147.10                   // bottom outline (ink spans yBot − 1 … yBot + 4.3)
  const TRACK = [[235.6, 135.5], [1089, 229.1], [1084.5, 270.8], [232.2, 177]]   // track bar with its outline
  const PV = { x: 1083.6, y: 269.6 }                        // low end of the bar (outer corner), on the table
  const LEN = 854                                           // track length along the top line, end to end (px)
  let len = 180                                             // printed length of the track (cm); a live number too
  const K = () => LEN / 180                                 // px per cm, fixed: a shorter track is drawn shorter
  const TABLE = { y: 267.6, x0: 190, x1: 1097 }               // the table top as a static surface (image px)
  const sMin = () => S_MIN0 + shiftT                        // the car cannot be dragged past the raised end
  let wx = 0                                                // the whole track is slid left by this much, so the raised end stays put (px)
  let shiftT = 0                                            // how far the raised end has moved along the track (px)
  const AT = Math.atan(0.10969), AB = Math.atan(0.11002)    // printed slope of the top / bottom line
  const LEVEL = -AT * 180 / Math.PI                         // turn that sets the printed (tilted) car level
  const U = { x: Math.cos(AT), y: Math.sin(AT) }            // along the track, downhill
  const C0 = { x: 427, y: yTop(427) }                       // cart reference: midway between the wheels, on the line
  const S_END = (1086 - C0.x) / U.x                         // cart reference leaves the track here (663 px = 140 cm)
  const S_MIN0 = -(C0.x - 300) / U.x, S_MAX = 600
  const CART = [[383.5, 152.6], [386, 114.1], [387.1, 108.9], [396.2, 108.7], [415.9, 110.1], [466, 116.1], [474.1, 117.3], [478, 119],
    [476.5, 162.7], [419.3, 156.5]]                         // hull of the cart's pixels + 2 px, cut just above the track line
  const POST_X0 = 297.6, POST_X1 = 355.4, POST_FOOT = 262  // post (outline x 299–353); below 262 it stays as printed
  const AX0 = 272, AX1 = 289, A_TOP = 193, A_BOT = 257.5    // the printed double arrow beside the post (tips)
  const A_H1 = 209, A_H2 = 242.5                            // ends of its two heads
  const NUM = { x0: 72, y0: 189, x1: 149, y1: 248, x: 147.2, y: 243.4, size: 75 }   // printed "20": glyphs x 75–144, y 193–244
  const G = 981, MU_MAX = 0.25, MU_STEP = 0.001             // cm/s²; range and step of the track's friction coefficient
  const H_MIN = 10, H_MAX = 40, LIFT = 4.3                  // height range (cm); px the raised end moves per cm
  const GX = 842, GY = 118, GW = 318, GH = 92, DMAX = 200   // distance–time graph (image px, cm)
  let TMAX = 3                                              // its time axis (s); grows for slow runs

  const say = t => hint(fig, t)
  const st = imageStage(fig, new URL('../assets/figs/cart.png', import.meta.url).href, IW, IH,
    'Textbook figure: a car at the top of a track 180 cm long whose raised end rests on a 20 cm post. Click the car to let it roll.')
  const ps = st.picStage, pic = st.pic
  const path = p => 'M' + p.map(q => q.join(',')).join('L') + 'Z'
  const show = (n, on) => n.setAttribute('visibility', on ? 'visible' : 'hidden')

  // ---- covers for what moves away, then the cut-outs (all hidden while the track has its printed tilt)
  el('path', { d: path(CART), fill: BG }, pic)             // paper where the printed cart was
  const tiltG = el('g', { visibility: 'hidden' }, pic)
  // paper over the printed track, 2–4 px wider than its outline so no seam shows; stops above the table top
  el('path', { d: path([[231, 133], [1092, 227.4], [1092, 266.6], [1022.5, 266.6], [228, 179.2]]), fill: BG }, tiltG)
  el('path', { d: path([[POST_X0 - 1, yBot(POST_X0) - 2], [POST_X1 + 1, yBot(POST_X1) - 2], [POST_X1 + 1, POST_FOOT + 0.5], [POST_X0 - 1, POST_FOOT + 0.5]]), fill: BG }, tiltG)
  el('rect', { x: AX0 - 8, y: 186, width: AX1 - AX0 + 16, height: 76, fill: BG }, tiltG)
  // a strip of the table top copied from just left of it, for the sliver of printed outline below the paper patch
  set(sprite(st, [[930, 266.4], [1012, 266.4], [1012, 272], [930, 272]], { parent: tiltG }), { transform: 'translate(82,0)' })
  // when the length changes, the post, its foot and the height arrow slide along the table (leftG); the place
  // they leave is covered by a copy of the table top (movedG, shown only then)
  const movedG = el('g', { visibility: 'hidden' }, tiltG)
  set(sprite(st, [[400, 261.5], [462, 261.5], [462, 273], [400, 273]], { parent: movedG }), { transform: 'translate(-104,0)' })
  const leftG = el('g', {}, tiltG)
  sprite(st, [[POST_X0 - 1, 261.5], [POST_X1 + 1, 261.5], [POST_X1 + 1, 273], [POST_X0 - 1, 273]], { parent: leftG })
  const postUp = sprite(st, [[POST_X0, yBot(POST_X0) + 4.6], [POST_X1, yBot(POST_X1) + 4.6], [POST_X1, POST_FOOT + 0.6], [POST_X0, POST_FOOT + 0.6]], { parent: leftG })
  const arrowG = el('g', {}, leftG)
  const aTop = sprite(st, [[AX0, 189], [AX1, 189], [AX1, A_H1], [AX0, A_H1]], { parent: arrowG })
  const aMid = sprite(st, [[AX0, A_H1 - 0.3], [AX1, A_H1 - 0.3], [AX1, A_H2 + 0.3], [AX0, A_H2 + 0.3]], { parent: arrowG })
  sprite(st, [[AX0, A_H2], [AX1, A_H2], [AX1, 260], [AX0, 260]], { parent: arrowG })
  // the track is drawn twice: its raised end (endG, slid along the track by the change in length) and the rest
  // (bodyG, cut where the end piece takes over), so it can grow or shrink without being stretched
  const trackG = el('g', {}, tiltG)
  const clipId = n => `trk${n}${Math.random().toString(36).slice(2, 8)}`
  const idA = clipId('a'), idB = clipId('b')
  const cutA = el('rect', { x: 500, y: 60, width: 760, height: 260 }, el('clipPath', { id: idA, clipPathUnits: 'userSpaceOnUse' }, st.defs))
  el('rect', { x: 180, y: 60, width: 360, height: 200 }, el('clipPath', { id: idB, clipPathUnits: 'userSpaceOnUse' }, st.defs))
  sprite(st, TRACK, { parent: el('g', { 'clip-path': `url(#${idA})` }, trackG) })
  const endG = el('g', {}, trackG)
  sprite(st, TRACK, { parent: el('g', { 'clip-path': `url(#${idB})` }, endG) })


  // ---- the track's surface: a gritty strip along its top face (shown for high friction), its mask and hit
  // area, all turning with the track
  const surfG = el('g', {}, pic)
  // where the printed wheels touched the track they left notches in its outline: paper above, clean ink over it
  const notchG = el('g', {}, surfG)
  el('line', { x1: 382, y1: yTop(382) - 3.9, x2: 482, y2: yTop(482) - 3.9, stroke: BG, 'stroke-width': 3 }, notchG)
  el('line', { x1: 382, y1: yTop(382) - 0.45, x2: 482, y2: yTop(482) - 0.45, stroke: '#1d1c1c', 'stroke-width': 3.5 }, notchG)
  const grit = el('pattern', { id: `grit${Math.random().toString(36).slice(2, 8)}`, width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(6.26)' }, st.defs)
  el('rect', { width: 7, height: 7, fill: '#6b5f52' }, grit)
  el('circle', { cx: 1.6, cy: 2, r: 0.95, fill: '#2a241d' }, grit)
  el('circle', { cx: 5.1, cy: 5.2, r: 0.85, fill: '#bdb09d' }, grit)
  const rough = el('path', { d: path([[238, yTop(238) - 1.5], [1087.5, yTop(1087.5) - 1.5], [1086.7, yTop(1086.7) + 7], [237.3, yTop(237.3) + 7]]),
    fill: `url(#${grit.id})`, opacity: 0, 'pointer-events': 'none', style: 'transition:opacity .35s' }, surfG)
  const tMask = el('path', { class: 'mask', d: path(TRACK), visibility: 'hidden', 'pointer-events': 'none' }, surfG)
  const tHit = el('path', { d: path(TRACK), fill: 'transparent', style: 'cursor:pointer;outline:none', tabindex: '0', role: 'button',
    'aria-label': 'The track. Press Enter to change its friction.' }, surfG)
  const tPulse = el('circle', { class: 'pulse', cx: 760, cy: yTop(760) + 18, r: 30, fill: 'var(--teal-accent)', 'pointer-events': 'none', visibility: 'hidden' }, surfG)

  // ---- the cart: the figure's own cart cut out; the page under it shows plain paper
  // (the cut-out is the segmentation mask from the original Augmented Physics code, Physim/src/JSONs/
  // slopecarinput.json: 88 x 53 px at (386, 110) of this same image, so the wheels and the gap under the body
  // are exact; CART, the hull around it, is only the paper patch and the hit area)
  const CAR = { href: new URL('../assets/figs/cart_car.png', import.meta.url).href, x: 386, y: 110, width: 88, height: 53 }
  const cart = el('g', {}, pic)
  el('image', CAR, cart)
  // a blue tint over the cut-out and a thin outline around it, as a segmentation mask is shown; it flashes
  // once when the cart is first clicked
  const selId = `cartsel${Math.random().toString(36).slice(2, 8)}`
  const sel = el('filter', { id: selId, x: '-10%', y: '-15%', width: '120%', height: '130%' }, st.defs)
  el('feMorphology', { in: 'SourceAlpha', operator: 'dilate', radius: 1.4, result: 'big' }, sel)
  el('feComposite', { in: 'big', in2: 'SourceAlpha', operator: 'out', result: 'band' }, sel)
  el('feFlood', { 'flood-color': '#3b82f6', result: 'blue' }, sel)
  el('feComposite', { in: 'blue', in2: 'band', operator: 'in', result: 'ring' }, sel)
  el('feFlood', { 'flood-color': '#3b82f6', 'flood-opacity': 0.3, result: 'wash' }, sel)
  el('feComposite', { in: 'wash', in2: 'SourceAlpha', operator: 'in', result: 'tint' }, sel)
  const mg = el('feMerge', {}, sel)
  el('feMergeNode', { in: 'tint' }, mg); el('feMergeNode', { in: 'ring' }, mg)
  const mask = el('image', { ...CAR, filter: `url(#${selId})`, visibility: 'hidden', 'pointer-events': 'none' }, cart)
  const pulse = el('circle', { class: 'pulse', cx: 431, cy: 134, r: 58, fill: 'var(--teal-accent)', 'pointer-events': 'none' }, cart)
  el('path', { d: path(CART), fill: 'transparent' }, cart)  // hit area over the whole cart

  // the track's menu: one slider for its coefficient of friction μ
  const SW = 474, SX0 = 200, SX1 = 450                      // panel width; ends of the slider's rail inside it
  const tMenu = el('g', { visibility: 'hidden' }, pic)
  let menuX = 0
  el('rect', { x: 0, y: 0, width: SW, height: 44, rx: 22, fill: '#fff', stroke: 'var(--seg)', 'stroke-width': 1.5 }, tMenu)
  const muText = el('text', { x: 20, y: 29, style: 'font:600 19px -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;fill:#1d4ed8' }, tMenu)
  el('line', { x1: SX0, y1: 22, x2: SX1, y2: 22, stroke: '#cbd5e1', 'stroke-width': 5, 'stroke-linecap': 'round' }, tMenu)
  const muFill = el('line', { x1: SX0, y1: 22, x2: SX0, y2: 22, stroke: '#1d4ed8', 'stroke-width': 5, 'stroke-linecap': 'round' }, tMenu)
  // a tick at μ = tan θ: to its left the cart slides, to its right friction holds it; it moves with the tilt
  const muTick = el('line', { y1: 12, y2: 32, stroke: '#1f2937', 'stroke-width': 2.5, 'stroke-linecap': 'round' }, tMenu)
  const muKnob = el('circle', { cx: SX0, cy: 22, r: 10.5, fill: '#1d4ed8', stroke: '#fff', 'stroke-width': 2.5 }, tMenu)
  const muHit = el('rect', { x: SX0 - 18, y: 0, width: SX1 - SX0 + 36, height: 44, fill: 'transparent' }, tMenu)

  // ---- distance–time graph in the empty top right of the figure
  const graph = el('g', { visibility: 'hidden' }, pic)
  const tx = t => GX + t / TMAX * GW, dy = d => GY - d / DMAX * GH
  for (const i of [1, 2, 3]) el('line', { class: 'grid-line', x1: GX + i / 3 * GW, y1: GY, x2: GX + i / 3 * GW, y2: GY - GH }, graph)
  el('line', { class: 'grid-line', x1: GX, y1: dy(100), x2: GX + GW, y2: dy(100) }, graph)
  el('path', { class: 'ink thin', d: `M${GX},${GY - GH} V${GY} H${GX + GW}` }, graph)
  const small = 'font-size:17px'
  const ticks = [0, 1, 2, 3].map(i => el('text', { class: 'muted', x: GX + i / 3 * GW, y: GY + 19, 'text-anchor': 'middle', style: small, text: i ? `${i} s` : '0' }, graph))
  el('text', { class: 'muted', x: GX - 6, y: dy(100) + 5, 'text-anchor': 'end', style: small, text: '100' }, graph)
  el('text', { class: 'muted', x: GX - 6, y: dy(200) + 5, 'text-anchor': 'end', style: small, text: '200' }, graph)
  el('text', { x: GX + 6, y: GY - GH + 2, style: small, text: 'distance (cm)' }, graph)
  const curve = el('path', { class: 'graph-line' }, graph)
  const marker = el('g', { 'aria-label': 'Time marker on the graph. Drag it, or use the arrow keys, to scrub time.' }, graph)
  el('circle', { class: 'halo', r: 16 }, marker)
  el('circle', { class: 'hot-fill', r: 6.5 }, marker)
  const read = el('text', { class: 'num', x: GX + GW, y: GY - GH + 2, 'text-anchor': 'end', style: 'font-size:16px' }, graph)

  // ---- the printed 20 becomes a live number: paper-coloured patch, same type on top
  pic.insertBefore(el('rect', { x: 68, y: 186, width: 196, height: 66, fill: BG }), tiltG)
  const labelG = el('g', {}, pic)
  sprite(st, [[158, 200], [263, 200], [263, 250], [158, 250]], { parent: labelG })   // the printed "cm"
  const num = el('tspan', { style: 'font-weight:400' }, el('text', { x: NUM.x, y: NUM.y, 'text-anchor': 'end', style: `font-family:"Times New Roman",Times,"Liberation Serif",serif;font-size:${NUM.size}px` }, labelG))

  const dimG = el('g', { visibility: 'hidden' }, pic)
  const dimCover = el('rect', { x: 1060, y: 377, width: 32, height: 28, fill: BG }, dimG)
  const dimHead = sprite(st, [[1062, 378], [1088, 378], [1088, 404], [1062, 404]], { parent: dimG })   // its right head
  const LNUM = { x0: 597, y0: 403, x1: 707, y1: 464, x: 705.2, y: 458.4 }   // printed "180": glyphs x 601–702, y 408–459
  el('rect', { x: LNUM.x0, y: LNUM.y0, width: LNUM.x1 - LNUM.x0, height: LNUM.y1 - LNUM.y0, fill: BG }, pic)
  const lPulse = el('circle', { class: 'pulse', cx: 652, cy: 433, r: 44, fill: 'var(--teal-accent)', 'pointer-events': 'none', visibility: 'hidden' }, pic)
  let lenTouched = false
  const lnum = el('tspan', { style: 'font-weight:400' }, el('text', { x: LNUM.x, y: LNUM.y, 'text-anchor': 'end', style: `font-family:"Times New Roman",Times,"Liberation Serif",serif;font-size:${NUM.size}px` }, pic))

  // ---- the raised end of the track is a handle: drag it up or down to change the height
  // (under the cart, so a cart parked at the top of the track can still be grabbed)
  const lift = el('rect', { x: 226, y: 10, width: 140, height: 252, fill: 'transparent', 'aria-hidden': 'true' })
  pic.insertBefore(lift, cart)

  // ---- state. s, v: the cart's place along the track from C0 (px) and its speed (px/s); t: time since release.
  // past: the run so far as { t, s, v } samples; plan: past plus what comes next, frozen while time is scrubbed.
  let hcm = 20, mu = 0, live = false, surfaced = false, mode = 'rest'
  let s0 = 0, s = 0, v = 0, t = 0, past = [], plan = null, planFlat = false, stuck = false, fly = null
  let delta = 0, goneT = 0, restartT = 0, sGrab = 0, again = false   // again: something changed while the cart was off the page
  const IDLE = 'Lift the raised end of the track, drag the orange 20 (height) or 180 (length), or click the track to set its friction.'
  const rot = (p, ang) => {                                 // rotate p about the low end by ang (radians)
    const c = Math.cos(ang), sn = Math.sin(ang), x = p.x - PV.x, y = p.y - PV.y
    return { x: PV.x + x * c - y * sn, y: PV.y + x * sn + y * c }
  }

  // ---- physics on the incline, in px and seconds
  const tanT = () => hcm / Math.sqrt(len * len - hcm * hcm)
  const drive = () => G * K() * hcm / len                                  // g sin θ
  const grip = () => mu * G * K() * Math.sqrt(1 - (hcm / len) ** 2)        // μ g cos θ
  const moving = () => v > 1e-6
  const acc = () => moving() ? drive() - grip() : Math.max(0, drive() - grip())
  // the line under the figure: plain words, no formulas
  function explain() {
    if (mu && drive() - grip() <= 0) return moving() ? 'Friction beats the slope: the car is slowing down.' : 'Friction holds the car. Lift the track, or lower the friction.'
    return IDLE
  }
  // What happens from (t0, s, v) if nothing else changes: samples up to the end of the track, or to where
  // the cart stops. stuck: it ends at rest on the track.
  function forecast(t0, s, v) {
    const pts = [{ t: t0, s, v }], L = S_END - s, go = v > 1e-6
    const a = go ? drive() - grip() : Math.max(0, drive() - grip())
    if (L <= 0) return { pts, stuck: false }
    if (!go && a === 0) return { pts, stuck: true }
    let tau, stops = false
    if (a > 0) tau = (-v + Math.sqrt(v * v + 2 * a * L)) / a
    else if (a === 0) tau = L / v
    else if (v * v > -2 * a * L) tau = (v - Math.sqrt(v * v + 2 * a * L)) / -a
    else { tau = v / -a; stops = true }
    for (let i = 1; i <= 40; i++) { const x = tau * i / 40; pts.push({ t: t0 + x, s: s + v * x + 0.5 * a * x * x, v: Math.max(0, v + a * x) }) }
    return { pts, stuck: stops }
  }
  const at = (pts, tt) => {                                 // the plan at time tt
    let i = 1
    while (i < pts.length - 1 && pts[i].t < tt) i++
    const A = pts[i - 1], B = pts[i], k = B.t > A.t ? clamp((tt - A.t) / (B.t - A.t), 0, 1) : 1
    return { s: A.s + (B.s - A.s) * k, v: A.v + (B.v - A.v) * k }
  }
  const record = force => { const last = past[past.length - 1]; if (force || !last || t - last.t >= 0.03) past.push({ t, s, v }) }

  // ---- the tilt: everything that turns or stretches with the height
  function geometry() {
    // length: the raised end slides along the track by shiftT; the post keeps its height and slides with it
    shiftT = (180 - len) * LEN / 180
    const dx = shiftT * Math.cos(AT), dy = shiftT * Math.sin(AT), D0 = PV.x - 326
    delta = Math.atan(Math.tan(AB) * D0 * (hcm / 20) / (D0 - dx)) - AB   // post height in the figure ∝ h
    const moved = len !== 180
    show(tiltG, hcm !== 20 || moved); show(dimG, moved)
    wx = dx                                                 // the low end moves; the post and the raised end stay where they are printed
    const deg = delta * 180 / Math.PI
    set(trackG, { transform: `translate(${-wx},0) rotate(${deg},${PV.x},${PV.y})` })
    set(surfG, { transform: `translate(${-wx},0) rotate(${deg},${PV.x},${PV.y})` })
    set(endG, { transform: `translate(${dx},${dy})` }); set(cutA, { x: 500 + dx })
    set(notchG, { transform: `translate(${dx},${dy})` })
    const trackPts = [[TRACK[0][0] + dx, TRACK[0][1] + dy], TRACK[1], TRACK[2], [TRACK[3][0] + dx, TRACK[3][1] + dy]]
    set(tMask, { d: path(trackPts) }); set(tHit, { d: path(trackPts) })
    set(rough, { d: path([[238 + dx, yTop(238) - 1.5 + dy], [1087.5, yTop(1087.5) - 1.5], [1086.7, yTop(1086.7) + 7], [237.3 + dx, yTop(237.3) + 7 + dy]]) })
    set(dimHead, { transform: `translate(${-wx},0)` })
    set(dimCover, { x: 1060 - wx, width: 32 + wx })
    const m = rot({ x: 700, y: yBot(700) + 24 }, delta); m.x -= wx
    menuX = m.x - SW / 2
    set(tMenu, { transform: `translate(${menuX},${m.y})` })
    const tx0 = SX0 + Math.min(tanT(), MU_MAX) / MU_MAX * (SX1 - SX0)
    set(muTick, { x1: tx0, x2: tx0 })
    // the bottom line after the turn, as y at a given x
    const ang = AB + delta, q = rot({ x: 326, y: yBot(326) }, delta)
    const yB = x => q.y + (x - q.x) * Math.tan(ang)
    const k = (POST_FOOT - (yB(326 + dx) + 2)) / (POST_FOOT - (yBot(326) + 4.6))   // its top tucks under the track's outline
    set(postUp, { transform: `translate(0,${POST_FOOT}) scale(1,${k}) translate(0,${-POST_FOOT})` })
    const top = yB(280 + dx) + (A_TOP - yBot(280)), shift = top - A_TOP
    if (A_H2 - A_H1 - shift > 2) {                          // heads keep their shape, the shaft stretches
      set(arrowG, { transform: '' })
      set(aTop, { transform: `translate(0,${shift})` })
      const ks = (A_H2 - A_H1 - shift) / (A_H2 - A_H1)
      set(aMid, { transform: `translate(0,${A_H2}) scale(1,${ks}) translate(0,${-A_H2})` })
    } else {                                                // too short: squeeze the whole arrow
      set(aTop, { transform: '' }); set(aMid, { transform: '' })
      set(arrowG, { transform: `translate(0,${A_BOT}) scale(1,${(A_BOT - top) / (A_BOT - A_TOP)}) translate(0,${-A_BOT})` })
    }
  }

  // ---- the graph: the run so far, then what the current height and surface will do next
  function drawGraph() {
    let pts, flat = false
    if (mode === 'scrub') { pts = plan; flat = planFlat }
    else if (mode === 'fly' || mode === 'gone') pts = past
    else { const f = forecast(t, s, v); pts = past.concat(f.pts); flat = f.stuck }
    const end = pts[pts.length - 1].t
    const want = [3, 6, 12, 24, 48, 96].find(x => x >= end - 1e-6) || 96
    if (want !== TMAX) { TMAX = want; ticks.forEach((n, i) => { n.textContent = i ? `${TMAX * i / 3} s` : '0' }) }
    let d = ''
    for (const p of pts) d += `${d ? 'L' : 'M'}${tx(Math.min(p.t, TMAX)).toFixed(1)},${dy((p.s - s0) / K()).toFixed(1)}`
    if (flat) d += `H${GX + GW}`
    set(curve, { d })
  }

  function render() {
    const deg = delta * 180 / Math.PI
    let p
    if (mode === 'gone') set(cart, { transform: 'translate(-5000,0)' })
    else if (mode === 'fly') {
      set(cart, { transform: `translate(${fly.px - C0.x},${fly.py - C0.y}) rotate(${fly.deg},${C0.x},${C0.y})` })
      p = { x: fly.px, y: fly.py }
    } else {
      set(cart, { transform: `translate(${-wx},0) rotate(${deg},${PV.x},${PV.y}) translate(${s * U.x},${s * U.y})` })
      p = rot({ x: C0.x + s * U.x, y: C0.y + s * U.y }, delta); p.x -= wx
    }
    const d = (s - s0) / K()
    set(marker, { transform: `translate(${tx(Math.min(t, TMAX))},${dy(d)})` })
    read.textContent = `${d.toFixed(0)} cm  ${(v / K()).toFixed(0)} cm/s`
    return p
  }
  const redraw = () => { drawGraph(); return render() }

  // ---- the first click on the cart makes it a dynamic object
  function start() {
    if (live) return
    live = true
    pulse.remove()
    show(mask, true)
    mask.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], 700).onfinish = () => show(mask, false)
    show(graph, true)
    show(tPulse, !surfaced)
    show(lPulse, surfaced && !lenTouched)
    runBtn.textContent = '↺ Run again'
    cart.setAttribute('aria-label', 'The car. Drag it along the track and let go, or use the arrow keys and Enter.')
    roll()
    say(explain())
  }
  function selectTrack() {
    const open = tMenu.getAttribute('visibility') !== 'visible'
    surfaced = true
    show(lPulse, live && !lenTouched)
    show(tPulse, false)
    show(tMask, open); show(tMenu, open)
    if (open) { say('The track is selected. Drag the slider to set its coefficient of friction μ.'); muHit.focus() }
  }
  const closeTrack = () => { show(tMask, false); show(tMenu, false) }
  // the slider's look for the current μ; the grit on the track thickens with it
  function showMu() {
    const x = SX0 + mu / MU_MAX * (SX1 - SX0)
    muText.textContent = `Friction μ = ${mu.toFixed(3)}`
    set(muFill, { x2: x }); set(muKnob, { cx: x })
    set(muHit, { 'aria-valuenow': mu, 'aria-valuetext': `mu = ${mu.toFixed(3)}` })
    set(rough, { opacity: mu ? 0.3 + 0.7 * mu / MU_MAX : 0 })
  }
  function setMu(m) {
    m = +clamp(Math.round(m / MU_STEP) * MU_STEP, 0, MU_MAX).toFixed(3)
    if (m === mu) return
    mu = m
    showMu()
    if (mode === 'scrub') endScrub()
    if (live && mode === 'rest') restartT = 0.45              // roll again once the slider settles
    if (mode === 'fly' || mode === 'gone') again = true
    stuck = false
    redraw()
    say(live ? explain() : 'Click the car to roll it down.')
  }
  function rest() {
    mode = 'rest'; s = s0; v = 0; t = 0; past = []; stuck = false
    redraw()
  }
  function roll() {
    rest()
    mode = 'roll'; restartT = 0; again = false
    record(true)
  }
  function launch() {
    const d = rot({ x: PV.x + U.x, y: PV.y + U.y }, delta)
    const e = rot({ x: C0.x + S_END * U.x, y: C0.y + S_END * U.y }, delta)
    // off the track: px, py is the point between the wheels; the table is a static surface it can land on
    fly = { px: e.x - wx, py: e.y, vx: v * (d.x - PV.x), vy: v * (d.y - PV.y), deg: delta * 180 / Math.PI, on: false, wait: 0 }
    mode = 'fly'
  }

  const runBtn = button(fig, '▷ Simulate', () => { if (!live) start(); else { roll(); say(explain()) } }, 'primary')
  button(fig, 'Reset', reset)

  // a printed number changed: the picture and the physics follow at once
  const changed = () => {
    geometry()
    if (mode === 'scrub') endScrub()
    if (live && mode === 'rest') restartT = 0.45             // roll again once the number settles
    if (mode === 'fly' || mode === 'gone') again = true
    redraw()
    say(live ? explain() : 'Click the car to roll it down.')
  }
  const hScrub = scrub(num, {
    min: H_MIN, max: H_MAX, step: 1, value: 20, label: 'Height of the raised end of the track, in centimetres',
    onChange: h => { hcm = h; changed() }
  })
  const lScrub = scrub(lnum, {
    min: 100, max: 180, step: 5, value: 180, label: 'Length of the track, in centimetres',
    onChange: l => {
      const t0 = shiftT
      len = l; lenTouched = true; show(lPulse, false)
      s0 += (180 - len) * LEN / 180 - t0                     // the car's start stays the same distance from the raised end
      if (mode === 'rest' || mode === 'held') s = s0
      changed()
      if (s < sMin()) { s = sMin(); redraw() }
    }
  })

  function reset() {
    live = false; surfaced = false; mode = 'rest'; s0 = 0; restartT = 0; mu = 0; plan = null; again = false
    hcm = 20; hScrub.set(20); len = 180; lScrub.set(180); lenTouched = false; show(lPulse, false)
    show(mask, false); show(graph, false)
    closeTrack(); show(tPulse, false); showMu()
    if (!pulse.isConnected) cart.insertBefore(pulse, mask.nextSibling)
    runBtn.textContent = '▷ Simulate'
    cart.setAttribute('aria-label', 'The car. Press Enter to let it roll.')
    geometry(); rest()
    say('This is the printed figure. Click the car. The orange 20 and 180 can be dragged.')
  }

  // ---- pointer and keyboard
  let grabbing = false
  drag(cart, ps, {
    start: () => {
      if (!live) { grabbing = false; start(); return }
      grabbing = true
      s0 = clamp(mode === 'fly' || mode === 'gone' ? s0 : s, sMin(), S_MAX)
      plan = null; rest()
      mode = 'held'; sGrab = s0
    },
    move: (p, p0) => {
      if (!grabbing) return
      const d = rot({ x: PV.x + U.x, y: PV.y + U.y }, delta)
      s0 = s = clamp(sGrab + (p.x - p0.x) * (d.x - PV.x) + (p.y - p0.y) * (d.y - PV.y), sMin(), S_MAX)
      redraw()
    },
    end: () => { if (grabbing) { grabbing = false; roll(); say(explain()) } },
    keys: dx => { if (!live || mode !== 'rest') return; s0 = clamp(s0 + dx * 12, sMin(), S_MAX); rest() }
  })
  cart.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (!live) start(); else { roll(); say(explain()) }
  })

  tHit.addEventListener('click', selectTrack)
  tHit.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectTrack() } })
  const muFrom = p => setMu((p.x - menuX - SX0) / (SX1 - SX0) * MU_MAX)
  drag(muHit, ps, { start: muFrom, move: muFrom, keys: (dx, dy, big) => setMu(mu + (dx - dy) * MU_STEP * big), label: 'Coefficient of friction of the track' })
  set(muHit, { role: 'slider', 'aria-valuemin': 0, 'aria-valuemax': MU_MAX, style: 'cursor:ew-resize;outline:none' })
  // the slider closes when anything else in the figure is touched
  st.svg.addEventListener('pointerdown', e => { if (!tMenu.contains(e.target) && e.target !== tHit) closeTrack() })

  let h0 = 20
  drag(lift, ps, {
    start: () => { h0 = hcm },
    move: (p, p0) => hScrub.set(h0 - (p.y - p0.y) / (LIFT * 180 / len), true)
  })
  lift.style.cursor = 'ns-resize'

  // scrubbing time: freeze the plan (the run so far and its forecast) and move along it
  function beginScrub() {
    if (mode === 'scrub') return
    if (mode === 'fly' || mode === 'gone') { plan = past.slice(); planFlat = false }
    else { const f = forecast(t, s, v); plan = past.concat(f.pts); planFlat = f.stuck }
    if (plan.length < 2) plan = [plan[0], plan[0]]
    mode = 'scrub'; restartT = 0
  }
  function scrubTo(tt) {
    t = clamp(tt, 0, plan[plan.length - 1].t)
    ;({ s, v } = at(plan, t))
    redraw()
  }
  function endScrub() {
    past = plan.filter(p => p.t < t)
    plan = null; mode = 'roll'; stuck = false
    record(true)
  }
  drag(marker, ps, {
    start: beginScrub,
    move: p => scrubTo((p.x - GX) / GW * TMAX),
    end: () => { endScrub(); say(IDLE) },
    keys: dx => { beginScrub(); scrubTo(t + dx * 0.05) }
  })

  loop(fig, dt => {
    if (restartT > 0 && (restartT -= dt) <= 0 && mode === 'rest') roll()
    if (mode === 'gone') {
      if ((goneT -= dt) <= 0) {
        rest(); cart.animate([{ opacity: 0 }, { opacity: 1 }], 350)
        if (again) { again = false; restartT = 0.45; say(explain()) } else say(IDLE)
      }
      return
    }
    if (mode === 'fly') {
      if (!fly.on) {                                        // falling
        fly.vy += G * K() * dt; fly.px += fly.vx * dt; fly.py += fly.vy * dt
        if (fly.vy > 0 && fly.py >= TABLE.y && fly.px > TABLE.x0 && fly.px < TABLE.x1) { fly.py = TABLE.y; fly.vy = 0; fly.on = true }
      } else {                                              // rolling on the table: it levels out; the slider's friction belongs to the track only
        fly.deg += (LEVEL - fly.deg) * Math.min(1, dt * 14)
        fly.px += fly.vx * dt
        if (fly.px > TABLE.x1 + 12) fly.on = false          // over the edge of the table
        else if (fly.vx < 2 && (fly.wait += dt) > 1) { mode = 'gone'; goneT = 0.2; render(); return }
      }
      const p = render()
      if (p.x > IW + 90 || p.y > IH + 90) { mode = 'gone'; goneT = 0.6; render() }
      return
    }
    if (mode !== 'roll') return
    const a = acc()
    if (a === 0 && !moving()) {                             // friction holds the cart where it is
      v = 0
      if (!stuck) { stuck = true; record(true); redraw(); say(explain()) }
      return
    }
    if (stuck) { stuck = false; say(explain()) }
    const step = v + a * dt < 0 ? v / -a : dt               // stop exactly when the speed reaches zero
    s += v * step + 0.5 * a * step * step
    v = Math.max(0, v + a * step)
    t += step
    if (s >= S_END) { s = S_END; record(true); drawGraph(); launch(); render(); return }
    record()
    redraw()
  })

  reset()
}
