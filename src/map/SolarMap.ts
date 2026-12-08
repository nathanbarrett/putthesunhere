// The map: a dark OpenFreeMap style with 3D buildings, the three.js SpaceLayer (bodies, orbit
// rings and belts, floating just above one-story roofs), HTML labels for every body, the clock,
// the Proxima lap, and galaxy mode: the Milky Way at 1 to 100 trillion, wrapped over the globe.

import {
  setWorkerUrl,
  Map as MlMap,
  Marker,
  Popup,
  type GeoJSONSource,
  type StyleSpecification,
  type LayerSpecification,
} from 'maplibre-gl'
import { watch } from 'vue'
import type { FeatureCollection } from 'geojson'
// MapLibre 6 runs tile parsing in a module worker it loads by URL; let Vite bundle it.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { BELTS, BODIES, PROXIMA, type BodyId } from '../data/bodies'
import { orbitPath, positionsAt, type PlanePoint, type Positions } from '../lib/ephemeris'
import { greatCirclePath, offsetLngLat, planeToLngLat, rotationToward, sphereDistanceM, type LngLat } from '../lib/geo'
import { LIGHT_YEAR_KM, kmToModelMeters, lyToGalaxyMeters } from '../lib/scale'
import { SpaceLayer } from '../scene/SpaceLayer'
import { GalaxyLayer } from '../scene/GalaxyLayer'
import { LANDMARKS, LANDMARK_BY_ID } from '../data/galaxy'
import { armLabels, galaxyToLngLat, landmarkLngLat, placeGalaxy, type Placement } from '../lib/galaxy'
import { Extras } from './Extras'
import { moveSun, setRotation, state, type Selection } from '../state'

setWorkerUrl(workerUrl)

const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'
export const HOME_VIEW = { zoom: 17.4, pitch: 62, bearing: -28 }

/** Labels hide when closer than this to the body they would cover, in pixels. */
const LABEL_CLEARANCE_PX = 24

type Ring = { id: BodyId; points: PlanePoint[] }

export class SolarMap {
  readonly map: MlMap
  private layer: SpaceLayer
  private extras!: Extras
  private positions: Positions
  private rings: Ring[] = []
  private ringsBasis = 0
  private labels = new Map<string, { marker: Marker; el: HTMLElement }>()
  private beltLabels: { id: string; marker: Marker; radiusM: number }[] = []
  private lastFrame = performance.now()
  private lastPublish = 0
  private raf = 0
  private lapMarkers: Marker[] = []
  private lapTimer = 0
  private stopWatch: () => void
  private galaxy: GalaxyLayer
  private placement: Placement | null = null
  private galaxyLabels: { id: string; marker: Marker; el: HTMLElement; at: LngLat; arm: boolean }[] = []

  constructor(container: HTMLElement) {
    this.positions = positionsAt(new Date(state.simTime))
    state.positions = this.positions
    this.layer = new SpaceLayer(() => ({
      sun: state.sun,
      positions: this.positions,
      extras: this.extras?.draws ?? [],
      simTimeMs: state.simTime,
      trueSize: state.trueSize,
      hidden: state.view !== 'solar',
      rotationDeg: state.rotation,
    }))
    this.galaxy = new GalaxyLayer(() => ({ visible: state.view === 'galaxy', placement: this.placement }))

    this.map = new MlMap({
      container,
      style: { version: 8, sources: {}, layers: [] },
      center: [state.sun.lng, state.sun.lat],
      ...HOME_VIEW,
      maxZoom: 24,
      maxPitch: 78,
      canvasContextAttributes: { antialias: true },
      attributionControl: {
        compact: true,
        customAttribution: [
          'Textures © <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, clouds resized)',
          'Pluto by <a href="https://science.nasa.gov/resource/pluto-global-color-map/" target="_blank" rel="noopener">NASA/JHUAPL/SwRI</a>',
        ],
      },
    })

    this.extras = new Extras(
      this.map,
      (lines) => this.layer.setExtraLines(lines),
      () => this.map.triggerRepaint(),
    )
    this.loadStyle()
    this.makeLabels()
    this.bindPlaceSun()
    this.tick = this.tick.bind(this)
    this.raf = requestAnimationFrame(this.tick)

    this.stopWatch = watch(
      () => state.sunMoves,
      () => {
        this.updateRings()
        if (state.view === 'solar') this.map.flyTo({ center: [state.sun.lng, state.sun.lat], ...HOME_VIEW, duration: 2200 })
        if (state.view === 'galaxy') {
          this.placeGalaxy()
          this.flyGalaxyOverview()
        }
      },
    )
    watch(
      () => state.selected,
      (sel) => this.highlight(sel),
    )
    watch(
      () => state.rotation,
      () => {
        this.updateRings()
        if (state.view === 'galaxy') this.placeGalaxy()
      },
    )
    watch(
      () => state.shown.join(),
      () => {
        if (this.map.getSource('oort')) this.extras.syncShown()
      },
    )
  }

