/* Animated numbers.

   Every moving part of the button is a Value. A Value either follows a spring towards its
   target (so a change of plan mid-way stays smooth and things can wobble) or plays a tween
   with a fixed length (for steps that have to line up in time). */

export const ease = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
}

export class Value {
  constructor(v, stiffness = 170, damping = 26) {
    this.v = v
    this.vel = 0
    this.target = v
    this.k = stiffness
    this.c = damping
    this.tw = null
  }

  /** Jumps straight to v. */
  set(v) {
    this.v = v
    this.target = v
    this.vel = 0
    this.tw = null
    return this
  }

  /** Springs towards `to`. A stiffer spring is faster; less damping lets it overshoot. */
  spring(to, stiffness = this.k, damping = this.c) {
    this.target = to
    this.k = stiffness
    this.c = damping
    this.tw = null
    return this
  }

  /** Gives it a push, in units per second. */
  kick(velocity) {
    this.vel += velocity
    return this
  }

  /** Moves to `to` in `ms` milliseconds, after waiting `delay`. */
  tween(to, ms, fn = ease.inOut, delay = 0) {
    this.tw = { from: null, to, ms: Math.max(ms, 1), fn, wait: delay, t: 0 }
    this.target = to
    return this
  }

  step(dt) {
    const tw = this.tw
    if (tw) {
      if (tw.wait > 0) {
        tw.wait -= dt * 1000
        return
      }
      if (tw.from === null) tw.from = this.v
      tw.t += dt * 1000
      const p = Math.min(tw.t / tw.ms, 1)
      const before = this.v
      this.v = tw.from + (tw.to - tw.from) * tw.fn(p)
      this.vel = (this.v - before) / dt
      if (p >= 1) {
        this.tw = null
        this.vel = 0
      }
      return
    }
    const a = -this.k * (this.v - this.target) - this.c * this.vel
    this.vel += a * dt
    this.v += this.vel * dt
  }
}
