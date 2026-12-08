// The planet and its everyday counterpart share a scale and a small studio stage.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Body } from '../../data/bodies'
import { kmToModelMeters } from '../../lib/scale'
import { createSunMaterial } from '../materials'
import { createRingGeometry, RING_OUTER } from '../saturnRings'
import { buildObject } from './objects'

export class CompareScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(12, 1, 0.01, 40)
  private controls: OrbitControls
  private stage = new THREE.Group()
  private key = new THREE.DirectionalLight(0xfff6e9, 2.8)
  private spinner = new THREE.Group()
  private sunMaterial: THREE.ShaderMaterial | null = null
  private textures = new THREE.TextureLoader()
  private raf = 0
  private resize: ResizeObserver
  private started = 0
  private frameWidth = 1
  private frameHeight = 1
  private distance = 9

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2))
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // The only moving geometry is a sphere spinning in place.
    this.renderer.shadowMap.autoUpdate = false
    const key = this.key
    key.position.set(-2.4, 3.5, 2.1)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.radius = 3
    key.shadow.bias = -0.00035
    key.shadow.normalBias = 0.003
    const cam = key.shadow.camera
    cam.left = cam.bottom = -1.8
    cam.right = cam.top = 1.8
    cam.near = 0.1
    cam.far = 10
    const rim = new THREE.DirectionalLight(0xc4dfff, 1.6)
    rim.position.set(2.4, 1.7, -3)
    const fill = new THREE.HemisphereLight(0xfffaf0, 0xb3bdcd, 1.16)
    this.scene.add(key, rim, fill, this.stage)

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.enablePan = false
    this.controls.minPolarAngle = 0.25
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06
    this.controls.rotateSpeed = 0.6
    this.controls.addEventListener('change', () => this.framePair())

    this.resize = new ResizeObserver(() => this.fit())
    this.resize.observe(canvas)
    this.tick = this.tick.bind(this)
    this.raf = requestAnimationFrame(this.tick)
  }

  show(body: Body, relativeTo?: Body) {
    this.clearStage()
    this.started = performance.now()
    this.spinner = new THREE.Group()
    this.sunMaterial = null

    const { art, sizeM } = body.compare
    const bodyM = kmToModelMeters(body.diameterKm)
    // On Earth's card both rows use the same scale and column centers.
    const reference = relativeTo ?? body
    const referenceM = kmToModelMeters(reference.diameterKm)
    const k = 1 / Math.max(referenceM, reference.compare.sizeM)
    const r = (bodyM * k) / 2
    const size = sizeM * k
    const planet = this.buildBody(body, r)
    const obj = buildObject(art, size)
    const objBox = new THREE.Box3().setFromObject(obj, true)
    const bodyWidth = body.id === 'saturn' ? 2 * r * RING_OUTER * Math.cos(planet.rotation.z) : referenceM * k
    const objWidth = relativeTo ? reference.compare.sizeM * k : objBox.max.x - objBox.min.x
    const gap = body.id === 'saturn' ? 0.1 : 0.28
    const width = bodyWidth + gap + objWidth
    planet.position.x = -(gap + objWidth) / 2
    obj.position.x = (gap + bodyWidth) / 2 - (objBox.max.x + objBox.min.x) / 2
    this.stage.add(planet, obj)

    const sun = body.id === 'sun'
    const flat = art === 'sesame' || art === 'rice'
    let elev = sun ? 0.37 : 0.29
    if (art === 'sesame') elev = 0.68
    if (art === 'rice') {
      // Look down on the grains while keeping the Moon's near side in view.
      elev = 0.91
      planet.rotation.x = -elev
    }
    this.frameWidth = width * (sun ? 1.05 : 1.12)
    this.frameHeight = relativeTo ? 1.33 / 2 : sun ? 1.45 : 1.33

    // A long lens keeps the diameters comparable. The table runs away from
    // the viewer with its near edge roughly abreast of the Sun.
    this.distance = sun ? 5.2 : 9
    if (sun) obj.position.z = -0.78
    this.controls.minDistance = this.distance * 0.6
    this.controls.maxDistance = this.distance * 1.8
    if (sun) this.controls.target.set(-0.14, 0.39, -0.38)
    else this.controls.target.set(0, art === 'rice' ? 0.3 * size : 0.48, 0)
    this.camera.position.set(0, Math.sin(elev), Math.cos(elev)).multiplyScalar(this.distance).add(this.controls.target)
    this.controls.update()
    this.fit()

    // Soft contact shadows anchor the objects without a hard edge across the backdrop.
    const left = footprint(planet.position.x, 2 * r, 2 * r, sun)
    const depth = flat ? objBox.max.z - objBox.min.z : size * (sun ? 1.6 : 1)
    const right = footprint(obj.position.x, size, depth, false, flat)
    right.position.z = obj.position.z
    if (sun) {
      right.rotation.z = obj.rotation.y
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6),
        new THREE.ShadowMaterial({ opacity: 0.19, depthWrite: false }))
      floor.receiveShadow = true
      floor.rotation.x = -Math.PI / 2
      const softbox = new THREE.PointLight(0xb6d8ff, 2.05, 3.5)
      softbox.position.set(0.22, 1.41, -2.18)
      this.stage.add(floor, softbox)
    }
    if (art === 'marble') {
      // A pool of refracted light on the far side of the glass.
      const map = radialTexture([
        [0, 'rgba(175,242,255,0.47)'],
        [0.33, 'rgba(74,190,216,0.25)'],
        [1, 'rgba(43,129,213,0)'],
      ])
      const light = new THREE.Mesh(new THREE.PlaneGeometry(0.63 * size, 0.45 * size),
        new THREE.MeshBasicMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))
      light.rotation.x = -Math.PI / 2
      light.position.set(obj.position.x + 0.27 * size, 0.001, -0.08 * size)
      light.renderOrder = 1
      this.stage.add(light)
    }
    this.stage.add(left, right)
    this.key.shadow.radius = sun ? 8 : 3
    this.renderer.shadowMap.needsUpdate = true
  }

  private buildBody(body: Body, r: number) {
    const group = new THREE.Group()
    group.position.y = r
    const spin = this.spinner
    group.add(spin)
    const geo = new THREE.SphereGeometry(r, 80, 48)

    if (body.id === 'sun') {
      this.sunMaterial = createSunMaterial(false)
      spin.add(new THREE.Mesh(geo, this.sunMaterial))
      const map = radialTexture([
        [0, 'rgba(255,220,150,0.85)'],
        [0.45, 'rgba(255,150,48,0.32)'],
        [1, 'rgba(255,100,20,0)'],
      ])
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
      )
      glow.scale.setScalar(r * 3.5)
      group.add(glow, new THREE.PointLight(0xffb060, 1.45, r * 8, 1.5))
      return group
    }

    group.rotation.z = THREE.MathUtils.degToRad(Math.min(body.tiltDeg, 180 - body.tiltDeg))
    const material = new THREE.MeshStandardMaterial({ color: body.color, roughness: 0.95 })
    const texture = body.id === 'pluto' ? 'pluto-pia11707.jpg' : body.texture
    if (texture) {
      this.textures.load(`/textures/${texture}`, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 4
        material.map = tex
        material.color.set(0xffffff)
        material.needsUpdate = true
      })
    }
    if (body.id === 'pluto') {
      // PIA11707 has no coverage around the south pole. Fade to the body's
      // neutral base color there instead of displaying the map's black cutout.
      material.onBeforeCompile = (shader) => {
        shader.uniforms.polarColor = { value: new THREE.Color(body.color).multiplyScalar(0.58) }
        shader.fragmentShader = 'uniform vec3 polarColor;\n' + shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          #ifdef USE_MAP
            diffuseColor.rgb = mix(polarColor, diffuseColor.rgb, smoothstep(0.35, 0.43, vMapUv.y));
          #endif`,
        )
      }
    }
    // Start on the familiar near side of the Moon and Pluto's heart.
    if (body.id === 'pluto' || body.id === 'moon') geo.rotateY(-Math.PI / 2)
    if (body.id === 'jupiter') geo.rotateY(-0.92)
    const mesh = new THREE.Mesh(geo, material)
    spin.add(mesh)
    if (body.id === 'earth') {
      // More atmosphere lies along sightlines that graze the limb.
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `float limb = pow(1. - saturate(dot(normal, geometryViewDir)), 3.8);
          outgoingLight += vec3(0.075, 0.28, 0.72) * limb;
          #include <opaque_fragment>`,
        )
      }
      const clouds = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        alphaMap: this.textures.load('/textures/earth-clouds.webp'),
        transparent: true, opacity: 0.82, depthWrite: false, roughness: 1,
      }))
      clouds.scale.setScalar(1.004)
      spin.add(clouds)
    }
    if (body.id === 'saturn') {
      const map = this.textures.load('/textures/2k_saturn_ring_alpha.png')
      map.colorSpace = THREE.SRGBColorSpace
      const ring = new THREE.Mesh(createRingGeometry(), new THREE.MeshStandardMaterial({
        map, side: THREE.DoubleSide, transparent: true, roughness: 0.85, depthWrite: false,
        emissiveMap: map, emissive: 0x7a7067,
      }))
      ring.scale.setScalar(r)
      mesh.castShadow = true
      ring.receiveShadow = true
      group.add(ring)
      group.position.y = Math.max(r, Math.sin(group.rotation.z) * r * RING_OUTER)
    }
    return group
  }

  private fit() {
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.framePair()
  }

  /** Widen the view only when turning the stage would clip a model. Compute
   * the projected bounds at the original distance so pinch zoom stays manual. */
  private framePair() {
    this.camera.updateMatrixWorld()
    const view = this.camera.matrixWorldInverse
    const aspect = this.camera.aspect
    const zoomOffset = this.distance - this.controls.getDistance()
    let halfHeight = Math.max(this.frameHeight, this.frameWidth / aspect) / 2
    const modelView = new THREE.Matrix4()
    const vertex = new THREE.Vector3()
    this.stage.updateMatrixWorld()
    this.stage.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || part.material instanceof THREE.MeshBasicMaterial
        || part.material instanceof THREE.ShadowMaterial) return
      modelView.multiplyMatrices(view, part.matrixWorld)
      const pos = part.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        vertex.fromBufferAttribute(pos, i).applyMatrix4(modelView)
        const span = Math.max(Math.abs(vertex.y), Math.abs(vertex.x) / aspect)
        halfHeight = Math.max(halfHeight, 1.08 * span * this.distance / (zoomOffset - vertex.z))
      }
    })
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfHeight / this.distance))
    this.camera.updateProjectionMatrix()
  }

  private tick(now: number) {
    this.raf = requestAnimationFrame(this.tick)
    if (!this.canvas.isConnected) return
    const elapsed = (now - this.started) / 1000
    this.controls.update()
    this.spinner.rotation.y = elapsed * 0.18
    if (this.sunMaterial) {
      this.sunMaterial.uniforms.uTime.value = elapsed
      this.sunMaterial.uniforms.uCameraPos.value.copy(this.camera.position)
    }
    this.renderer.render(this.scene, this.camera)
  }

  private clearStage() {
    // The same renderer survives card changes. Free the departing meshes and
    // textures, including maps shared between the color and bump channels.
    const resources = new Set<{ dispose(): void }>()
    this.stage.traverse((part) => {
      if (part instanceof THREE.Mesh) resources.add(part.geometry)
      if (part instanceof THREE.Mesh || part instanceof THREE.Sprite) {
        resources.add(part.material)
        for (const value of Object.values(part.material)) {
          if (value instanceof THREE.Texture) resources.add(value)
        }
      }
    })
    this.stage.clear()
    resources.forEach(resource => resource.dispose())
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.resize.disconnect()
    this.controls.dispose()
    this.clearStage()
    this.key.shadow.dispose()
    this.renderer.dispose()
  }
}

function footprint(x: number, width: number, depth: number, lit: boolean, flat = false) {
  const map = radialTexture(lit ? [
    [0, 'rgba(255,185,62,0.65)'],
    [0.45, 'rgba(255,135,31,0.21)'],
    [1, 'rgba(247,102,26,0)'],
  ] : [
    [0, 'rgba(0,0,0,0.95)'],
    [flat ? 0.42 : 0.19, 'rgba(0,0,0,0.78)'],
    [0.57, 'rgba(0,0,0,0.26)'],
    [1, 'rgba(0,0,0,0)'],
  ])
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.68, depth * 1.55),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }))
  plane.rotation.x = -Math.PI / 2
  plane.position.set(x, 0, 0)
  return plane
}

function radialTexture(stops: [number, string][]) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [o, col] of stops) grad.addColorStop(o, col)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
