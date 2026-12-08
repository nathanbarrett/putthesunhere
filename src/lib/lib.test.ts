import { describe, expect, it } from 'vitest'
import { BELTS, BODIES, BODY_BY_ID, PROXIMA } from '../data/bodies'
import { orbitPath, positionsAt } from './ephemeris'
import { formatDuration, formatModelLength, formatRealKm, formatWalk } from './format'
import {
  bearingOf,
  greatCirclePath,
  metersBetween,
  offsetLngLat,
  parseLatLng,
  planeToLngLat,
  rotatePlane,
  rotationToward,
} from './geo'
import {
  EARTH_CIRCUMFERENCE_KM,
  LIGHT_YEAR_KM,
  MODEL_LIGHT_M_S,
  kmToModelMeters,
  lightSeconds,
} from './scale'

describe('scale', () => {
  it('makes Earth a marble and the Sun a 1.39 m ball', () => {
    expect(kmToModelMeters(BODY_BY_ID.earth.diameterKm)).toBeCloseTo(0.0127, 4)
    expect(kmToModelMeters(BODY_BY_ID.sun.diameterKm)).toBeCloseTo(1.391, 3)
  })

  it('puts Earth 150 m and Neptune 4.5 km from the Sun', () => {
    expect(kmToModelMeters(BODY_BY_ID.earth.meanDistanceKm)).toBeCloseTo(149.6, 1)
    expect(kmToModelMeters(BODY_BY_ID.neptune.meanDistanceKm)).toBeCloseTo(4515, 0)
  })

  it('slows light to about 30 cm/s', () => {
    expect(MODEL_LIGHT_M_S).toBeCloseTo(0.2998, 4)
    expect(lightSeconds(BODY_BY_ID.earth.meanDistanceKm)).toBeCloseTo(499, 0)
  })

  it('puts Proxima Centauri just past one lap around the Earth', () => {
    const km = kmToModelMeters(PROXIMA.distanceLy * LIGHT_YEAR_KM) / 1000
    expect(km).toBeGreaterThan(EARTH_CIRCUMFERENCE_KM)
    expect(km - EARTH_CIRCUMFERENCE_KM).toBeLessThan(150)
  })
})

describe('everyday comparisons', () => {
  it.each(BODIES)('$name is within 25% of its comparison object', (b) => {
    const model = kmToModelMeters(b.diameterKm)
    const ratio = model / b.compare.sizeM
    expect(ratio).toBeGreaterThan(0.75)
    expect(ratio).toBeLessThan(1.25)
  })
})

describe('format', () => {
  it('formats model lengths', () => {
    expect(formatModelLength(0.0127)).toBe('1.27 cm')
    expect(formatModelLength(0.0035)).toBe('3.5 mm')
    expect(formatModelLength(149.6)).toBe('150 m')
    expect(formatModelLength(4515)).toBe('4.5 km')
  })

  it('formats real distances', () => {
    expect(formatRealKm(12742)).toBe('12,742 km')
    expect(formatRealKm(149_598_000)).toBe('149.6 million km')
    expect(formatRealKm(4_514_953_000)).toBe('4.51 billion km')
  })

  it('formats durations and walks', () => {
    expect(formatDuration(499)).toBe('8 min 19 s')
    expect(formatDuration(15060)).toBe('4 h 11 min')
    expect(formatWalk(107)).toBe('a 2-minute walk')
  })
})

