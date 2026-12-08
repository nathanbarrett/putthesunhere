// The optional objects and regions a visitor can add: loads their JPL tables, works out where
// they are at the simulated time, and hands the map their bodies, trails, orbits and rings,
// plus labels. The Oort cloud is far too big for the 3D layer (its outer edge is a third of
// the way around the Earth), so it's drawn on the ground as great circles by MapLibre.

import { Marker, type GeoJSONSource, type Map as MlMap } from 'maplibre-gl'
import { EXTRA_BY_ID, REGION_BY_ID, type Extra } from '../data/extras'
import { foldToPlane } from '../lib/ephemeris'
import { offsetLngLat, planeToLngLat, type LngLat, type PlanePoint } from '../lib/geo'
import { kmToModelMeters } from '../lib/scale'
import { ellipseKm, loadTable, pathKm, sampleTable, tableSpan, type EphemTable, type Vec3 } from '../lib/tables'
import type { ExtraDraw, ExtraLine } from '../scene/SpaceLayer'
import type { LineStyle } from '../scene/guides'
import { state } from '../state'

const EARTH_RADIUS_KM = 6371.0088
/** Labels of rings smaller than this on screen are hidden, in pixels. */
const MIN_RING_LABEL_PX = 70
/** Compass bearing where each region's ring labels sit, so they don't pile up. */
const LABEL_BEARING: Record<string, number> = { heliosphere: 40, 'au-rings': 150, 'light-rings': 215, 'oort-cloud': 120 }

const shapeOf = (x: Extra): ExtraDraw['shape'] => (x.group === 'spacecraft' ? 'craft' : x.group === 'dwarf' ? 'rock' : 'comet')
const toModel = (v: Vec3): PlanePoint => {
  const f = foldToPlane(v.x, v.y, v.z)
  return { x: kmToModelMeters(f.x), y: kmToModelMeters(f.y) }
}

export class Extras {
  private tables = new Map<string, EphemTable>()
  private drawList: ExtraDraw[] = []
  private labels = new Map<string, { marker: Marker; el: HTMLElement; ringM?: number }>()
  private trailBasis = Number.NaN

  constructor(
    private map: MlMap,
    private setLines: (lines: ExtraLine[]) => void,
    private onLoaded: () => void,
  ) {}

