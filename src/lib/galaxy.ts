// Galaxy mode: a procedural Milky Way (stars, glowing gas, dark dust) built from the arm model in
// data/galaxy.ts, and the way it is laid over the round Earth.
//
// The galaxy is worked out flat, in light-years around its center: x points at the Sun, and
// angles run counterclockwise seen from the galaxy's north, which is the side the solar
// system's north faces too. It is then wrapped onto the globe around the point where the
// center lands: every point keeps its true distance from the center, along the ground, and its
// direction. So the galaxy bends over the planet; rings far from the center come out a little
// short (9% at the rim), which is the price of fitting a flat disk on a ball.

import { ARMS, BAR, LANDMARKS, LOCAL_ARM, SUN_KPC, CENTER_ECLIPTIC_LON_DEG, type Landmark } from '../data/galaxy'
import { MILKY_WAY } from '../data/bodies'
import { GLOBE_RADIUS_M, destination, normalizeDeg, sphereBearing, type LngLat } from './geo'
import { kmToGalaxyMeters, lyToGalaxyMeters } from './scale'
import { BODY_BY_ID } from '../data/bodies'

const D = Math.PI / 180

/** Light-years per model kpc: the arm model is in kpc with the Sun 8.15 kpc out, scaled to NASA's 26,000 ly. */
export const LY_PER_KPC = MILKY_WAY.sunFromCenterLy / SUN_KPC

/** A flat point around the galaxy's center, in light-years. */
export type GalaxyPoint = { x: number; y: number }

/** Where something at galactic longitude `l` (degrees) and `distanceLy` from the Sun sits, folded flat. */
export function fromSun(l: number, distanceLy: number): GalaxyPoint {
  return { x: MILKY_WAY.sunFromCenterLy - distanceLy * Math.cos(l * D), y: -distanceLy * Math.sin(l * D) }
}

/** A point on an arm, `kpc` from the center. */
export function armPoint(arm: { atSun: number; pitchDeg: number }, kpc: number): GalaxyPoint {
  const phi = Math.log(kpc / arm.atSun) / Math.tan(arm.pitchDeg * D)
  return { x: kpc * LY_PER_KPC * Math.cos(phi), y: kpc * LY_PER_KPC * Math.sin(phi) }
}

/** The solar system out to Neptune in galaxy mode: a cookie this many meters across. */
export const COOKIE_M = kmToGalaxyMeters(2 * BODY_BY_ID.neptune.meanDistanceKm)

/** How many solar-system cookies, edge to edge, would reach something `ly` away, rounded for reading. */
export function cookiesAway(ly: number): string {
  const n = lyToGalaxyMeters(ly) / COOKIE_M
  const step = n < 1000 ? 10 : n < 10_000 ? 50 : Math.pow(10, Math.floor(Math.log10(n)) - 1)
  return (Math.round(n / step) * step).toLocaleString('en-US')
}

// ---- Placing it on the Earth ----------------------------------------------------------------

/** Compass bearing from the Sun to the galaxy's center, with the system turned `rotationDeg`. */
export function centerBearing(rotationDeg: number): number {
  return normalizeDeg(90 - CENTER_ECLIPTIC_LON_DEG + rotationDeg)
}

/** How the flat galaxy is wrapped onto the globe for a Sun at `sun`. */
export type Placement = {
  sun: LngLat
  center: LngLat
  /** Bearing from the center back to the Sun, degrees. */
  toSun: number
}

export function placeGalaxy(sun: LngLat, rotationDeg: number): Placement {
  const center = destination(sun, centerBearing(rotationDeg), lyToGalaxyMeters(MILKY_WAY.sunFromCenterLy))
  return { sun, center, toSun: sphereBearing(center, sun) }
}

/** Where a flat galaxy point lands on the Earth. */
export function galaxyToLngLat(pl: Placement, p: GalaxyPoint): LngLat {
  const r = Math.hypot(p.x, p.y)
  if (r === 0) return pl.center
  return destination(pl.center, pl.toSun - Math.atan2(p.y, p.x) / D, lyToGalaxyMeters(r))
}