  private async loadStyle() {
    const style = (await (await fetch(STYLE_URL)).json()) as StyleSpecification
    // Swap the flat building footprints for dark 3D buildings that the Sun's light can glow behind.
    style.layers = style.layers.map((l): LayerSpecification => {
      if (l.id !== 'building') return l
      return {
        id: 'building-3d',
        type: 'fill-extrusion',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 14,
        paint: {
          'fill-extrusion-color': '#1f2530',
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.92,
        },
      }
    })
    this.map.once('style.load', () => this.addLayers())
    this.map.setStyle(style, { diff: false })
  }

  private addLayers() {
    const map = this.map
    map.addSource('lap', { type: 'geojson', data: emptyFC() })
    map.addLayer({
      id: 'lap-glow',
      type: 'line',
      source: 'lap',
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': '#ffb347', 'line-width': 10, 'line-blur': 8, 'line-opacity': 0.6 },
    })
    map.addLayer({
      id: 'lap',
      type: 'line',
      source: 'lap',
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': '#ffe2a8', 'line-width': 2.5 },
    })
    this.extras.addMapLayers('lap-glow')
    // The galaxy goes under the place names, so they stay readable on top of it.
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    map.addLayer(this.galaxy, firstSymbol)
    map.addLayer(this.layer)
    this.updateRings()
    this.highlight(state.selected)
    this.extras.syncShown()
    if (state.view === 'galaxy') this.enterGalaxy(true)
  }

  // ---- Orbit rings and belts -------------------------------------------------------------

  private updateRings(force = false) {
    if (force || this.rings.length === 0 || Math.abs(state.simTime - this.ringsBasis) > 4 * 365.25 * 86_400_000) {
      const date = new Date(state.simTime)
      this.rings = BODIES.filter((b) => b.astro && b.id !== 'moon').map((b) => ({ id: b.id, points: orbitPath(b, date) }))
      this.ringsBasis = state.simTime
    }
    const sun = state.sun
    const ring = (pts: PlanePoint[]) => pts.map((p) => planeToLngLat(sun, p, state.rotation))
    const circle = (rM: number) =>
      Array.from({ length: 361 }, (_, i) => {
        const a = (i / 360) * Math.PI * 2
        return offsetLngLat(sun, rM * Math.cos(a), rM * Math.sin(a))
      })
    this.layer.setGuides(sun, {
      orbits: this.rings.map((r) => ({ id: r.id, path: ring(r.points) })),
      belts: BELTS.map((b) => ({
        inner: circle(kmToModelMeters(b.innerKm)),
        outer: circle(kmToModelMeters(b.outerKm)),
        innerM: kmToModelMeters(b.innerKm),
        outerM: kmToModelMeters(b.outerKm),
      })),
    })
    this.extras.updateLines()
  }

  private highlight(sel: Selection) {
    this.layer.setSelected(sel)
    this.extras.updateLines()
  }

  // ---- Labels ----------------------------------------------------------------------------

