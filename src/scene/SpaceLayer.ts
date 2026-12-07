// A MapLibre custom layer that draws the Sun and planets with three.js, inside the map's own
// 3D scene: they sit on the ground, tilt with the camera and hide behind buildings.
//
// Each frame the render origin is moved to the map's center, so every position three.js sees
// is a few kilometers at most and 32-bit floats stay precise down to a marble at full zoom.
// Three.js world axes: x = east, y = up, z = south, in meters.

import * as THREE from 'three'
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MlMap } from 'maplibre-gl'
import { BODIES, type Body, type BodyId } from '../data/bodies'
import { kmToModelMeters } from '../lib/scale'
import { metersPerPixel, offsetLngLat, type LngLat } from '../lib/geo'
import type { Positions } from '../lib/ephemeris'
import { createGlowMaterial, createGroundLightMaterial, createSunMaterial } from './materials'

export type SceneInputs = {
  sun: LngLat
  positions: Positions
  simTimeMs: number
  trueSize: boolean
  hidden: boolean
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
    // Inner and outer edges of the main rings in Saturn radii (C ring to A ring).
    const inner = 1.24
    const outer = 2.27
    const geo = new THREE.RingGeometry(inner, outer, 128, 1)
    const pos = geo.attributes.position
    const uv = geo.attributes.uv
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
      uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5)
    }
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
    const ring = new THREE.Mesh(geo, material)
    ring.rotation.x = -Math.PI / 2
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

    // The Sun, resting on the ground.
    const sunCenter = toLocal(input.sun, sunR)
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
        at = offsetLngLat(input.sun, pos.earth.x + off.x * k, pos.earth.y + off.y * k)
      } else {
        const p = pos[id]
        if (!input.trueSize) r = Math.max(r, Math.min(PLANET_ICON_PX * mpp, 0.2 * Math.hypot(p.x, p.y)))
        if (id === 'earth') earthR = r
        at = offsetLngLat(input.sun, p.x, p.y)
      }
      this.drawn[id] = at
      node.group.position.copy(toLocal(at, r))
      node.group.scale.setScalar(r)
      node.spin.rotation.y = ((t / (node.body.rotationHours * 3600)) % 1) * Math.PI * 2
    }

    this.renderer.resetState()
    this.renderer.render(this.scene, this.camera)
    this.map.triggerRepaint()
  }

  onRemove() {
    this.renderer.dispose()
  }
}
