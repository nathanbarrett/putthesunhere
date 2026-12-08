// Galaxy mode's MapLibre custom layer: the Milky Way drawn with three.js over the globe.
//
// Every particle (star, glow, dust grain, pink knot) is an instanced quad. Its center goes
// through MapLibre's own projection code (`projectTileFor3D`, from the shader prelude MapLibre
// hands custom layers), so the galaxy hugs the globe when zoomed out and lies on the flat map
// when zoomed in, exactly where the map's own features are. The quad is then grown in screen
// space: stars by a few pixels, gas and dust by their real size at this scale.
//
// The disk floats above the ground with its true thickness (the bulge bulges), and settles onto
// the ground as you zoom in, so nearby stars don't end up over the camera's head.

import * as THREE from 'three'
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl'
import { buildGalaxy, type GalaxyModel, type Particles, type Placement } from '../lib/galaxy'
import { GLOBE_RADIUS_M } from '../lib/geo'
import { lyToGalaxyMeters } from '../lib/scale'

/** Height of the galaxy's middle plane above the ground when zoomed out, in meters. */
const MIDPLANE_M = 160_000

const DEG = Math.PI / 180

type Kind = 'glow' | 'dust' | 'stars' | 'knots'

type LayerSpec = {
  kind: Kind
  world: boolean
  blending: THREE.Blending
  order: number
  minPx: number
  maxPx: number
  /** World-size sprites fade out between these sizes on screen, in CSS pixels. */
  fade: [number, number]
}

const SPECS: LayerSpec[] = [
  { kind: 'glow', world: true, blending: THREE.AdditiveBlending, order: 0, minPx: 1.5, maxPx: 4000, fade: [350, 1400] },
  { kind: 'dust', world: true, blending: THREE.NormalBlending, order: 1, minPx: 1, maxPx: 4000, fade: [500, 1800] },
  { kind: 'stars', world: false, blending: THREE.AdditiveBlending, order: 2, minPx: 0.8, maxPx: 6, fade: [1e9, 1e9] },
  { kind: 'knots', world: true, blending: THREE.AdditiveBlending, order: 3, minPx: 1.2, maxPx: 3000, fade: [300, 1200] },
]

const VERTEX_BODY = /* glsl */ `
in vec3 position;
in vec2 aPos;
in float aElev;
in float aSize;
in vec4 aColor;

uniform vec2 uViewport;
uniform float uPxRatio;
uniform float uLift;
uniform float uWorld;
uniform float uMinPx;
uniform float uMaxPx;
uniform vec2 uFade;
uniform float uGain;

out vec2 vUv;
out vec4 vColor;

void main() {
  float elev = max(aElev * uLift, 0.0);
  vec4 c = projectTileFor3D(aPos, elev);
  float alpha = aColor.a * uGain;
  float sizePx;
  if (uWorld > 0.5) {
    // Measure the sprite's size both ways and take the geometric mean, so sprites seen edge-on
    // near the globe's horizon shrink instead of piling up into a white band.
    vec4 ex = projectTileFor3D(aPos + vec2(aSize, 0.0), elev);
    vec4 ey = projectTileFor3D(aPos + vec2(0.0, aSize), elev);
    float sx = length((ex.xy / ex.w - c.xy / c.w) * uViewport * 0.5);
    float sy = length((ey.xy / ey.w - c.xy / c.w) * uViewport * 0.5);
    sizePx = sqrt(sx * sy);
    alpha *= 1.0 - smoothstep(uFade.x * uPxRatio, uFade.y * uPxRatio, sizePx);
  } else {
    sizePx = aSize * uPxRatio;
  }
  sizePx = clamp(sizePx, uMinPx * uPxRatio, uMaxPx * uPxRatio);
#ifdef GLOBE
  // Hide what is round the back of the planet.
  if (u_projection_transition > 0.01) {
    vec3 sp = projectToSphereOffset(aPos, aPos) + globeTileOrigin();
    if (dot(sp, u_projection_clipping_plane.xyz) + u_projection_clipping_plane.w < 0.0) alpha = 0.0;
  }
#endif
  if (alpha < 0.002 || c.w <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  gl_Position = c + vec4(position.xy * sizePx / uViewport * 2.0 * c.w, 0.0, 0.0);
  vUv = position.xy;
  vColor = vec4(aColor.rgb, alpha);
}
`

