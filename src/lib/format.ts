// Human-friendly numbers for the info cards.

const nf = (digits: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 })

/** Round to n significant figures, as a number. */
export function sig(x: number, n = 3): number {
  if (x === 0 || !Number.isFinite(x)) return x
  const p = Math.pow(10, n - Math.ceil(Math.log10(Math.abs(x))))
  return Math.round(x * p) / p
}

/** A length on the map: "3.5 mm", "1.27 cm", "150 m", "4.5 km". */
export function formatModelLength(m: number): string {
  const a = Math.abs(m)
  if (a < 0.01) return `${nf(1).format(sig(m * 1000, 2))} mm`
  if (a < 1) return `${nf(2).format(sig(m * 100, 3))} cm`
  if (a < 1000) return `${nf(2).format(sig(m, 3))} m`
  return `${nf(1).format(sig(m / 1000, 3))} km`
}

/** A real distance in km: "12,742 km", "149.6 million km", "4.5 billion km". */
export function formatRealKm(km: number): string {
  const a = Math.abs(km)
  if (a >= 1e12) return `${nf(1).format(sig(km / 1e12, 3))} trillion km`
  if (a >= 1e9) return `${nf(2).format(sig(km / 1e9, 3))} billion km`
  if (a >= 1e6) return `${nf(1).format(sig(km / 1e6, 4))} million km`
  return `${nf(0).format(Math.round(km))} km`
}

/** A duration: "45 s", "8 min 20 s", "4 h 10 min", "3 days", "4.2 years". */
export function formatDuration(seconds: number): string {
  const s = Math.round(seconds)
  if (s < 60) return `${s} s`
  if (s < 3600) {
    const m = Math.floor(s / 60)
    const r = s % 60
    return r ? `${m} min ${r} s` : `${m} min`
  }
  if (s < 86400) {
    const h = Math.floor(s / 3600)
    const m = Math.round((s % 3600) / 60)
    return m ? `${h} h ${m} min` : `${h} h`
  }
  const days = seconds / 86400
  if (days < 365.25 * 2) return `${nf(0).format(Math.round(days))} days`
  return `${nf(1).format(sig(days / 365.25, 3))} years`
}

/** A walking time in plain words: "a few seconds", "a 2-minute walk", "about an hour's walk". */
export function formatWalk(seconds: number): string {
  if (seconds < 20) return 'a few steps'
  if (seconds < 90) return 'under a minute on foot'
  const min = Math.round(seconds / 60)
  if (min < 60) return `a ${min}-minute walk`
  const h = seconds / 3600
  if (h < 1.25) return "about an hour's walk"
  return `about a ${nf(1).format(sig(h, 2))}-hour walk`
}

/** A speed on the map: "1.8 mm a minute", "2.6 m a day". */
export function formatModelSpeed(mPerS: number): { perMinute: string; perDay: string } {
  return {
    perMinute: `${formatModelLength(mPerS * 60)} a minute`,
    perDay: `${formatModelLength(mPerS * 86400)} a day`,
  }
}