  /** Add the Oort cloud's ground layers; call once the style has loaded. */
  addMapLayers(before?: string) {
    this.map.addSource('oort', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    this.map.addLayer(
      {
        id: 'oort',
        type: 'line',
        source: 'oort',
        paint: { 'line-color': '#9aa7c7', 'line-opacity': 0.6, 'line-width': 1.4, 'line-dasharray': [3, 3] },
      },
      before,
    )
  }

  /** What to draw in the 3D layer this frame. */
  get draws(): ExtraDraw[] {
    return this.drawList
  }

  /** Called every frame: where each shown object is now. */
  tick(simTime: number, publish: boolean) {
    const draws: ExtraDraw[] = []
    for (const id of state.shown) {
      const x = EXTRA_BY_ID[id]
      if (!x) continue
      const table = this.tables.get(id)
      if (!table) {
        if (publish) state.extras[id] = { status: 'loading' }
        continue
      }
      const sv = sampleTable(table, simTime)
      if (!sv) {
        if (publish) state.extras[id] = { status: simTime < tableSpan(table)[0] ? 'before' : 'after', spanMs: tableSpan(table) }
        continue
      }
      const plane = toModel(sv.posKm)
      draws.push({ id, plane, color: x.color, shape: shapeOf(x), radiusM: x.diameterKm ? kmToModelMeters(x.diameterKm) / 2 : 0 })
      if (publish) {
        const { x: px, y: py, z: pz } = sv.posKm
        const distanceKm = Math.hypot(px, py, pz)
        state.extras[id] = {
          status: 'ok',
          spanMs: tableSpan(table),
          plane,
          distanceKm,
          speedKmS: Math.hypot(sv.velKmS.x, sv.velKmS.y, sv.velKmS.z),
          latitudeDeg: (Math.asin(pz / distanceKm) * 180) / Math.PI,
        }
      }
    }
    this.drawList = draws
    // Spacecraft trails end where the craft is, so redraw them as time moves on.
    if (publish && Math.abs(simTime - this.trailBasis) > 6 * 3_600_000) this.updateLines()
  }

  /** Load tables for newly shown objects, and make or drop labels. */
  syncShown() {
    for (const id of state.shown) {
      if (EXTRA_BY_ID[id] && !this.tables.has(id)) {
        loadTable(id)
          .then((t) => {
            this.tables.set(id, t)
            this.updateLines()
            this.onLoaded()
          })
          .catch((e) => console.error(e))
      }
    }
    const wanted = new Set<string>()
    for (const id of state.shown) {
      if (EXTRA_BY_ID[id]) wanted.add(id)
      const region = REGION_BY_ID[id]
      if (region) region.rings.forEach((_, i) => wanted.add(`${id}#${i}`))
    }
    for (const key of wanted) if (!this.labels.has(key)) this.makeLabel(key)
    for (const [key, l] of this.labels) {
      if (wanted.has(key)) continue
      l.marker.remove()
      this.labels.delete(key)
    }
    this.updateLines()
  }

  private makeLabel(key: string) {
    const [id, ring] = key.split('#')
    const el = document.createElement('button')
    if (ring === undefined) {
      const x = EXTRA_BY_ID[id]
      el.className = `body-label body-label--extra body-label--${x.group}`
      el.style.setProperty('--dot', x.color)
      el.innerHTML = `<span class="body-label__name">${x.name}</span>`
      const marker = new Marker({ element: el, anchor: 'top', offset: [0, 4] }).setLngLat(state.sun).addTo(this.map)
      this.labels.set(key, { marker, el })
    } else {
      const region = REGION_BY_ID[id]
      const r = region.rings[Number(ring)]
      el.className = 'body-label body-label--ring'
      el.style.setProperty('--dot', region.color)
      el.innerHTML = `<span class="body-label__name">${r.label}</span>`
      const marker = new Marker({ element: el, anchor: 'center' }).setLngLat(state.sun).addTo(this.map)
      this.labels.set(key, { marker, el, ringM: kmToModelMeters(r.radiusKm) })
    }
    el.addEventListener('click', (e) => {
      e.stopPropagation()
      state.selected = id
    })
  }

  /** Place the labels; `drawn` and `drawnPx` are where the 3D layer drew each object. */
  updateLabels(
    hideAll: boolean,
    drawn: Partial<Record<string, LngLat>>,
    drawnPx: Partial<Record<string, { x: number; y: number }>>,
    sunPx: { x: number; y: number },
    clearancePx: number,
  ) {
    const visible = new Set(this.drawList.map((d) => d.id))
    for (const [key, l] of this.labels) {
      const [id, ring] = key.split('#')
      let hidden = hideAll
      if (ring === undefined) {
        const at = drawn[id]
        if (!at || !visible.has(id)) {
          l.el.classList.add('is-hidden')
          continue
        }
        l.marker.setLngLat(at)
        const px = this.map.project([at.lng, at.lat])
        const under = drawnPx[id]
        l.marker.setOffset(under ? [under.x - px.x, under.y - px.y + 4] : [0, 4])
        if (Math.hypot(px.x - sunPx.x, px.y - sunPx.y) < clearancePx) hidden = true
      } else {
        const region = REGION_BY_ID[id]
        const ringKm = region.rings[Number(ring)].radiusKm
        const bearing = ((LABEL_BEARING[id] ?? 45) * Math.PI) / 180
        const at = region.planetScale
          ? destination(state.sun, (LABEL_BEARING[id] ?? 45) + Number(ring) * 20, kmToModelMeters(ringKm) / 1000)
          : offsetLngLat(state.sun, l.ringM! * Math.sin(bearing), l.ringM! * Math.cos(bearing))
        l.marker.setLngLat(at)
        const px = this.map.project([at.lng, at.lat])
        if (Math.hypot(px.x - sunPx.x, px.y - sunPx.y) < MIN_RING_LABEL_PX) hidden = true
      }
      l.el.classList.toggle('is-hidden', hidden)
      l.el.classList.toggle('is-selected', state.selected === id)
    }
  }

  /** Rebuild every trail, orbit and ring (the Sun moved, the system turned, a selection changed…). */
  updateLines() {
    this.trailBasis = state.simTime
    const sun = state.sun
    const rot = state.rotation
    const toMap = (v: Vec3) => planeToLngLat(sun, toModel(v), rot)
    const lines: ExtraLine[] = []
    for (const id of state.shown) {
      const x = EXTRA_BY_ID[id]
      if (x) {
        const sel = state.selected === id
        const solid: LineStyle = { color: x.color, opacity: sel ? 0.95 : 0.5, widthPx: sel ? 2 : 1.2 }
        const faint: LineStyle = { color: x.color, opacity: sel ? 0.7 : 0.28, widthPx: sel ? 1.6 : 1, dashPx: 6 }
        if (x.elements && x.elements.e < 1) {
          lines.push({ key: `${id}:orbit`, path: ellipseKm(x.elements, 512).map(toMap), style: x.group === 'comet' ? faint : solid })
        }
        const table = this.tables.get(id)
        if (!table) continue
        const [from, to] = tableSpan(table)
        if (x.group === 'spacecraft') {
          const now = Math.min(Math.max(state.simTime, from), to)
          // Craft that loop around the inner solar system show about one orbit each way, or
          // years of loops pile up into a blot.
          const span = x.trailYears ? x.trailYears * 365.25 * 86_400_000 : Infinity
          const start = Math.max(from, now - span)
          const end = Math.min(to, now + span)
          if (state.simTime > from) lines.push({ key: `${id}:past`, path: pathKm(table, start, now).map(toMap), style: solid })
          if (state.simTime < to) lines.push({ key: `${id}:ahead`, path: pathKm(table, now, end).map(toMap), style: faint })
        } else if (x.group === 'interstellar') {
          lines.push({ key: `${id}:path`, path: pathKm(table, from, to).map(toMap), style: solid })
        }
        continue
      }
      const region = REGION_BY_ID[id]
      if (!region || region.planetScale) continue
      const sel = state.selected === id
      region.rings.forEach((r, i) => {
        const rM = kmToModelMeters(r.radiusKm)
        const path = Array.from({ length: 721 }, (_, k) => {
          const a = (k / 720) * Math.PI * 2
          return offsetLngLat(sun, rM * Math.cos(a), rM * Math.sin(a))
        })
        lines.push({
          key: `${id}#${i}`,
          path,
          style: {
            color: region.color,
            opacity: sel ? 0.95 : 0.55,
            widthPx: region.id === 'heliosphere' ? (sel ? 2.6 : 1.8) : sel ? 1.8 : 1,
            dashPx: region.dashed ? 8 : undefined,
          },
        })
      })
    }
    this.setLines(lines)
    this.updateOort()
  }

  private updateOort() {
    const src = this.map.getSource('oort') as GeoJSONSource | undefined
    if (!src) return
    const on = state.shown.includes('oort-cloud')
    src.setData({
      type: 'FeatureCollection',
      features: on
        ? REGION_BY_ID['oort-cloud'].rings.map((r) => ({
            type: 'Feature',
            properties: {},
            // Its radius on the map, in km on the ground (2,000 AU is about 300 km here).
            geometry: { type: 'LineString', coordinates: geodesicCircle(state.sun, kmToModelMeters(r.radiusKm) / 1000) },
          }))
        : [],
    })
  }

  /** Camera target for an object or region: center, zoom and the height it floats at. */
  flyTarget(id: string, drawn: Partial<Record<string, LngLat>>): { center: LngLat; zoom: number; pitch: number } | null {
    const region = REGION_BY_ID[id]
    if (region) {
      const km = region.planetScale ? region.rings[0].radiusKm : Math.max(...region.rings.map((r) => r.radiusKm))
      const m = kmToModelMeters(km)
      return { center: state.sun, zoom: Math.max(1, Math.log2(4e7 / m) - 2.1), pitch: region.planetScale ? 0 : 35 }
    }
    const at = drawn[id]
    const info = state.extras[id]
    if (!at || !info || info.status !== 'ok') return null
    const d = Math.hypot(info.plane.x, info.plane.y)
    return { center: at, zoom: Math.min(21, Math.log2(4e7 / Math.max(d, 1)) - 2.2), pitch: 55 }
  }

  destroy() {
    for (const l of this.labels.values()) l.marker.remove()
  }
}

/** Where you end up going `distKm` from `from` on a compass bearing, on the real Earth. */
function destination(from: LngLat, bearingDeg: number, distKm: number): LngLat {
  const D = Math.PI / 180
  const d = distKm / EARTH_RADIUS_KM
  const b = bearingDeg * D
  const la1 = from.lat * D
  const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b))
  const lo2 = from.lng * D + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2))
  return { lng: lo2 / D, lat: la2 / D }
}

/** A circle on the real Earth's surface, `radiusKm` around a point, with unwrapped longitudes. */
export function geodesicCircle(center: LngLat, radiusKm: number, samples = 720): [number, number][] {
  const out: [number, number][] = []
  let prev: number | null = null
  for (let i = 0; i <= samples; i++) {
    const p = destination(center, (i / samples) * 360, radiusKm)
    let lng = p.lng
    if (prev !== null) {
      while (lng - prev > 180) lng -= 360
      while (lng - prev < -180) lng += 360
    }
    prev = lng
    out.push([lng, p.lat])
  }
  return out
}