  private makeLabels() {
    for (const b of BODIES) {
      const el = document.createElement('button')
      el.className = `body-label body-label--${b.id}`
      el.innerHTML = `<span class="body-label__ring"></span><span class="body-label__name">${b.name.replace(/^The /, '')}</span>`
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        state.selected = b.id
      })
      const marker = new Marker({ element: el, anchor: 'top', offset: [0, 4] }).setLngLat(state.sun).addTo(this.map)
      this.labels.set(b.id, { marker, el })
    }
    for (const belt of BELTS) {
      const el = document.createElement('button')
      el.className = 'body-label body-label--belt'
      el.innerHTML = `<span class="body-label__name">${belt.name.replace(/^The /, '')}</span>`
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        state.selected = belt.id
      })
      const marker = new Marker({ element: el, anchor: 'center' }).setLngLat(state.sun).addTo(this.map)
      this.beltLabels.push({ id: belt.id, marker, radiusM: kmToModelMeters((belt.innerKm + belt.outerKm) / 2) })
    }
  }

  private updateLabels() {
    if (state.view === 'galaxy') this.updateGalaxyLabels()
    const hideAll = state.view !== 'solar'
    const sunPx = this.map.project([state.sun.lng, state.sun.lat])
    const earthAt = this.layer.drawn.earth
    const earthPx = earthAt ? this.map.project([earthAt.lng, earthAt.lat]) : null
    for (const [id, { marker, el }] of this.labels) {
      const at = this.layer.drawn[id as BodyId] ?? state.sun
      marker.setLngLat(at)
      const px = this.map.project([at.lng, at.lat])
      // Bodies float above the ground: hang the label just under the body, not its ground point.
      const under = this.layer.drawnPx[id as BodyId]
      marker.setOffset(under ? [under.x - px.x, under.y - px.y + 4] : [0, 4])
      let hidden = hideAll
      if (id !== 'sun') {
        const near = id === 'moon' ? earthPx : sunPx
        if (near && Math.hypot(px.x - near.x, px.y - near.y) < LABEL_CLEARANCE_PX) hidden = true
      }
      el.classList.toggle('is-hidden', hidden)
      el.classList.toggle('is-selected', state.selected === id)
    }
    // Belt labels sit on the belt to the north-east of the Sun, and hide when the belt is tiny.
    for (const b of this.beltLabels) {
      const a = Math.PI / 4
      const at = offsetLngLat(state.sun, b.radiusM * Math.cos(a), b.radiusM * Math.sin(a))
      b.marker.setLngLat(at)
      const px = this.map.project([at.lng, at.lat])
      const small = Math.hypot(px.x - sunPx.x, px.y - sunPx.y) < 90
      b.marker.getElement().classList.toggle('is-hidden', hideAll || small)
    }
    this.extras.updateLabels(hideAll, this.layer.drawn, this.layer.drawnPx, sunPx, LABEL_CLEARANCE_PX)
  }

  // ---- The clock -------------------------------------------------------------------------

  private tick(now: number) {
    const dt = Math.min(now - this.lastFrame, 250)
    this.lastFrame = now
    if (state.live) state.simTime = Date.now()
    else if (state.playing) state.simTime += dt * state.speed

    this.positions = positionsAt(new Date(state.simTime))
    const publish = now - this.lastPublish > 250
    this.extras.tick(state.simTime, publish)
    if (publish) {
      state.positions = this.positions
      this.lastPublish = now
      if (Math.abs(state.simTime - this.ringsBasis) > 4 * 365.25 * 86_400_000) this.updateRings()
    }
    if (this.map.isStyleLoaded()) this.updateLabels()
    this.raf = requestAnimationFrame(this.tick)
  }

  // ---- Camera ----------------------------------------------------------------------------

  flyHome() {
    this.map.flyTo({ center: [state.sun.lng, state.sun.lat], ...HOME_VIEW, duration: 1800 })
  }

  /** Fly to a body, close enough to see it among its neighbors. */
  flyToBody(id: BodyId) {
    const at = this.layer.drawn[id] ?? state.sun
    const d = id === 'sun' ? 0 : Math.hypot(this.positions[id].x, this.positions[id].y)
    // Zoom so the body's distance from the Sun fills roughly a third of the screen, capped close in.
    const zoom = id === 'sun' ? HOME_VIEW.zoom : id === 'moon' ? 22.5 : Math.min(21, Math.log2(4e7 / Math.max(d, 1)) - 2.2)
    // The body floats above the ground, so aim at the ground point straight behind it along the
    // line of sight: `height · tan(pitch)` further on in the direction the camera faces.
    const pitch = 55
    const ahead = (this.layer.drawnHeight[id] ?? 0) * Math.tan((pitch * Math.PI) / 180)
    const bearing = (this.map.getBearing() * Math.PI) / 180
    const center = offsetLngLat(at, ahead * Math.sin(bearing), ahead * Math.cos(bearing))
    this.map.flyTo({ center: [center.lng, center.lat], zoom, pitch, duration: 2200 })
  }

  /** Fly to an optional object, or out to see a region's rings. */
  flyToExtra(id: string) {
    const target = this.extras.flyTarget(id, this.layer.drawn)
    if (!target) return
    // Objects float above the ground: aim at the ground point straight behind along the view.
    const ahead = (this.layer.drawnHeight[id] ?? 0) * Math.tan((target.pitch * Math.PI) / 180)
    const bearing = (this.map.getBearing() * Math.PI) / 180
    const center = offsetLngLat(target.center, ahead * Math.sin(bearing), ahead * Math.cos(bearing))
    this.map.flyTo({ center: [center.lng, center.lat], zoom: target.zoom, pitch: target.pitch, duration: 2200 })
  }

  /** Zoom out far enough to see the whole solar system, out past Neptune. */
  flyOverview() {
    this.map.flyTo({ center: [state.sun.lng, state.sun.lat], zoom: 12.6, pitch: 30, bearing: 0, duration: 2200 })
  }

  // ---- Placing the Sun -------------------------------------------------------------------

  private bindPlaceSun() {
    const offer = (at: LngLat) => {
      const menu = document.createElement('div')
      menu.className = 'place-sun-menu'
      const popup = new Popup({ closeButton: false, className: 'place-sun-popup', offset: 8 })
      const add = (label: string, primary: boolean, act: () => void) => {
        const btn = document.createElement('button')
        btn.className = primary ? 'place-sun-btn' : 'place-sun-btn place-sun-btn--quiet'
        btn.textContent = label
        btn.addEventListener('click', () => {
          popup.remove()
          act()
        })
        menu.append(btn)
      }
      add('☀ Put the Sun here', true, () => moveSun(at))
      if (state.view === 'galaxy') {
        popup.setLngLat(at).setDOMContent(menu).addTo(this.map)
        return
      }
      // Turn the whole system so the selected planet (or Earth) points at this spot.
      const sel = state.selected
      const id: BodyId = sel && sel in this.positions && sel !== 'sun' ? (sel as BodyId) : 'earth'
      const name = BODIES.find((b) => b.id === id)!.name.replace(/^The /, '')
      add(`↻ Point ${name} here`, false, () => setRotation(rotationToward(state.sun, this.positions[id], at)))
      popup.setLngLat(at).setDOMContent(menu).addTo(this.map)
    }
    this.map.on('contextmenu', (e) => {
      if (state.view !== 'lap') offer(e.lngLat)
    })
    let press: number | undefined
    this.map.on('touchstart', (e) => {
      if (e.originalEvent.touches.length !== 1 || state.view === 'lap') return
      const at = e.lngLat
      press = window.setTimeout(() => offer(at), 650)
    })
    const cancel = () => window.clearTimeout(press)
    this.map.on('touchend', cancel)
    this.map.on('touchmove', cancel)
    this.map.on('movestart', cancel)
  }

  // ---- The lap to Proxima Centauri -------------------------------------------------------

  /** Proxima's distance on the map, in meters: a little more than once around the Earth. */
  static readonly proximaM = kmToModelMeters(PROXIMA.distanceLy * LIGHT_YEAR_KM)

  startLap(onDone: () => void) {
    state.view = 'lap'
    state.selected = null
    const map = this.map
    const sun = state.sun
    map.setProjection({ type: 'globe' })
    const path = greatCirclePath(sun, 90, SolarMap.proximaM, 900)
    const lap = map.getSource('lap') as GeoJSONSource
    lap.setData(emptyFC())
    map.flyTo({ center: [sun.lng, sun.lat], zoom: 1.7, pitch: 0, bearing: 0, duration: 2600 })

    const sunEl = document.createElement('div')
    sunEl.className = 'lap-dot lap-dot--sun'
    sunEl.innerHTML = '<span>☀ Your Sun</span>'
    this.lapMarkers.push(new Marker({ element: sunEl }).setLngLat(sun).addTo(map))

    map.once('moveend', () => {
      const started = performance.now()
      const duration = 7000
      const step = () => {
        const k = Math.min(1, (performance.now() - started) / duration)
        const eased = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
        const n = Math.max(2, Math.round(eased * (path.length - 1)) + 1)
        const head = path[n - 1]
        lap.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path.slice(0, n) } })
        map.jumpTo({ center: [head[0], head[1] * 0.6 + sun.lat * 0.4] })
        if (k < 1) {
          this.lapTimer = requestAnimationFrame(step)
          return
        }
        const end = path[path.length - 1]
        const endEl = document.createElement('div')
        endEl.className = 'lap-dot lap-dot--proxima'
        endEl.innerHTML = '<span>✦ Proxima Centauri</span>'
        this.lapMarkers.push(new Marker({ element: endEl }).setLngLat([end[0] - 360, end[1]]).addTo(map))
        // Come back down to show how far past the start it lands.
        map.flyTo({ center: [(sun.lng + end[0] - 360) / 2, sun.lat], zoom: 7.4, duration: 3000 })
        onDone()
      }
      this.lapTimer = requestAnimationFrame(step)
    })
  }

  endLap() {
    cancelAnimationFrame(this.lapTimer)
    this.lapMarkers.forEach((m) => m.remove())
    this.lapMarkers = []
    ;(this.map.getSource('lap') as GeoJSONSource | undefined)?.setData(emptyFC())
    this.map.setProjection({ type: 'mercator' })
    state.view = 'solar'
    this.flyHome()
  }

  // ---- Galaxy mode -----------------------------------------------------------------------

  /** Switch to the Milky Way at 1 to 100 trillion, wrapped over the globe. */
  enterGalaxy(jump = false) {
    if (state.view === 'lap') this.endLap()
    state.view = 'galaxy'
    state.selected = 'milky-way'
    this.map.setProjection({ type: 'globe' })
    if (this.map.getLayer('oort')) this.map.setLayoutProperty('oort', 'visibility', 'none')
    this.placeGalaxy()
    this.flyGalaxyOverview(jump)
  }

  exitGalaxy() {
    state.view = 'solar'
    state.selected = null
    for (const l of this.galaxyLabels) l.el.classList.add('is-hidden')
    if (this.map.getLayer('oort')) this.map.setLayoutProperty('oort', 'visibility', 'visible')
    this.map.setProjection({ type: 'mercator' })
    this.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 })
    this.flyHome()
  }

  /** Zoom out to see the whole galaxy, centered between the Sun and the galaxy's middle. */
  flyGalaxyOverview(jump = false) {
    const pl = this.placement
    if (!pl) return
    // The globe's radius on screen is 512·2^zoom / 2π px, and the galaxy covers about 0.68 of it:
    // zoom so the galaxy fills most of the screen's shorter side.
    const el = this.map.getContainer()
    const fit = Math.min(el.clientWidth - (el.clientWidth > 1000 ? 380 : 0), el.clientHeight - 140)
    const zoom = Math.log2((0.44 * fit * 2 * Math.PI) / (0.68 * 512))
    // Keep it clear of the card on the right, on screens wide enough to have room.
    const padding = { top: 0, bottom: 0, left: 0, right: el.clientWidth > 1000 ? 380 : 0 }
    const view = { center: [pl.center.lng, pl.center.lat] as [number, number], zoom, pitch: 0, bearing: 0, padding }
    if (jump) this.map.jumpTo(view)
    else this.map.flyTo({ ...view, duration: 2600 })
  }

  /** Fly so both your Sun and the landmark are on screen. */
  flyToLandmark(id: string) {
    const pl = this.placement
    const lm = LANDMARK_BY_ID[id]
    if (!pl) return
    if (id === 'sun') {
      this.map.flyTo({ center: [pl.sun.lng, pl.sun.lat], zoom: 15.5, pitch: 0, bearing: 0, duration: 2400 })
      return
    }
    const at = lm ? landmarkLngLat(pl, lm) : null
    if (!at) return
    const d = sphereDistanceM(pl.sun, at)
    const el = this.map.getContainer()
    const span = Math.min(el.clientWidth, el.clientHeight) * 0.55
    const mid = d > 3_000_000 ? at : galaxyMidpoint(pl.sun, at)
    const zoom = Math.max(1.2, Math.min(17, Math.log2((40_075_016 * Math.cos((mid.lat * Math.PI) / 180) * span) / (512 * Math.max(d, 50)))))
    this.map.flyTo({ center: [mid.lng, mid.lat], zoom, pitch: 0, bearing: 0, duration: 2600 })
  }

  private placeGalaxy() {
    this.placement = placeGalaxy(state.sun, state.rotation)
    if (!this.galaxyLabels.length) this.makeGalaxyLabels()
    for (const l of this.galaxyLabels) {
      if (l.id === 'sun') l.at = state.sun
      else if (l.arm) l.at = galaxyToLngLat(this.placement, armLabels().find((a) => a.id === l.id)!.at)
      else l.at = landmarkLngLat(this.placement, LANDMARK_BY_ID[l.id])!
      l.marker.setLngLat(l.at)
    }
    this.map.triggerRepaint()
  }

  private makeGalaxyLabels() {
    const add = (id: string, name: string, color: string, arm: boolean) => {
      const el = document.createElement(arm ? 'div' : 'button')
      el.className = `galaxy-label${arm ? ' galaxy-label--arm' : ''}${id === 'sun' ? ' galaxy-label--sun' : ''} is-hidden`
      el.style.setProperty('--dot', color)
      el.innerHTML = arm ? `<span>${name}</span>` : `<span class="galaxy-label__dot"></span><span class="galaxy-label__name">${name}</span>`
      if (!arm)
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          state.selected = id
        })
      const marker = new Marker({ element: el, anchor: arm ? 'center' : 'left', offset: arm ? [0, 0] : [-5, 0] })
        .setLngLat(state.sun)
        .addTo(this.map)
      this.galaxyLabels.push({ id, marker, el, at: state.sun, arm })
    }
    add('sun', '☀ Your Sun', '#ffd27a', false)
    for (const lm of LANDMARKS) if (!lm.offEarth) add(lm.id, lm.name, lm.color, false)
    for (const a of armLabels()) add(a.id, a.name, '', true)
  }

  /** Show the labels that fit: the Sun first, then the big things, then the near stars. */
  private updateGalaxyLabels() {
    const center = this.map.getCenter()
    const zoom = this.map.getZoom()
    // On the globe only about a hemisphere faces the camera.
    const horizon = zoom < 5 ? 0.42 * 40_075_016 * 0.5 : Infinity
    const shown: { x: number; y: number; w: number }[] = []
    const order = [...this.galaxyLabels].sort((a, b) => rank(a.id) - rank(b.id))
    for (const l of order) {
      let hidden = sphereDistanceM(center, l.at) > horizon || (l.arm && zoom > 5.5)
      const px = this.map.project([l.at.lng, l.at.lat])
      const w = l.arm ? 150 : 24 + l.el.textContent!.length * 7
      if (!hidden) {
        const x = l.arm ? px.x - w / 2 : px.x
        hidden = shown.some((s) => Math.abs(s.y - px.y) < 18 && x < s.x + s.w && x + w > s.x)
        if (!hidden) shown.push({ x, y: px.y, w })
      }
      l.el.classList.toggle('is-hidden', hidden)
      l.el.classList.toggle('is-selected', state.selected === l.id)
    }
  }

  destroy() {
    this.extras.destroy()
    cancelAnimationFrame(this.raf)
    this.stopWatch()
    this.map.remove()
  }
}

/** Label priority in galaxy mode: lower shows first. */
function rank(id: string): number {
  if (id === 'sun') return 0
  if (id === 'sgr-a') return 1
  const lm = LANDMARK_BY_ID[id]
  // Far things are big things: show them before the crowd of near stars.
  return lm ? 10 - Math.log10(lyToGalaxyMeters(lm.distanceLy)) : 5
}

/** The point halfway between two points along the ground. */
function galaxyMidpoint(a: LngLat, b: LngLat): LngLat {
  return { lng: (a.lng + b.lng) / 2, lat: (a.lat + b.lat) / 2 }
}

function emptyFC(): FeatureCollection {
  return { type: 'FeatureCollection', features: [] }
}

