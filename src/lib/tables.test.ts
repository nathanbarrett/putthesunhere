// Checks the optional objects' positions against well-known moments.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import elements from '../data/smallBodies.json'
import { foldToPlane } from './ephemeris'
import { AU_KM } from './scale'
import { ellipseKm, sampleTable, type EphemTable } from './tables'

const table = (id: string): EphemTable => JSON.parse(readFileSync(join(__dirname, '../../public/ephem', `${id}.json`), 'utf8'))
const auAt = (id: string, iso: string) => {
  const sv = sampleTable(table(id), Date.parse(iso))!
  return Math.hypot(sv.posKm.x, sv.posKm.y, sv.posKm.z) / AU_KM
}

describe('spacecraft tables', () => {
  it('has Voyager 1 at about 121.6 AU when it crossed the heliopause (25 Aug 2012)', () => {
    expect(auAt('voyager-1', '2012-08-25T00:00:00Z')).toBeCloseTo(121.6, 0)
  })

  it('has Voyager 2 at about 119 AU when it crossed the heliopause (5 Nov 2018)', () => {
    expect(auAt('voyager-2', '2018-11-05T00:00:00Z')).toBeCloseTo(119, 0)
  })

  it('has Parker Solar Probe about 6.9 million km from the Sun at its closest (24 Dec 2024)', () => {
    const t = table('parker')
    let best = Infinity
    for (let ms = Date.parse('2024-12-23T00:00:00Z'); ms < Date.parse('2024-12-26T00:00:00Z'); ms += 600_000) {
      const sv = sampleTable(t, ms)!
      best = Math.min(best, Math.hypot(sv.posKm.x, sv.posKm.y, sv.posKm.z))
    }
    expect(best / 1e6).toBeGreaterThan(6.8)
    expect(best / 1e6).toBeLessThan(7.0)
  })

  it('gives nothing before launch or after the data ends', () => {
    expect(sampleTable(table('voyager-1'), Date.parse('1977-01-01T00:00:00Z'))).toBeNull()
    expect(sampleTable(table('psyche'), Date.parse('2030-01-01T00:00:00Z'))).toBeNull()
  })

  it('interpolates smoothly: speed matches the change in position', () => {
    const t = table('voyager-1')
    const ms = Date.parse('2026-12-07T00:00:00Z')
    const a = sampleTable(t, ms)!
    const b = sampleTable(t, ms + 86_400_000)!
    const moved = Math.hypot(b.posKm.x - a.posKm.x, b.posKm.y - a.posKm.y, b.posKm.z - a.posKm.z) / 86_400
    const speed = Math.hypot(a.velKmS.x, a.velKmS.y, a.velKmS.z)
    expect(speed).toBeGreaterThan(16)
    expect(speed).toBeLessThan(18)
    expect(moved / speed).toBeCloseTo(1, 3)
  })
})

describe('natural bodies', () => {
  it("has Halley's Comet closest to the Sun on 9 Feb 1986, at about 0.59 AU", () => {
    expect(auAt('halley', '1986-02-09T00:00:00Z')).toBeCloseTo(0.587, 2)
  })

  it("brings Halley's Comet back to perihelion in July 2061", () => {
    const t = table('halley')
    let best = { au: Infinity, ms: 0 }
    for (let ms = Date.parse('2061-01-01T00:00:00Z'); ms < Date.parse('2062-01-01T00:00:00Z'); ms += 86_400_000) {
      const sv = sampleTable(t, ms)!
      const au = Math.hypot(sv.posKm.x, sv.posKm.y, sv.posKm.z) / AU_KM
      if (au < best.au) best = { au, ms }
    }
    expect(new Date(best.ms).toISOString().slice(0, 7)).toBe('2061-07')
  })

  it('traces closed orbits from the elements that pass through the right perihelion distance', () => {
    const el = elements.ceres
    const path = ellipseKm(el, 360)
    const rs = path.map((p) => Math.hypot(p.x, p.y, p.z) / AU_KM)
    expect(Math.min(...rs)).toBeCloseTo(el.qAu, 3)
    expect(Math.hypot(path[0].x - path[360].x, path[0].y - path[360].y)).toBeLessThan(1)
  })
})

describe('folding onto the plane', () => {
  it('keeps the true distance and the direction around the Sun', () => {
    const f = foldToPlane(3, 4, 12)
    expect(Math.hypot(f.x, f.y)).toBeCloseTo(13, 9)
    expect(Math.atan2(f.y, f.x)).toBeCloseTo(Math.atan2(4, 3), 9)
  })
})

describe('share link', () => {
  it('keeps the added objects and regions', async () => {
    const { buildQuery, readUrl } = await import('./url')
    const q = buildQuery({ lat: 38.88948, lng: -77.03445 }, null, 0, ['voyager-1', 'heliosphere'])
    expect(q).toContain('show=voyager-1,heliosphere')
    expect(readUrl(q).shown).toEqual(['voyager-1', 'heliosphere'])
    expect(readUrl('?show=voyager-1,<script>').shown).toEqual(['voyager-1'])
    expect(readUrl(buildQuery({ lat: 1, lng: 2 }, null, 0, [], true)).galaxy).toBe(true)
    expect(readUrl(q).galaxy).toBe(false)
  })
})