const FRAGMENT = {
  soft: /* glsl */ `
precision highp float;
in vec2 vUv;
in vec4 vColor;
out vec4 fragColor;
void main() {
  float d2 = dot(vUv, vUv);
  if (d2 > 1.0) discard;
  float g = exp(-d2 * 3.2) * (1.0 - d2);
  fragColor = vec4(vColor.rgb, vColor.a * g);
}
`,
  star: /* glsl */ `
precision highp float;
in vec2 vUv;
in vec4 vColor;
out vec4 fragColor;
void main() {
  float d2 = dot(vUv, vUv);
  if (d2 > 1.0) discard;
  float g = exp(-d2 * 7.0) + 0.25 * exp(-d2 * 2.0);
  fragColor = vec4(vColor.rgb, vColor.a * g * (1.0 - d2));
}
`,
}

export type GalaxyInputs = { visible: boolean; placement: Placement | null }

export class GalaxyLayer implements CustomLayerInterface {
  readonly id = 'galaxy'
  readonly type = 'custom' as const
  readonly renderingMode = '3d' as const

  private map!: MlMap
  private renderer!: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.Camera()
  private model: GalaxyModel | null = null
  private meshes = new Map<Kind, THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>>()
  private variant = ''
  private placedFor = ''
  private detail = 1

  constructor(private inputs: () => GalaxyInputs) {}

