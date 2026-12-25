/* The pill's outline.

   The pill and the blob that carries the file are each written as a signed distance field (a
   function that is negative inside the shape and positive outside), and the two are joined with
   a smooth minimum. Where they meet, the edge flows from one into the other like a liquid.

   Each outline is then traced column by column: for every x, the top and bottom edge are found
   by bisection. Every shape here is cut by a vertical line in one piece, so that is enough. */

/** A rectangle with rounded corners, centred on (cx, cy), with half-sizes hw and hh. */
export function roundBox(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r
  const qy = Math.abs(y - cy) - hh + r
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

/** Joins two shapes. k is how far the joint reaches: 0 is a hard corner. */
export function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/** Keeps only what is inside both shapes, with the new corners rounded by r. */
export function roundCut(a, b, r) {
  const u = Math.max(r + a, 0)
  const v = Math.max(r + b, 0)
  return Math.min(-r, Math.max(a, b)) + Math.hypot(u, v)
}

/**
 * The field of the whole button: the pill (a stadium of pw × ph centred on cx, cy) joined with
 * the blob (a rounded box centred on bx, by with half-sizes bw, bh and corner br) with reach bk.
 */
export function makeField(s) {
  const hw = s.pw / 2
  const hh = s.ph / 2
  const r = Math.min(hw, hh)
  const blob = s.bw > 0.4 && s.bh > 0.4
  const br = Math.max(0, Math.min(s.br, s.bw, s.bh))
  return (x, y) => {
    const d = roundBox(x, y, s.cx, s.cy, hw, hh, r)
    return blob ? smin(d, roundBox(x, y, s.bx, s.by, s.bw, s.bh, br), s.bk) : d
  }
}

const f2 = (n) => Math.round(n * 100) / 100

/**
 * The outline where field f equals `level`, as an SVG path. (xi, yi) must be inside it.
 * Columns are spaced closer together near the two ends, where the edge turns fastest.
 */
export function trace(f, level, xi, yi, columns = 120) {
  const g = (x, y) => f(x, y) - level
  if (!(g(xi, yi) < 0)) return ''

  const across = (dir) => {
    let a = xi
    let b = xi + dir * 700
    for (let i = 0; i < 24; i++) {
      const m = (a + b) / 2
      if (g(m, yi) < 0) a = m
      else b = m
    }
    return (a + b) / 2
  }
  const upDown = (x, dir) => {
    let a = yi
    let b = yi + dir * 420
    for (let i = 0; i < 18; i++) {
      const m = (a + b) / 2
      if (g(x, m) < 0) a = m
      else b = m
    }
    return (a + b) / 2
  }

  const left = across(-1)
  const right = across(1)
  const tops = []
  const bottoms = []
  for (let i = 1; i < columns; i++) {
    const x = left + ((right - left) * (1 - Math.cos((Math.PI * i) / columns))) / 2
    if (!(g(x, yi) < 0)) continue
    tops.push(`L${f2(x)} ${f2(upDown(x, -1))}`)
    bottoms.push(`L${f2(x)} ${f2(upDown(x, 1))}`)
  }
  return `M${f2(left)} ${f2(yi)}${tops.join('')}L${f2(right)} ${f2(yi)}${bottoms.reverse().join('')}Z`
}
