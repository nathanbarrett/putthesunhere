// Positions of the optional objects (spacecraft, dwarf planets, comets, interstellar visitors)
// from the JPL Horizons tables in public/ephem/, written by scripts/fetch-ephemerides.mjs.
// Each table is heliocentric position and velocity on the J2000 ecliptic at thinned-out times;
// between them, cubic Hermite interpolation reproduces JPL's own positions to about 1,500 km.

import { AU_KM } from './scale'

export type EphemTable = {
  /** Sample times, Julian dates (TDB). */
  t: number[]
  /** Positions, AU: x, y, z per sample. */
  p: number[]
  /** Velocities, AU per day: x, y, z per sample. */
  v: number[]
}

export type Vec3 = { x: number; y: number; z: number }

/** A table's sample, or null outside the time it covers. */
export type StateVector = { posKm: Vec3; velKmS: Vec3 }

const JD_UNIX_EPOCH = 2_440_587.5

export function julianDate(ms: number): number {
  return ms / 86_400_000 + JD_UNIX_EPOCH
}

export function dateOfJulian(jd: number): Date {
  return new Date((jd - JD_UNIX_EPOCH) * 86_400_000)
}

/** The time a table covers, as ms since epoch. */
export function tableSpan(table: EphemTable): [number, number] {
  return [dateOfJulian(table.t[0]).getTime(), dateOfJulian(table.t[table.t.length - 1]).getTime()]
}

/** Index i with t[i] <= jd < t[i + 1]. */
function bracket(t: number[], jd: number): number {
  let lo = 0
  let hi = t.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (t[mid] <= jd) lo = mid
    else hi = mid
  }
  return lo
}

/** Position (km) and velocity (km/s) at a moment, or null outside the table's span. */
export function sampleTable(table: EphemTable, ms: number): StateVector | null {
  const jd = julianDate(ms)
  const { t, p, v } = table
  if (jd < t[0] || jd > t[t.length - 1]) return null
  const i = Math.min(bracket(t, jd), t.length - 2)
  const h = t[i + 1] - t[i]
  const s = (jd - t[i]) / h
  const s2 = s * s
  const s3 = s2 * s
  // Hermite basis and its derivative (per unit s).
  const h00 = 2 * s3 - 3 * s2 + 1
  const h10 = s3 - 2 * s2 + s
  const h01 = -2 * s3 + 3 * s2
  const h11 = s3 - s2
  const d00 = 6 * s2 - 6 * s
  const d10 = 3 * s2 - 4 * s + 1
  const d01 = -6 * s2 + 6 * s
  const d11 = 3 * s2 - 2 * s
  const pos = [0, 0, 0]
  const vel = [0, 0, 0]
  for (let k = 0; k < 3; k++) {
    const p0 = p[i * 3 + k]
    const p1 = p[(i + 1) * 3 + k]
    const m0 = v[i * 3 + k] * h
    const m1 = v[(i + 1) * 3 + k] * h
    pos[k] = h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1
    vel[k] = (d00 * p0 + d10 * m0 + d01 * p1 + d11 * m1) / h // AU per day
  }
  const kmS = AU_KM / 86_400
  return {
    posKm: { x: pos[0] * AU_KM, y: pos[1] * AU_KM, z: pos[2] * AU_KM },
    velKmS: { x: vel[0] * kmS, y: vel[1] * kmS, z: vel[2] * kmS },
  }
}

/** Every sample position up to (and including the interpolated point at) `ms`, in km. */
export function pathKm(table: EphemTable, fromMs: number, toMs: number): Vec3[] {
  const out: Vec3[] = []
  const a = julianDate(fromMs)
  const b = julianDate(toMs)
  const first = sampleTable(table, Math.max(fromMs, tableSpan(table)[0]))
  if (first) out.push(first.posKm)
  for (let i = 0; i < table.t.length; i++) {
    if (table.t[i] <= a || table.t[i] >= b) continue
    // Fill long gaps between samples so curves stay smooth on screen.
    const prev = i > 0 ? table.t[i - 1] : table.t[i]
    const gapStart = Math.max(prev, a)
    const steps = Math.min(8, Math.ceil((table.t[i] - gapStart) / 30))
    for (let k = 1; k < steps; k++) {
      const jd = gapStart + ((table.t[i] - gapStart) * k) / steps
      const sv = sampleTable(table, dateOfJulian(jd).getTime())
      if (sv) out.push(sv.posKm)
    }
    out.push({ x: table.p[i * 3] * AU_KM, y: table.p[i * 3 + 1] * AU_KM, z: table.p[i * 3 + 2] * AU_KM })
  }
  const last = sampleTable(table, Math.min(toMs, tableSpan(table)[1]))
  if (last) out.push(last.posKm)
  return out
}

const cache = new Map<string, Promise<EphemTable>>()

/** Load a table from public/ephem/, once. */
export function loadTable(id: string): Promise<EphemTable> {
  let p = cache.get(id)
  if (!p) {
    p = fetch(`/ephem/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`No positions for ${id}`)
      return r.json() as Promise<EphemTable>
    })
    p.catch(() => cache.delete(id))
    cache.set(id, p)
  }
  return p
}

// ---- Orbit outlines from orbital elements ---------------------------------------------

export type Elements = {
  e: number
  qAu: number
  iDeg: number
  nodeDeg: number
  periDeg: number
}

/**
 * A closed orbit traced from its osculating elements, in km on the J2000 ecliptic. Only for
 * bound orbits (e < 1); the points are spaced evenly in angle, so the far end stays smooth.
 */
export function ellipseKm(el: Elements, samples = 360): Vec3[] {
  const D = Math.PI / 180
  const [O, i, w] = [el.nodeDeg * D, el.iDeg * D, el.periDeg * D]
  const p = el.qAu * (1 + el.e) * AU_KM
  const out: Vec3[] = []
  for (let k = 0; k <= samples; k++) {
    const nu = (k / samples) * Math.PI * 2
    const r = p / (1 + el.e * Math.cos(nu))
    const u = w + nu
    out.push({
      x: r * (Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.sin(u) * Math.cos(i)),
      y: r * (Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.sin(u) * Math.cos(i)),
      z: r * Math.sin(u) * Math.sin(i),
    })
  }
  return out
}