  onAdd(map: MlMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl })
    this.renderer.autoClear = false
    this.detail = matchMedia('(max-width: 700px)').matches || (navigator.hardwareConcurrency ?? 8) <= 4 ? 0.5 : 1
  }

  /** Build the particles the first time the galaxy is shown, and lay them where the Sun is. */
  private ensurePlaced(pl: Placement) {
    if (!this.model) this.model = buildGalaxy(this.detail)
    const key = `${pl.sun.lng},${pl.sun.lat},${pl.toSun},${pl.center.lng}`
    if (key === this.placedFor) return
    this.placedFor = key
    for (const spec of SPECS) {
      const old = this.meshes.get(spec.kind)
      if (old) {
        this.scene.remove(old)
        old.geometry.dispose()
      }
      const mesh = this.makeMesh(spec, this.model[spec.kind], pl, old?.material)
      this.meshes.set(spec.kind, mesh)
      this.scene.add(mesh)
    }
  }

  private makeMesh(spec: LayerSpec, p: Particles, pl: Placement, material?: THREE.RawShaderMaterial) {
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    const pos = new Float32Array(p.count * 2)
    const elev = new Float32Array(p.count)
    const size = new Float32Array(p.count)

    // Wrap each flat point onto the globe around the center (see lib/galaxy.ts), then to
    // web-mercator units, which is what MapLibre's projection takes.
    const la1 = pl.center.lat * DEG
    const sin1 = Math.sin(la1)
    const cos1 = Math.cos(la1)
    const lng1 = pl.center.lng * DEG
    const mPerLy = lyToGalaxyMeters(1)
    const circumference = 2 * Math.PI * GLOBE_RADIUS_M
    for (let i = 0; i < p.count; i++) {
      const x = p.x[i]
      const y = p.y[i]
      const d = (Math.hypot(x, y) * mPerLy) / GLOBE_RADIUS_M
      const b = (pl.toSun - Math.atan2(y, x) / DEG) * DEG
      const sinD = Math.sin(d)
      const cosD = Math.cos(d)
      const la2 = Math.asin(Math.min(1, Math.max(-1, sin1 * cosD + cos1 * sinD * Math.cos(b))))
      const lng = (lng1 + Math.atan2(Math.sin(b) * sinD * cos1, cosD - sin1 * Math.sin(la2))) / DEG
      const lat = Math.max(-85, Math.min(85, la2 / DEG))
      let mx = (lng + 180) / 360
      mx -= Math.floor(mx)
      const my = (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2))) / 360
      pos[i * 2] = mx
      pos[i * 2 + 1] = my
      elev[i] = MIDPLANE_M + p.z[i] * mPerLy
      size[i] = spec.world ? (p.size[i] * mPerLy) / (circumference * Math.cos(lat * DEG)) : p.size[i]
    }
    geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 2))
    geo.setAttribute('aElev', new THREE.InstancedBufferAttribute(elev, 1))
    geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1))
    geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(p.rgba, 4))
    geo.instanceCount = p.count

    const mat =
      material ??
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: 'void main() {}',
        fragmentShader: spec.kind === 'stars' ? FRAGMENT.star : FRAGMENT.soft,
        uniforms: {
          uViewport: { value: new THREE.Vector2() },
          uPxRatio: { value: 1 },
          uLift: { value: 1 },
          uWorld: { value: spec.world ? 1 : 0 },
          uMinPx: { value: spec.minPx },
          uMaxPx: { value: spec.maxPx },
          uFade: { value: new THREE.Vector2(...spec.fade) },
          uGain: { value: 1 },
          u_projection_matrix: { value: new Float32Array(16) },
          u_projection_fallback_matrix: { value: new Float32Array(16) },
          u_projection_tile_mercator_coords: { value: [0, 0, 1, 1] },
          u_projection_clipping_plane: { value: [0, 0, 0, 0] },
          u_projection_tile_origin: { value: [0, 0, 0, 0] },
          u_projection_tile_origin_position: { value: [0, 0] },
          u_projection_transition: { value: 0 },
        },
        blending: spec.blending,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.renderOrder = spec.order
    // Force the current projection's shader onto a new material.
    if (!material) this.variant = ''
    return mesh
  }

  render(gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    const input = this.inputs()
    if (!input.visible || !input.placement) return
    this.ensurePlaced(input.placement)

    // Recompile when MapLibre switches projection (globe ↔ mercator variants).
    if (args.shaderData.variantName !== this.variant) {
      this.variant = args.shaderData.variantName
      const vs = `precision highp float;\n${args.shaderData.vertexShaderPrelude}\n${args.shaderData.define}\n${VERTEX_BODY}`
      for (const m of this.meshes.values()) {
        m.material.vertexShader = vs
        m.material.needsUpdate = true
      }
    }

    const pd = args.defaultProjectionData
    const zoom = this.map.getZoom()
    // Settle the disk onto the ground as you zoom in.
    const lift = Math.min(1, Math.pow(2, 3 - zoom))
    // Zoomed out, a hundred thousand stars share each pixel: dim them so the disk doesn't burn white.
    const starGain = Math.min(1, 0.32 * Math.pow(2, (zoom - 2.5) * 1.2))
    const dpr = this.map.getPixelRatio()
    for (const [kind, m] of this.meshes) {
      const u = m.material.uniforms
      u.uViewport.value.set(gl.drawingBufferWidth, gl.drawingBufferHeight)
      u.uPxRatio.value = dpr
      u.uLift.value = lift
      u.uGain.value = kind === 'stars' ? starGain : 1
      u.u_projection_matrix.value = pd.mainMatrix
      u.u_projection_fallback_matrix.value = pd.fallbackMatrix
      u.u_projection_tile_mercator_coords.value = pd.tileMercatorCoords
      u.u_projection_clipping_plane.value = pd.clippingPlane
      u.u_projection_tile_origin.value = pd.tileOrigin
      u.u_projection_tile_origin_position.value = pd.tileOriginPosition
      u.u_projection_transition.value = pd.projectionTransition
    }
    this.renderer.resetState()
    this.renderer.render(this.scene, this.camera)
  }

  onRemove() {
    for (const m of this.meshes.values()) {
      m.geometry.dispose()
      m.material.dispose()
    }
    this.renderer.dispose()
  }
}
