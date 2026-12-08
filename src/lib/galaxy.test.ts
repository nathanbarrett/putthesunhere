// Checks galaxy mode's scale and how the galaxy is laid over the Earth.

import { describe, expect, it } from 'vitest'
import { MILKY_WAY, PROXIMA } from '../data/bodies'
import { ARMS, CENTER_ECLIPTIC_LON_DEG, LANDMARK_BY_ID, SUN_KPC } from '../data/galaxy'
import { LY_PER_KPC, armPoint, buildGalaxy, centerBearing, fromSun, galaxyToLngLat, landmarkLngLat, placeGalaxy } from './galaxy'
import { sphereDistanceM } from './geo'
import { AU_KM, kmToGalaxyMeters, lyToGalaxyMeters } from './scale'

const DC = { lng: -77.03445, lat: 38.88948 }

describe('galaxy scale', () => {
  it('makes a light-year about 95 m and puts Proxima Centauri about 400 m away', () => {
    expect(lyToGalaxyMeters(1)).toBeCloseTo(94.6, 1)
    expect(lyToGalaxyMeters(PROXIMA.distanceLy)).toBeCloseTo(401.8, 0)
  })

  it('makes the galaxy about 9,460 km across, with its center about 2,460 km from the Sun', () => {
    expect(lyToGalaxyMeters(MILKY_WAY.diameterLy) / 1000).toBeCloseTo(9461, 0)
    expect(lyToGalaxyMeters(MILKY_WAY.sunFromCenterLy) / 1000).toBeCloseTo(2460, 0)
  })

  it('shrinks the solar system out to Neptune to about 9 cm across', () => {
    expect(kmToGalaxyMeters(2 * 30.07 * AU_KM)).toBeCloseTo(0.09, 2)
  })
})

describe('laying the galaxy on the Earth', () => {
  it('finds the center in Sagittarius, a little west of due south', () => {
    expect(CENTER_ECLIPTIC_LON_DEG).toBeCloseTo(266.84, 1)
    expect(centerBearing(0)).toBeCloseTo(183.16, 1)
    expect(centerBearing(90)).toBeCloseTo(273.16, 1)
  })

  it('keeps the Sun exactly on its spot and the center 2,460 km away', () => {
    const pl = placeGalaxy(DC, 0)
    const sun = galaxyToLngLat(pl, fromSun(0, 0))
    expect(sphereDistanceM(sun, DC)).toBeLessThan(1)
    expect(sphereDistanceM(pl.center, DC) / 1000).toBeCloseTo(2460, 0)
    // From Washington, the center lands in the Caribbean.
    expect(pl.center.lat).toBeGreaterThan(15)
    expect(pl.center.lat).toBeLessThan(19)
  })

  it('keeps nearby landmarks within 3% of their true distance from the Sun', () => {
    const pl = placeGalaxy(DC, 0)
    for (const id of ['proxima', 'sirius', 'pleiades', 'orion-nebula']) {
      const lm = LANDMARK_BY_ID[id]
      const at = landmarkLngLat(pl, lm)!
      const ratio = sphereDistanceM(at, DC) / lyToGalaxyMeters(lm.distanceLy)
      expect(ratio).toBeGreaterThan(0.97)
      expect(ratio).toBeLessThan(1.03)
    }
  })

  it('sends the Large Magellanic Cloud to the other side of the world, and keeps Andromeda off it', () => {
    const pl = placeGalaxy(DC, 0)
    const lmc = landmarkLngLat(pl, LANDMARK_BY_ID.lmc)!
    expect(sphereDistanceM(lmc, DC) / 1000).toBeGreaterThan(12_000)
    expect(landmarkLngLat(pl, LANDMARK_BY_ID.andromeda)).toBeNull()
  })
})

describe('the arm model', () => {
  it('puts the Sun between the Sagittarius and Perseus arms', () => {
    const at = (id: string) => ARMS.find((a) => a.id === id)!.atSun
    expect(at('sagittarius-carina')).toBeLessThan(SUN_KPC)
    expect(at('perseus')).toBeGreaterThan(SUN_KPC)
    const p = armPoint(ARMS[0], ARMS[0].atSun)
    expect(p.x).toBeCloseTo(ARMS[0].atSun * LY_PER_KPC, 6)
    expect(p.y).toBeCloseTo(0, 6)
  })

  it('builds the same galaxy every time, out to about 50,000 light-years', () => {
    const a = buildGalaxy(0.1)
    const b = buildGalaxy(0.1)
    expect(a.stars.count).toBe(b.stars.count)
    expect(a.stars.x[123]).toBe(b.stars.x[123])
    let disk = 0
    for (let i = 0; i < a.stars.count; i++) {
      const r = Math.hypot(a.stars.x[i], a.stars.y[i])
      if (r < 20_000_000 / 300) disk = Math.max(disk, r)
    }
    expect(disk).toBeGreaterThan(45_000)
    expect(disk).toBeLessThan(55_000)
  })
})

describe('the cookie', () => {
  it('counts about 4,450 cookies to Proxima Centauri', async () => {
    const { cookiesAway } = await import('./galaxy')
    expect(cookiesAway(PROXIMA.distanceLy)).toBe('4,450')
  })
})
