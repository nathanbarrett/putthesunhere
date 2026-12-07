// The little 3D stage in each info card: the body, textured and lit, standing next to its
// everyday object at exactly the same scale, with soft shadows. Drag to look around.

import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import type { Body } from '../../data/bodies'
import { kmToModelMeters } from '../../lib/scale'
import { createSunMaterial } from '../materials'
import { createRingGeometry, RING_OUTER } from '../saturnRings'
import { buildObject } from './objects'

/** Scene units per "height" of the tallest thing on stage. */
const STAGE = 1

export class CompareScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100)
  private controls: OrbitControls
  private stage = new THREE.Group()
  private spinner: THREE.Object3D | null = null
  private sunMaterial: THREE.ShaderMaterial | null = null
  private textures = new THREE.TextureLoader()
  private raf = 0
  private resize: ResizeObserver
  private started = performance.now()
  private disposables: { dispose(): void }[] = []

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environment = env
    this.scene.environmentIntensity = 0.45
    this.disposables.push(env, pmrem)

    // A warm key light from the upper left, like the Sun, and a cool rim from behind.
    const key = new THREE.DirectionalLight(0xfff1de, 3.2)
    key.position.set(-2.2, 2.6, 2.2)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.radius = 6
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.01
    const cam = key.shadow.camera as THREE.OrthographicCamera
    cam.left = cam.bottom = -1.6
    cam.right = cam.top = 1.6
    cam.near = 0.1
    cam.far = 10
    const rim = new THREE.DirectionalLight(0x9fb8ff, 1.1)
    rim.position.set(2, 1.2, -2.5)
    this.scene.add(key, rim)

    // The floor: catches shadows, plus a soft pool of light under the pair.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.45 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1.6, 64), new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, depthWrite: false }))
    pool.rotation.x = -Math.PI / 2
    pool.position.y = -0.0005
    this.scene.add(pool, floor, this.stage)

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.enablePan = false
    this.controls.minPolarAngle = 0.25
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06
    this.controls.rotateSpeed = 0.6

    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(canvas)
    this.tick = this.tick.bind(this)
    this.raf = requestAnimationFrame(this.tick)
  }

  /** Put a body and its comparison object on stage. */
  show(body: Body) {
    this.stage.clear()
    this.spinner = null
    this.sunMaterial = null

    const bodyM = kmToModelMeters(body.diameterKm)
    const objM = body.compare.sizeM
    // Scene units per meter: the taller of the two stands STAGE tall.
    const k = STAGE / Math.max(bodyM, objM)
    const bodyR = (bodyM * k) / 2
    const obj = buildObject(body.compare.art, objM * k)
    const objBox = new THREE.Box3().setFromObject(obj)
    const objW = objBox.max.x - objBox.min.x
    const bodyW = body.id === 'saturn' ? bodyR * RING_OUTER * 2 * 0.9 : bodyR * 2
    const gap = Math.max(0.18, 0.22 * Math.max(bodyW, objW))

    const planet = this.buildBody(body, bodyR)
    planet.position.x = -(gap / 2 + bodyW / 2)
    obj.position.x = gap / 2 + objW / 2 - (objBox.min.x + objW / 2)
    this.stage.add(planet, obj)
    this.fit()
  }

  private buildBody(body: Body, r: number): THREE.Object3D {
    const group = new THREE.Group()
    group.position.y = r
    const spin = new THREE.Group()
    group.add(spin)
    group.rotation.z = (Math.min(body.tiltDeg, 180 - body.tiltDeg) * Math.PI) / 180
    const geo = new THREE.SphereGeometry(r, 96, 64)

    if (body.id === 'sun') {
      this.sunMaterial = createSunMaterial(false)
      spin.add(new THREE.Mesh(geo, this.sunMaterial))
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
      )
      glow.scale.setScalar(r * 3.4)
      group.add(glow)
      // The Sun lights its neighbor too.
      const light = new THREE.PointLight(0xffb060, 2.5, r * 8, 1.5)
      group.add(light)
      group.rotation.z = 0
    } else {
      const material = new THREE.MeshStandardMaterial({ color: body.color, roughness: 0.92, metalness: 0 })
      if (body.texture) {
        this.textures.load(`/textures/${body.texture}`, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = 8
          material.map = tex
          material.color.set(0xffffff)
          material.needsUpdate = true
        })
      }
      const mesh = new THREE.Mesh(geo, material)
      mesh.castShadow = true
      mesh.receiveShadow = true
      spin.add(mesh)
      if (body.id === 'saturn') {
        const ringMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, roughness: 0.8, depthWrite: false })
        this.textures.load('/textures/2k_saturn_ring_alpha.png', (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace
          ringMat.map = tex
          ringMat.needsUpdate = true
        })
        const ring = new THREE.Mesh(createRingGeometry(), ringMat)
        ring.scale.setScalar(r)
        ring.castShadow = true
        group.add(ring)
        // Lift Saturn so its tilted rings clear the floor.
        group.position.y = Math.max(r, Math.sin(group.rotation.z) * r * RING_OUTER) * 1.03
      }
    }
    this.spinner = spin
    return group
  }

  /** Aim the camera so both objects fill the frame, a little from above. */
  private fit() {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const box = new THREE.Box3().setFromObject(this.stage)
    if (box.isEmpty()) return
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const vFov = (this.camera.fov * Math.PI) / 180
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect)
    const dist = Math.max(size.y / 2 / Math.tan(vFov / 2), size.x / 2 / Math.tan(hFov / 2)) * 1.12 + size.z / 2
    const elev = 0.22
    this.camera.position.set(center.x, center.y + Math.sin(elev) * dist, Math.cos(elev) * dist)
    this.controls.target.copy(center)
    this.controls.minDistance = dist * 0.6
    this.controls.maxDistance = dist * 1.8
    this.controls.update()
  }

  private tick(now: number) {
    this.raf = requestAnimationFrame(this.tick)
    if (!this.canvas.isConnected) return
    if (this.spinner) this.spinner.rotation.y = ((now - this.started) / 1000) * 0.25
    if (this.sunMaterial) {
      this.sunMaterial.uniforms.uTime.value = (now - this.started) / 1000
      this.sunMaterial.uniforms.uCameraPos.value.copy(this.camera.position)
    }
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.resize.disconnect()
    this.controls.dispose()
    this.disposables.forEach((d) => d.dispose())
    this.renderer.dispose()
  }
}

function radialTexture(stops: [number, string][]): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (const [o, col] of stops) grad.addColorStop(o, col)
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function poolTexture() {
  return radialTexture([
    [0, 'rgba(120,135,170,0.22)'],
    [0.6, 'rgba(90,100,130,0.08)'],
    [1, 'rgba(0,0,0,0)'],
  ])
}

function glowTexture() {
  return radialTexture([
    [0, 'rgba(255,220,150,0.9)'],
    [0.3, 'rgba(255,160,60,0.45)'],
    [1, 'rgba(255,100,20,0)'],
  ])
}