/** Where a landmark lands on the Earth, or null if it is too far to fit on the planet. */
export function landmarkLngLat(pl: Placement, lm: Landmark): LngLat | null {
  if (lm.offEarth) return null
  if (lm.id === 'sgr-a') return pl.center
  return galaxyToLngLat(pl, fromSun(lm.l, lm.distanceLy))
}

/** The arms' label points, flat. */
export function armLabels(): { id: string; name: string; at: GalaxyPoint }[] {
  return [
    ...ARMS.map((a) => ({ id: a.id, name: a.name, at: armPoint(a, a.labelKpc) })),
    { id: LOCAL_ARM.id, name: LOCAL_ARM.name, at: armPoint(LOCAL_ARM, LOCAL_ARM.atSun * Math.exp(-12 * D * Math.tan(LOCAL_ARM.pitchDeg * D))) },
  ]
}

// ---- The particles ------------------------------------------------------------------------

/**
 * One kind of particle: positions flat around the center (ly), height above the galaxy's plane
 * (ly), size (screen pixels for stars, a radius in ly for gas and dust), color and opacity.
 */
export type Particles = {
  count: number
  x: Float32Array
  y: Float32Array
  z: Float32Array
  size: Float32Array
  rgba: Float32Array
}

export type GalaxyModel = {
  /** Soft glows: the disk's haze, the bulge, and the arms' blue light. Drawn first, additive. */
  glow: Particles
  /** Dark dust lanes along the inner edges of the arms. Drawn over the glow. */
  dust: Particles
  /** Stars, drawn as points of light. */
  stars: Particles
  /** Pink clumps of glowing hydrogen where stars are being born. */
  knots: Particles
}

class Builder {
  private n = 0
  private x: number[] = []
  private y: number[] = []
  private z: number[] = []
  private s: number[] = []
  private c: number[] = []
  add(x: number, y: number, z: number, size: number, r: number, g: number, b: number, a: number) {
    this.x.push(x)
    this.y.push(y)
    this.z.push(z)
    this.s.push(size)
    this.c.push(r, g, b, a)
    this.n++
  }
  done(): Particles {
    return {
      count: this.n,
      x: new Float32Array(this.x),
      y: new Float32Array(this.y),
      z: new Float32Array(this.z),
      size: new Float32Array(this.s),
      rgba: new Float32Array(this.c),
    }
  }
}

/** A small seeded random generator (mulberry32), so the galaxy looks the same on every visit. */
function rng(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const gauss = () => {
    const u = Math.max(next(), 1e-9)
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next())
  }
  return { next, gauss }
}