describe('geo', () => {
  const origin = { lng: -77.0345, lat: 38.8895 }

  it('round-trips meter offsets', () => {
    const p = offsetLngLat(origin, 4500, -1200)
    const m = metersBetween(origin, p)
    expect(m.east).toBeCloseTo(4500, 6)
    expect(m.north).toBeCloseTo(-1200, 6)
  })

  it('closes a great circle after one circumference', () => {
    const path = greatCirclePath(origin, 90, EARTH_CIRCUMFERENCE_KM * 1000, 720)
    const end = path[path.length - 1]
    expect(end[1]).toBeCloseTo(origin.lat, 1)
    expect(Math.abs(end[0] - origin.lng - 360)).toBeLessThan(0.5)
  })

  it('rotates the plane clockwise as seen from above', () => {
    const east = rotatePlane({ x: 0, y: 100 }, 90) // north, turned 90° clockwise, points east
    expect(east.x).toBeCloseTo(100, 9)
    expect(east.y).toBeCloseTo(0, 9)
    expect(bearingOf(rotatePlane({ x: 100, y: 0 }, 45))).toBeCloseTo(135, 9)
  })

  it('finds the rotation that points a body at a target', () => {
    const earth = { x: -120, y: 90 }
    const target = offsetLngLat(origin, 300, -300) // south-east of the Sun
    const rot = rotationToward(origin, earth, target)
    const landed = metersBetween(origin, planeToLngLat(origin, earth, rot))
    expect(bearingOf({ x: landed.east, y: landed.north })).toBeCloseTo(135, 6)
    expect(Math.hypot(landed.east, landed.north)).toBeCloseTo(150, 6)
  })

  it('parses lat, lng text', () => {
    expect(parseLatLng('51.5007, -0.1246')).toEqual({ lat: 51.5007, lng: -0.1246 })
    expect(parseLatLng('32.88 -96.73')).toEqual({ lat: 32.88, lng: -96.73 })
    expect(parseLatLng('Dallas')).toBeNull()
    expect(parseLatLng('95, 10')).toBeNull()
  })
})

describe('ephemeris', () => {
  it('puts Earth opposite the March equinox direction at the equinox', () => {
    // At the March equinox the Sun, seen from Earth, sits at ecliptic longitude 0,
    // so Earth is on the -x (west) side of the Sun.
    const p = positionsAt(new Date('2026-03-20T14:46:00Z'))
    expect(p.earth.x).toBeLessThan(-148)
    expect(Math.abs(p.earth.y)).toBeLessThan(1)
  })

  it('has Earth closest to the Sun in early January', () => {
    const p = positionsAt(new Date('2026-01-03T17:00:00Z'))
    expect(p.distanceKm.earth / 1e6).toBeCloseTo(147.1, 0)
  })

  it('keeps the Moon about 38 cm from Earth', () => {
    const p = positionsAt(new Date('2026-12-07T00:00:00Z'))
    const d = Math.hypot(p.moonOffset.x, p.moonOffset.y)
    expect(d).toBeGreaterThan(0.33)
    expect(d).toBeLessThan(0.41)
  })

  it('uses the full Earth–Moon distance at the selected time for both cards', () => {
    const farther = positionsAt(new Date('2026-12-07T00:00:00Z'))
    const closer = positionsAt(new Date('2026-12-24T00:00:00Z'))
    expect(farther.moonDistanceKm).toBeCloseTo(400_574, 0)
    expect(closer.moonDistanceKm).toBeCloseTo(356_770, 0)
    expect(formatModelLength(kmToModelMeters(farther.moonDistanceKm))).toBe('40.1 cm')
    expect(formatModelLength(kmToModelMeters(closer.moonDistanceKm))).toBe('35.7 cm')
  })

  it('closes every orbit ring', () => {
    const date = new Date('2026-12-07T00:00:00Z')
    for (const b of BODIES.filter((b) => b.astro && b.id !== 'moon')) {
      const path = orbitPath(b, date, 64)
      const gap = Math.hypot(path[0].x - path[64].x, path[0].y - path[64].y)
      const r = Math.hypot(path[0].x, path[0].y)
      expect(gap / r, b.name).toBeLessThan(0.02)
    }
  })

  it('keeps the belts between the right planets', () => {
    const ab = BELTS[0]
    expect(ab.innerKm).toBeGreaterThan(BODY_BY_ID.mars.meanDistanceKm)
    expect(ab.outerKm).toBeLessThan(BODY_BY_ID.jupiter.meanDistanceKm)
  })
})
