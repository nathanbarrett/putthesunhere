// A MapLibre custom layer that draws the Sun, planets, orbit rings and belts with three.js,
// inside the map's own 3D scene: they tilt with the camera and hide behind buildings. The whole
// system floats PLANE_HEIGHT_M above the ground, so the rings clear one-story buildings.
//
// Each frame the render origin is moved to the map's center, so every position three.js sees
// is a few kilometers at most and 32-bit floats stay precise down to a marble at full zoom.
// Three.js world axes: x = east, y = up, z = south, in meters.

import * as THREE from 'three'
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MlMap } from 'maplibre-gl'
import { BODIES, type Body, type BodyId } from '../data/bodies'
import { kmToModelMeters } from '../lib/scale'
import { metersPerPixel, planeToLngLat, type LngLat } from '../lib/geo'
import type { Positions } from '../lib/ephemeris'
import { createGlowMaterial, createGroundLightMaterial, createSunMaterial } from './materials'
import { createRingGeometry } from './saturnRings'
import { GuideLine, beltFill, type LineStyle } from './guides'
import type { PlanePoint } from '../lib/geo'
import { AU_KM } from '../lib/scale'

/**
 * Height of the orbital plane above the ground, in meters: just above most one-story buildings
 * (OpenMapTiles gives an untagged building 5 m, a one-level one 3.66 m). Bodies are centered on
 * it; an enlarged body bigger than that rests on the ground instead.
 */
export const PLANE_HEIGHT_M = 7

const ORBIT_STYLE: LineStyle = { color: '#c8d3f0', opacity: 0.45, widthPx: 1.2 }
const ORBIT_SELECTED: LineStyle = { color: '#ffd27a', opacity: 0.95, widthPx: 2.2 }
const BELT_EDGE: LineStyle = { color: '#9aa7c7', opacity: 0.35, widthPx: 1, dashPx: 5 }

export type Guides = {
  orbits: { id: BodyId; path: LngLat[] }[]
  belts: { inner: LngLat[]; outer: LngLat[]; innerM: number; outerM: number }[]
}

/** An optional object to draw this frame: a spacecraft, a dwarf planet, a comet. */
export type ExtraDraw = {
  id: string
  /** Model meters from the Sun, before rotation. */
  plane: PlanePoint
  color: string
  shape: 'craft' | 'rock' | 'comet'
  /** True radius on the map, in meters (spacecraft are nanometers: effectively 0). */
  radiusM: number
}

/** A line for an optional object or region: a trail, an orbit, a ring. */
export type ExtraLine = { key: string; path: LngLat[]; style: LineStyle }

export type SceneInputs = {
  sun: LngLat
  positions: Positions
  extras: ExtraDraw[]
  simTimeMs: number
  trueSize: boolean
  hidden: boolean
  /** Degrees the whole system is turned clockwise around the Sun. */
  rotationDeg: number
}

/** Screen sizes for the enlarged ("findable") mode, as a radius in CSS pixels. */
const SUN_ICON_PX = 16
const PLANET_ICON_PX = 7
const MOON_ICON_PX = 3.5
const EXTRA_ICON_PX = 4.5
/** Model meters per AU. */
const AU_M = kmToModelMeters(AU_KM)

type ExtraNode = { group: THREE.Group; body: THREE.Mesh; tail?: THREE.Mesh }

type PlanetNode = {
  body: Body
  group: THREE.Group
  spin: THREE.Object3D
  radiusM: number
}

export class SpaceLayer implements CustomLayerInterface {
  readonly id = 'space'
  readonly type = 'custom' as const
  readonly renderingMode = '3d' as const

  /** Where each body is drawn this frame (ground point under its center), for the labels. */
  readonly drawn: Partial<Record<string, LngLat>> = {}
  /** The screen point (CSS px) just under each body as drawn, for the labels. */
  readonly drawnPx: Partial<Record<string, { x: number; y: number }>> = {}
  /** Height of each body's center above the ground, in meters. */
  readonly drawnHeight: Partial<Record<string, number>> = {}