/** Build the galaxy. `detail` scales the particle counts (1 on desktop, about half on phones). */
export function buildGalaxy(detail = 1): GalaxyModel {
  const { next, gauss } = rng(20261208)
  const K = LY_PER_KPC
  const n = (count: number) => Math.round(count * detail)
  const glow = new Builder()
  const dust = new Builder()
  const stars = new Builder()
  const knots = new Builder()
  const RMAX = 15.5

  // Pick a point near an arm: along it (denser inward), spread across it.
  const onArm = (arm: { atSun: number; pitchDeg: number }, from: number, to: number, spread: number) => {
    const tan = Math.tan(arm.pitchDeg * D)
    // Uniform in angle along the spiral: since the arm's length per turn grows with radius, the
    // stars thin out toward the rim on their own. A gentle extra falloff keeps the rim faint.
    let kpc: number
    do {
      const phiFrom = Math.log(from / arm.atSun) / tan
      const phiTo = Math.log(to / arm.atSun) / tan
      kpc = arm.atSun * Math.exp((phiFrom + (phiTo - phiFrom) * next()) * tan)
    } while (next() > Math.exp(-(kpc - from) / 6.5))
    const phi = Math.log(kpc / arm.atSun) / tan
    const w = spread * (0.7 + kpc / 10)
    const r = kpc + gauss() * w
    const a = phi + (gauss() * w * 0.6) / kpc
    return { x: r * K * Math.cos(a), y: r * K * Math.sin(a), kpc, phi }
  }

  // Young blue-white stars and blue haze along the four arms. Real arms are patchy: most of
  // their stars sit in clouds and clusters strung along them, with a thinner spread between.
  for (const arm of ARMS) {
    for (let i = 0; i < n(9_000 * arm.weight); i++) {
      const p = onArm(arm, arm.fromKpc, arm.toKpc, 0.3)
      const hot = next()
      stars.add(p.x, p.y, gauss() * 250, 0.8 + next() * 1.1, 0.72 + hot * 0.2, 0.82 + hot * 0.12, 1, 0.15 + next() * 0.35)
    }
    for (let c = 0; c < n(260 * arm.weight); c++) {
      const p = onArm(arm, arm.fromKpc, arm.toKpc, 0.26)
      const size = (0.06 + next() * next() * 0.35) * K
      const members = Math.round(20 + next() * next() * 160)
      for (let i = 0; i < members; i++) {
        const hot = next()
        stars.add(p.x + gauss() * size, p.y + gauss() * size, gauss() * 200, 0.8 + next() * 1.2, 0.72 + hot * 0.2, 0.82 + hot * 0.12, 1, 0.15 + next() * 0.4)
      }
      if (next() < 0.6) glow.add(p.x, p.y, 0, size * 2.2 + 0.1 * K, 0.5, 0.64, 1, 0.05)
    }
    for (let i = 0; i < n(1100 * arm.weight); i++) {
      const p = onArm(arm, arm.fromKpc, arm.toKpc, 0.34)
      glow.add(p.x, p.y, gauss() * 150, (0.35 + next() * 0.5) * K, 0.42, 0.56, 1, 0.035)
    }
    for (let i = 0; i < n(500 * arm.weight); i++) {
      const p = onArm(arm, arm.fromKpc, Math.min(arm.toKpc, 13), 0.16)
      knots.add(p.x, p.y, gauss() * 80, (0.05 + next() * 0.12) * K, 1, 0.38, 0.6, 0.3 + next() * 0.3)
    }
    // Dust lanes hug the inner (concave) edge of the major arms.
    if (arm.major) {
      for (let i = 0; i < n(2600); i++) {
        const p = onArm(arm, arm.fromKpc, 13, 0.12)
        const r = Math.hypot(p.x, p.y) - (0.32 + 0.02 * p.kpc) * K
        const a = Math.atan2(p.y, p.x)
        dust.add(r * Math.cos(a), r * Math.sin(a), gauss() * 60, (0.14 + next() * 0.24) * K, 0.03, 0.02, 0.014, 0.16 * Math.min(1, (p.kpc - arm.fromKpc) / 1.5))
      }
    }
  }

  // The Orion Spur, the Sun's own short arm.
  {
    const tan = Math.tan(LOCAL_ARM.pitchDeg * D)
    for (let i = 0; i < n(5000); i++) {
      const phi = (LOCAL_ARM.fromDeg + (LOCAL_ARM.toDeg - LOCAL_ARM.fromDeg) * next()) * D
      const kpc = LOCAL_ARM.atSun * Math.exp(phi * tan) + gauss() * 0.18
      const a = phi + (gauss() * 0.1) / kpc
      const hot = next()
      stars.add(kpc * K * Math.cos(a), kpc * K * Math.sin(a), gauss() * 250, 0.9 + next(), 0.75 + hot * 0.2, 0.85, 1, 0.3 + next() * 0.4)
      if (i % 10 === 0) glow.add(kpc * K * Math.cos(a), kpc * K * Math.sin(a), 0, (0.25 + next() * 0.3) * K, 0.45, 0.6, 1, 0.05)
    }
  }

  // The old disk: yellowish stars everywhere, thinning out exponentially with radius.
  for (let i = 0; i < n(70_000); i++) {
    const r = Math.min(-3 * Math.log(Math.max(next(), 1e-6)) + 1.2 * next(), RMAX)
    const a = next() * Math.PI * 2
    const warm = next()
    stars.add(r * K * Math.cos(a), r * K * Math.sin(a), gauss() * 330, 0.7 + next() * 0.9, 1, 0.86 + warm * 0.1, 0.68 + warm * 0.2, 0.12 + next() * 0.3)
  }
  for (let i = 0; i < n(1400); i++) {
    const r = Math.min(-3.2 * Math.log(Math.max(next(), 1e-6)) + 0.5, RMAX)
    const a = next() * Math.PI * 2
    glow.add(r * K * Math.cos(a), r * K * Math.sin(a), 0, (1.1 + next() * 1.5) * K, 1, 0.8, 0.6, 0.03)
  }

  // The bar and the bulge: old orange stars crowded in the middle, tilted 27° from the line to
  // the Sun with the near end on the side of positive galactic longitude.
  const barA = -BAR.angleDeg * D
  const along = (u: number, v: number) => ({ x: (u * Math.cos(barA) - v * Math.sin(barA)) * K, y: (u * Math.sin(barA) + v * Math.cos(barA)) * K })
  for (let i = 0; i < n(22_000); i++) {
    const bulge = next() < 0.45
    const p = bulge ? along(gauss() * 0.75, gauss() * 0.75) : along(gauss() * BAR.halfLengthKpc * 0.42, gauss() * 0.55)
    const t = next()
    stars.add(p.x, p.y, gauss() * (bulge ? 1600 : 700), 0.8 + next() * 1.1, 1, 0.78 + t * 0.12, 0.5 + t * 0.15, 0.15 + next() * 0.3)
  }
  for (let i = 0; i < n(120); i++) {
    const p = next() < 0.5 ? along(gauss() * 0.5, gauss() * 0.5) : along(gauss() * BAR.halfLengthKpc * 0.4, gauss() * 0.4)
    glow.add(p.x, p.y, gauss() * 600, (0.6 + next() * 1.2) * K, 1, 0.78, 0.5, 0.06)
  }
  // Dust lanes along the leading edges of the bar.
  for (let i = 0; i < n(500); i++) {
    const side = next() < 0.5 ? 1 : -1
    const u = (next() * 2 - 1) * BAR.halfLengthKpc * 0.8
    const p = along(u, side * (0.5 + 0.1 * Math.abs(u)) + gauss() * 0.15)
    dust.add(p.x, p.y, 0, (0.15 + next() * 0.2) * K, 0.03, 0.02, 0.015, 0.07)
  }

  // The Magellanic Clouds, far outside the disk.
  for (const lm of LANDMARKS) {
    if (!lm.cloudLy) continue
    const c = fromSun(lm.l, lm.distanceLy)
    const count = n(lm.cloudLy * 0.9)
    for (let i = 0; i < count; i++) {
      const r = lm.cloudLy * 0.45
      const t = next()
      stars.add(c.x + gauss() * r, c.y + gauss() * r * 0.6, gauss() * 300, 0.8 + next() * 1.1, 0.8 + t * 0.2, 0.86, 1, 0.3 + next() * 0.4)
    }
    for (let i = 0; i < Math.max(8, n(lm.cloudLy / 120)); i++) {
      glow.add(c.x + gauss() * lm.cloudLy * 0.35, c.y + gauss() * lm.cloudLy * 0.22, 0, lm.cloudLy * (0.25 + next() * 0.3), 0.6, 0.7, 1, 0.07)
    }
  }

  return { glow: glow.done(), dust: dust.done(), stars: stars.done(), knots: knots.done() }
}

/** The Earth's radius the globe is drawn with, re-exported for the layer. */
export { GLOBE_RADIUS_M }
