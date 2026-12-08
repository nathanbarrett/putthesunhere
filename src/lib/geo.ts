// Placing things on the map around the Sun.
//
// The model's plane is the plane of Earth's orbit (the ecliptic), laid flat on the ground:
// +x (toward the March equinox) points east, +y (90° of ecliptic longitude) points north,
// and ecliptic north is straight up. Seen from above, planets orbit counterclockwise, as
// they really do seen from the north.

export type LngLat = { lng: number; lat: number }

/** WGS84 equatorial radius in meters, the sphere web maps project from. */
export const EARTH_RADIUS_M = 6_378_137

const DEG = Math.PI / 180

/**
 * The point `east` and `north` meters away from `origin`, on a local flat plane.
 * Accurate to well under a meter across the ~6 km the solar system covers.
 */
export function offsetLngLat(origin: LngLat, east: number, north: number): LngLat {
  const dLat = north / EARTH_RADIUS_M
  const dLng = east / (EARTH_RADIUS_M * Math.cos(origin.lat * DEG))
  return { lng: origin.lng + dLng / DEG, lat: origin.lat + dLat / DEG }
}

/** A point on the model's plane, in meters: x east, y north before any rotation. */
export type PlanePoint = { x: number; y: number }

/** Normalize an angle to [0, 360). */
export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360
}

/** Turn a point on the plane clockwise (seen from above) by `deg` around the Sun. */
export function rotatePlane(p: PlanePoint, deg: number): PlanePoint {
  if (!deg) return p
  const t = deg * DEG
  const c = Math.cos(t)
  const s = Math.sin(t)
  return { x: p.x * c + p.y * s, y: -p.x * s + p.y * c }
}

/** Where a point on the model's plane lands on the map, with the system turned `rotationDeg` clockwise. */
export function planeToLngLat(sun: LngLat, p: PlanePoint, rotationDeg: number): LngLat {
  const r = rotatePlane(p, rotationDeg)
  return offsetLngLat(sun, r.x, r.y)
}

/** Compass bearing of a plane point from the Sun, in degrees clockwise from north. */
export function bearingOf(p: PlanePoint): number {
  return normalizeDeg(Math.atan2(p.x, p.y) / DEG)
}

/** The rotation that makes `body` (an unrotated plane point) point from the Sun toward `target`. */
export function rotationToward(sun: LngLat, body: PlanePoint, target: LngLat): number {
  const m = metersBetween(sun, target)
  return normalizeDeg(bearingOf({ x: m.east, y: m.north }) - bearingOf(body))
}

/** Meters east and north from `origin` to `p`, the inverse of offsetLngLat. */
export function metersBetween(origin: LngLat, p: LngLat): { east: number; north: number } {
  return {
    east: (p.lng - origin.lng) * DEG * EARTH_RADIUS_M * Math.cos(origin.lat * DEG),
    north: (p.lat - origin.lat) * DEG * EARTH_RADIUS_M,
  }
}

/** Ground meters covered by one CSS pixel at a latitude and zoom (512 px tiles). */
export function metersPerPixel(lat: number, zoom: number): number {
  return (2 * Math.PI * EARTH_RADIUS_M * Math.cos(lat * DEG)) / (512 * Math.pow(2, zoom))
}

/**
 * Points along a great circle leaving `start` at `bearingDeg`, for `distanceM` meters, on a
 * sphere whose circumference is the real Earth's at the equator. Longitudes are unwrapped
 * (they can go past ±180) so a line drawn through them never jumps across the map.
 */
export function greatCirclePath(
  start: LngLat,
  bearingDeg: number,
  distanceM: number,
  steps: number,
  radiusM = EARTH_RADIUS_M,
): [number, number][] {
  const φ1 = start.lat * DEG
  const λ1 = start.lng * DEG
  const θ = bearingDeg * DEG
  const out: [number, number][] = []
  let prevLng = start.lng
  for (let i = 0; i <= steps; i++) {
    const δ = (distanceM * (i / steps)) / radiusM
    const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ))
    const λ2 =
      λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2))
    let lng = λ2 / DEG
    while (lng - prevLng > 180) lng -= 360
    while (lng - prevLng < -180) lng += 360
    prevLng = lng
    out.push([lng, φ2 / DEG])
  }
  return out
}

/** Parse "51.5007, -0.1246" (or with a space) into a point, or null. */
export function parseLatLng(text: string): LngLat | null {
  const m = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/)
  if (!m) return null
  const lat = Number(m[1])
  const lng = Number(m[2])
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lng, lat }
}

// ---- On the round Earth (galaxy mode, the Oort cloud) -------------------------------------

/** Mean radius of the real Earth in meters: the sphere MapLibre draws its globe on. */
export const GLOBE_RADIUS_M = 6_371_008.8

/** The point `distanceM` along the ground from `from`, leaving at `bearingDeg` (great circle). */
export function destination(from: LngLat, bearingDeg: number, distanceM: number): LngLat {
  const d = distanceM / GLOBE_RADIUS_M
  const b = bearingDeg * DEG
  const la1 = from.lat * DEG
  const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b))
  const lo2 = from.lng * DEG + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2))
  return { lng: lo2 / DEG, lat: la2 / DEG }
}

/** The compass bearing to set off on from `a` to reach `b` along a great circle, degrees. */
export function sphereBearing(a: LngLat, b: LngLat): number {
  const φ1 = a.lat * DEG
  const φ2 = b.lat * DEG
  const Δλ = (b.lng - a.lng) * DEG
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return normalizeDeg(Math.atan2(y, x) / DEG)
}

/** Distance along the ground between two points, in meters. */
export function sphereDistanceM(a: LngLat, b: LngLat): number {
  const φ1 = a.lat * DEG
  const φ2 = b.lat * DEG
  const h = Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(((b.lng - a.lng) * DEG) / 2) ** 2
  return 2 * GLOBE_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}