  private map!: MlMap
  private renderer!: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.Camera()
  private sunMesh!: THREE.Mesh
  private sunMaterial!: THREE.ShaderMaterial
  private sunGhost!: THREE.Mesh
  private glow!: THREE.Mesh
  private glowMaterial!: THREE.ShaderMaterial
  private ground!: THREE.Mesh
  private light = new THREE.PointLight(0xfff1dc, Math.PI * 1.15, 0, 0)
  private planets: PlanetNode[] = []
  private textures = new THREE.TextureLoader()
  private startedAt = performance.now()
  private readonly sunRadiusM = kmToModelMeters(BODIES[0].diameterKm) / 2
  /** Rings and belts, in meters around the Sun they were built for (guideSun). */
  private guides = new THREE.Group()
  private guideSun: LngLat | null = null
  private orbitLines = new Map<BodyId, GuideLine>()
  private beltEdges: GuideLine[] = []
  private beltFills: THREE.Mesh[] = []
  private selected: string | null = null
  private extraLines = new Map<string, GuideLine>()
  private extraNodes = new Map<string, ExtraNode>()

  constructor(private inputs: () => SceneInputs) {}

  onAdd(map: MlMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true })
    this.renderer.autoClear = false

    const lowDetail = matchMedia('(max-width: 700px)').matches || (navigator.hardwareConcurrency ?? 8) <= 4

    this.sunMaterial = createSunMaterial(lowDetail)
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, lowDetail ? 48 : 96, lowDetail ? 32 : 64), this.sunMaterial)
    this.glowMaterial = createGlowMaterial()
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.glowMaterial)
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(1, 96), createGroundLightMaterial())
    this.ground.rotation.x = -Math.PI / 2
    this.ground.renderOrder = -1
    this.glow.renderOrder = 2
    // X-ray pass: wherever a building hides the Sun, draw a soft ghost of it, so a Sun placed at
    // an address (often inside a building) can always be found.
    this.sunGhost = new THREE.Mesh(
      this.sunMesh.geometry,
      new THREE.MeshBasicMaterial({
        color: 0xffa040,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        depthFunc: THREE.GreaterDepth,
      }),
    )
    this.sunGhost.renderOrder = 3
    this.scene.add(this.sunMesh, this.sunGhost, this.glow, this.ground, this.light, new THREE.AmbientLight(0x8899bb, 0.08))

    for (const body of BODIES) {
      if (body.id === 'sun') continue
      this.planets.push(this.makePlanet(body, lowDetail))
    }
    for (const o of [this.sunMesh, this.sunGhost, this.glow, this.ground]) o.frustumCulled = false
    this.scene.add(this.guides)
  }

  /** Rebuild the orbit rings and belts: paths as lng/lat, so they match the bodies exactly. */
  setGuides(sun: LngLat, guides: Guides) {
    this.guideSun = sun
    const base = MercatorCoordinate.fromLngLat(sun, 0)
    const s = base.meterInMercatorCoordinateUnits()
    const toSun = (p: LngLat) => {
      const m = MercatorCoordinate.fromLngLat(p, 0)
      return new THREE.Vector3((m.x - base.x) / s, PLANE_HEIGHT_M, (m.y - base.y) / s)
    }
    for (const o of guides.orbits) {
      const pts = o.path.map(toSun)
      const line = this.orbitLines.get(o.id)
      if (line) line.setPoints(pts)
      else {
        const l = new GuideLine(pts, o.id === this.selected ? ORBIT_SELECTED : ORBIT_STYLE)
        this.orbitLines.set(o.id, l)
        this.guides.add(l)
      }
    }
    guides.belts.forEach((b, i) => {
      for (const [j, path] of [b.inner, b.outer].entries()) {
        const k = i * 2 + j
        const pts = path.map(toSun)
        if (this.beltEdges[k]) this.beltEdges[k].setPoints(pts)
        else {
          this.beltEdges[k] = new GuideLine(pts, BELT_EDGE)
          this.guides.add(this.beltEdges[k])
        }
      }
      if (!this.beltFills[i]) {
        this.beltFills[i] = beltFill(b.innerM, b.outerM, PLANE_HEIGHT_M)
        this.guides.add(this.beltFills[i])
      }
    })
  }

  /** Replace the lines for optional objects and regions (trails, orbits, rings), by key. */
  setExtraLines(lines: ExtraLine[]) {
    if (!this.guideSun) return
    const base = MercatorCoordinate.fromLngLat(this.guideSun, 0)
    const s = base.meterInMercatorCoordinateUnits()
    const toSun = (p: LngLat) => {
      const m = MercatorCoordinate.fromLngLat(p, 0)
      return new THREE.Vector3((m.x - base.x) / s, PLANE_HEIGHT_M, (m.y - base.y) / s)
    }
    const keep = new Set<string>()
    for (const l of lines) {
      keep.add(l.key)
      const pts = l.path.map(toSun)
      const line = this.extraLines.get(l.key)
      if (line) {
        line.setPoints(pts)
        line.setStyle(l.style)
      } else {
        const g = new GuideLine(pts, l.style)
        this.extraLines.set(l.key, g)
        this.guides.add(g)
      }
    }
    for (const [key, line] of this.extraLines) {
      if (keep.has(key)) continue
      this.guides.remove(line)
      line.dispose()
      this.extraLines.delete(key)
    }
  }

  private extraNode(e: ExtraDraw): ExtraNode {
    let node = this.extraNodes.get(e.id)
    if (node) return node
    const color = new THREE.Color(e.color)
    const geo = e.shape === 'craft' ? new THREE.OctahedronGeometry(1) : new THREE.SphereGeometry(1, 32, 16)
    // Spacecraft and comets glow a little, so they read even on their night side.
    const material = new THREE.MeshLambertMaterial({
      color,
      emissive: color,
      emissiveIntensity: e.shape === 'rock' ? 0.04 : e.shape === 'comet' ? 0.6 : 0.3,
    })
    const body = new THREE.Mesh(geo, material)
    body.frustumCulled = false
    const group = new THREE.Group()
    group.add(body)
    node = { group, body }
    if (e.shape === 'comet') {
      // A soft cone with its point at the comet, opening away from the Sun.
      const cone = new THREE.ConeGeometry(1, 1, 24, 8, true)
      cone.translate(0, -0.5, 0)
      // Bright at the head, fading to nothing at the far end (additive, so dark is clear).
      const pos = cone.getAttribute('position')
      const colors = new Float32Array(pos.count * 3)
      const head = new THREE.Color(0xbfe6ff)
      for (let i = 0; i < pos.count; i++) {
        const fade = Math.pow(1 + pos.getY(i), 2)
        colors.set([head.r * fade, head.g * fade, head.b * fade], i * 3)
      }
      cone.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      const tail = new THREE.Mesh(
        cone,
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      )
      tail.frustumCulled = false
      this.scene.add(tail)
      node.tail = tail
    }
    this.scene.add(group)
    this.extraNodes.set(e.id, node)
    return node
  }

  /** Highlight the selected body's orbit. */
  setSelected(id: string | null) {
    this.selected = id
    for (const [bodyId, line] of this.orbitLines) line.setStyle(bodyId === id ? ORBIT_SELECTED : ORBIT_STYLE)
  }

  private makePlanet(body: Body, lowDetail: boolean): PlanetNode {
    const material = new THREE.MeshLambertMaterial({ color: body.color })
    if (body.texture) {
      this.textures.load(`/textures/${body.texture}`, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 4
        material.map = tex
        material.color.set(0xffffff)
        material.needsUpdate = true
      })
    }
    const seg = lowDetail ? 32 : 64
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, seg, seg / 2), material)
    mesh.frustumCulled = false
    const spin = new THREE.Object3D()
    spin.add(mesh)
    const group = new THREE.Group()
    group.add(spin)
    group.rotation.z = (body.tiltDeg * Math.PI) / 180
    if (body.id === 'saturn') spin.add(this.makeSaturnRings())
    this.scene.add(group)
    return { body, group, spin, radiusM: kmToModelMeters(body.diameterKm) / 2 }
  }

  private makeSaturnRings(): THREE.Mesh {
    const material = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0.95,
    })
    this.textures.load('/textures/2k_saturn_ring_alpha.png', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      material.map = tex
      material.needsUpdate = true
    })
    const ring = new THREE.Mesh(createRingGeometry(), material)
    ring.frustumCulled = false
    return ring
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const input = this.inputs()
    if (input.hidden || this.map.getProjection()?.type === 'globe') return

    // Render origin: the map center, in mercator units, with meters as the local unit.
    const center = this.map.getCenter()
    const origin = MercatorCoordinate.fromLngLat(center, 0)
    const s = origin.meterInMercatorCoordinateUnits()
    const local = new THREE.Matrix4()
      .makeTranslation(origin.x, origin.y, 0)
      .scale(new THREE.Vector3(s, -s, s))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
    this.camera.projectionMatrix = new THREE.Matrix4()
      .fromArray(args.defaultProjectionData.mainMatrix as ArrayLike<number> as number[])
      .multiply(local)
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()

    // Camera position in local meters: the point the projection sends to infinity.
    const eye = new THREE.Vector4(0, 0, 1, 0).applyMatrix4(this.camera.projectionMatrixInverse)
    const cameraPos = new THREE.Vector3(eye.x / eye.w, eye.y / eye.w, eye.z / eye.w)

    const toLocal = (p: LngLat, up: number) => {
      const m = MercatorCoordinate.fromLngLat(p, 0)
      return new THREE.Vector3((m.x - origin.x) / s, up, (m.y - origin.y) / s)
    }

    const mpp = metersPerPixel(center.lat, this.map.getZoom())
    const pos = input.positions
    const sunR = input.trueSize ? this.sunRadiusM : Math.max(this.sunRadiusM, Math.min(SUN_ICON_PX * mpp, 20))

    // Rings and belts: built in meters around the Sun, placed and scaled into local meters.
    if (this.guideSun) {
      const g = MercatorCoordinate.fromLngLat(this.guideSun, 0)
      const k = g.meterInMercatorCoordinateUnits() / s
      this.guides.position.set((g.x - origin.x) / s, 0, (g.y - origin.y) / s)
      this.guides.scale.set(k, 1, k)
      const canvas = this.map.getCanvas()
      const dpr = canvas.width / Math.max(1, canvas.clientWidth)
      for (const l of this.orbitLines.values()) l.update(canvas.width, canvas.height, dpr, mpp)
      for (const l of this.beltEdges) l.update(canvas.width, canvas.height, dpr, mpp)
      for (const l of this.extraLines.values()) l.update(canvas.width, canvas.height, dpr, mpp)
    }

    // Screen point (CSS px) of a local position, for the labels.
    const canvasEl = this.map.getCanvas()
    const screenOf = (v: THREE.Vector3) => {
      const c = new THREE.Vector4(v.x, v.y, v.z, 1).applyMatrix4(this.camera.projectionMatrix)
      if (c.w <= 0) return undefined
      return { x: ((c.x / c.w + 1) / 2) * canvasEl.clientWidth, y: ((1 - c.y / c.w) / 2) * canvasEl.clientHeight }
    }

    // The Sun, centered on the plane, or resting on the ground when it's drawn bigger than that.
    const sunY = Math.max(PLANE_HEIGHT_M, sunR)
    const sunCenter = toLocal(input.sun, sunY)
    this.drawnHeight.sun = sunY
    this.drawnPx.sun = screenOf(toLocal(input.sun, sunY - sunR))
    this.sunMesh.position.copy(sunCenter)
    this.sunMesh.scale.setScalar(sunR)
    this.sunGhost.position.copy(sunCenter)
    this.sunGhost.scale.setScalar(sunR)
    this.sunMaterial.uniforms.uTime.value = (performance.now() - this.startedAt) / 1000
    this.sunMaterial.uniforms.uCameraPos.value.copy(cameraPos)
    this.light.position.copy(sunCenter)
    this.drawn.sun = input.sun

    const glowR = sunR * 3.2
    this.glow.position.copy(sunCenter)
    this.glow.scale.setScalar(glowR * 2)
    this.glow.lookAt(cameraPos)
    this.glowMaterial.uniforms.uInner.value = sunR / glowR

    const poolR = Math.max(30, Math.min(sunR * 40, 240))
    this.ground.position.copy(toLocal(input.sun, 0.02))
    this.ground.scale.setScalar(poolR)

    // Planets: at their true positions, enlarged unless true size is on.
    const t = input.simTimeMs / 1000
    let earthR = 0
    for (const node of this.planets) {
      const id = node.body.id
      let r = node.radiusM
      let at: LngLat
      if (id === 'moon') {
        const off = pos.moonOffset
        let dist = Math.hypot(off.x, off.y)
        if (!input.trueSize) {
          r = Math.max(r, Math.min(MOON_ICON_PX * mpp, 0.08 * Math.hypot(pos.earth.x, pos.earth.y)))
          dist = Math.max(dist, earthR * 1.8 + r * 1.5)
        }
        const k = dist / Math.hypot(off.x, off.y)
        at = planeToLngLat(input.sun, { x: pos.earth.x + off.x * k, y: pos.earth.y + off.y * k }, input.rotationDeg)
      } else {
        const p = pos[id]
        if (!input.trueSize) r = Math.max(r, Math.min(PLANET_ICON_PX * mpp, 0.2 * Math.hypot(p.x, p.y)))
        if (id === 'earth') earthR = r
        at = planeToLngLat(input.sun, p, input.rotationDeg)
      }
      this.drawn[id] = at
      const y = Math.max(PLANE_HEIGHT_M, r)
      this.drawnHeight[id] = y
      this.drawnPx[id] = screenOf(toLocal(at, y - r))
      node.group.position.copy(toLocal(at, y))
      node.group.scale.setScalar(r)
      node.spin.rotation.y = ((t / (node.body.rotationHours * 3600)) % 1) * Math.PI * 2
    }

    // Optional objects: enlarged like the planets, centered on the plane.
    for (const node of this.extraNodes.values()) {
      node.group.visible = false
      if (node.tail) node.tail.visible = false
    }
    const sunLocal = toLocal(input.sun, PLANE_HEIGHT_M)
    for (const e of input.extras) {
      const node = this.extraNode(e)
      const dist = Math.hypot(e.plane.x, e.plane.y)
      let r = e.radiusM
      if (!input.trueSize) r = Math.max(r, Math.min(EXTRA_ICON_PX * mpp, 0.2 * Math.max(dist, 1)))
      const at = planeToLngLat(input.sun, e.plane, input.rotationDeg)
      this.drawn[e.id] = at
      const y = Math.max(PLANE_HEIGHT_M, r)
      this.drawnHeight[e.id] = y
      const center = toLocal(at, y)
      this.drawnPx[e.id] = screenOf(toLocal(at, y - r))
      node.group.visible = r > 0
      node.group.position.copy(center)
      node.group.scale.setScalar(Math.max(r, 1e-9))
      node.group.rotation.y = t * 0.6
      // Comets grow a tail inside about 5 AU, longer the closer they are to the Sun.
      const au = dist / AU_M
      if (node.tail && au < 5 && r > 0) {
        const away = center.clone().sub(sunLocal).setY(0).normalize()
        const length = Math.min(dist * 0.6, r * 10 * Math.min(6, 1.5 / Math.max(au, 0.1)))
        node.tail.visible = true
        node.tail.position.copy(center)
        node.tail.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), away)
        node.tail.scale.set(r * 2.2, length, r * 2.2)
      }
    }

    this.renderer.resetState()
    this.renderer.render(this.scene, this.camera)
    this.map.triggerRepaint()
  }

  onRemove() {
    for (const l of [...this.orbitLines.values(), ...this.beltEdges, ...this.extraLines.values()]) l.dispose()
    this.renderer.dispose()
  }
}
