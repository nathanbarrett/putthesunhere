// Where each body really is, from astronomy-engine, as meters on the model's flat plane.
// See geo.ts for how the plane is laid on the ground (+x east, +y north).
//
// Bodies above or below the ecliptic are folded down onto it in their own direction, keeping
// their true distance from the Sun (foldToPlane), so every distance on the map is real.

import { GeoMoon, HelioVector, RotateVector, Rotation_EQJ_ECL, type Vector } from 'astronomy-engine'
import { BODIES, type Body, type BodyId } from '../data/bodies'
import { AU_KM, kmToModelMeters } from './scale'

import type { PlanePoint } from './geo'
export type { PlanePoint }

const EQJ_TO_ECL = Rotation_EQJ_ECL()

function toEcliptic(v: Vector) {
  return RotateVector(EQJ_TO_ECL, v)
}

/**
 * A point in space (any unit) laid flat onto the ecliptic plane: same direction around the Sun,
 * same distance from it. Voyager 1, 35° above the plane, lands at its real 170-odd AU.
 */
export function foldToPlane(x: number, y: number, z: number): PlanePoint {
  const flat = Math.hypot(x, y)
  const full = Math.hypot(x, y, z)
  if (flat < full * 1e-9) return { x: full, y: 0 }
  return { x: (x * full) / flat, y: (y * full) / flat }
}

/** Heliocentric position on the ecliptic plane, in real km. */
export function helioKm(body: Body, date: Date): PlanePoint & { z: number } {
  if (!body.astro) return { x: 0, y: 0, z: 0 }
  const v = toEcliptic(HelioVector(body.astro, date))
  return { x: v.x * AU_KM, y: v.y * AU_KM, z: v.z * AU_KM }
}

/** The Moon's position relative to Earth, in real km. */
export function moonFromEarthKm(date: Date): PlanePoint & { z: number } {
  const v = toEcliptic(GeoMoon(date))
  return { x: v.x * AU_KM, y: v.y * AU_KM, z: v.z * AU_KM }
}

export type Positions = Record<BodyId, PlanePoint> & {
  /** Real distance from the Sun in km, for each body (the Moon's is via Earth). */
  distanceKm: Record<BodyId, number>
  /** Center-to-center distance before projecting the orbit onto the map. */
  moonDistanceKm: number
  /** The Moon relative to Earth, model meters. */
  moonOffset: PlanePoint
}

/** Every body's position on the map in model meters from the Sun, at a moment in time. */
export function positionsAt(date: Date): Positions {
  const pos = { distanceKm: {} } as Positions
  for (const b of BODIES) {
    if (b.id === 'moon') continue
    const km = helioKm(b, date)
    const f = foldToPlane(km.x, km.y, km.z)
    pos[b.id] = { x: kmToModelMeters(f.x), y: kmToModelMeters(f.y) }
    pos.distanceKm[b.id] = Math.hypot(km.x, km.y, km.z)
  }
  const m = moonFromEarthKm(date)
  pos.moonDistanceKm = Math.hypot(m.x, m.y, m.z)
  const mf = foldToPlane(m.x, m.y, m.z)
  pos.moonOffset = { x: kmToModelMeters(mf.x), y: kmToModelMeters(mf.y) }
  pos.moon = { x: pos.earth.x + pos.moonOffset.x, y: pos.earth.y + pos.moonOffset.y }
  const e = helioKm(BODIES.find((b) => b.id === 'earth')!, date)
  pos.distanceKm.moon = Math.hypot(e.x + m.x, e.y + m.y, e.z + m.z)
  pos.distanceKm.sun = 0
  pos.sun = { x: 0, y: 0 }
  return pos
}

/**
 * One full orbit of a body, sampled from `date` forward through one period, in model meters.
 * The first point is where the body is at `date`, so it always sits on its ring.
 */
export function orbitPath(body: Body, date: Date, samples = 256): PlanePoint[] {
  const out: PlanePoint[] = []
  const periodMs = body.periodDays * 86_400_000
  for (let i = 0; i <= samples; i++) {
    const t = new Date(date.getTime() + (periodMs * i) / samples)
    const km = helioKm(body, t)
    const f = foldToPlane(km.x, km.y, km.z)
    out.push({ x: kmToModelMeters(f.x), y: kmToModelMeters(f.y) })
  }
  return out
}
