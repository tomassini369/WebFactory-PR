/* Adapted from CodeXr UI · Upload Button v2, original src/lib/upload.js.
   Only the original visual cadence is reused here. The actual file transfer
   remains owned by WebFactory; this clock cannot report unconfirmed bytes. */

const PACE = 0.42
const PAUSES = 0.72
const LEGS = [
  [0.14, 420, 260],
  [0.28, 420, 220],
  [0.40, 360, 120],
  [0.55, 420, 380],
  [0.70, 360, 260],
  [1, 620, 0],
]

export class UploadPace {
  constructor(random = Math.random) {
    const jitter = (n, factor) => n * factor * (0.85 + random() * 0.3)
    let start = 0, from = 0
    this.legs = LEGS.map(([to, ms, pause]) => {
      const duration = jitter(ms, PACE)
      const end = start + duration
      const leg = {from, to, start, duration, end, after: end + jitter(pause, PAUSES)}
      start = leg.after
      from = to
      return leg
    })
    this.elapsed = 0
  }

  // Inverse of the original quadratic easing: advance only as far as the
  // reported transfer allows. A slower transfer simply extends the pauses.
  permittedTime(confirmed) {
    let allowed = 0
    for (const leg of this.legs) {
      if (confirmed >= leg.to) allowed = leg.after
      else {
        if (confirmed > leg.from) {
          const fraction = (confirmed - leg.from) / (leg.to - leg.from)
          allowed = leg.start + leg.duration * (1 - Math.sqrt(1 - fraction))
        }
        break
      }
    }
    return allowed
  }

  hasWork(confirmed) {
    return this.elapsed + 0.001 < this.permittedTime(confirmed)
  }

  advance(ms, confirmed) {
    const permitted = this.permittedTime(confirmed)
    this.elapsed = Math.min(permitted, this.elapsed + ms)
    if (this.elapsed === permitted) return confirmed
    for (const leg of this.legs) {
      if (this.elapsed <= leg.after) {
        const t = Math.min(1, Math.max(0, (this.elapsed - leg.start) / leg.duration))
        return Math.min(confirmed, leg.from + (leg.to - leg.from) * (1 - Math.pow(1 - t, 2)))
      }
    }
    return confirmed
  }
}
