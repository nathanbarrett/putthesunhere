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

export type SceneInputs = {
  sun: LngLat
  positions: Positions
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
  readonly drawn: Partial<Record<BodyId, LngLat>> = {}
  /** The screen point (CSS px) just under each body as drawn, for the labels. */
  readonly drawnPx: Partial<Record<BodyId, { x: number; y: number }>> = {}
  /** Height of each body's center above the ground, in meters. */
  readonly drawnHeight: Partial<Record<BodyId, number>> = {}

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

    this.renderer.resetState()
    this.renderer.render(this.scene, this.camera)
    this.map.triggerRepaint()
  }

  onRemove() {
    for (const l of [...this.orbitLines.values(), ...this.beltEdges]) l.dispose()
    this.renderer.dispose()
  }
}
