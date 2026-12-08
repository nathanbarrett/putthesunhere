// Shape and pigment share the same surface coordinates. A dark groove or a pale
// seed scar follows the actual folds when the visitor turns the object around.
import * as THREE from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

const perlin = new ImprovedNoise()
const { clamp, smoothstep } = THREE.MathUtils
const { sin, cos, abs, exp, PI } = Math
const noise = (p: THREE.Vector3, scale: number, offset = 0) =>
  perlin.noise(p.x * scale + offset, p.y * scale, p.z * scale)
const spot = (d: number, radius: number) => exp(-((d / radius) ** 2))

/** Tileable relief smaller than a vertex. Citrus has oil glands with raised rims.
 * On the dry skins the same map gives a much finer, irregular grain. */
function skin(citrus: boolean) {
  const n = 192
  let seed = 42
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const height = new Float32Array(n * n)
  for (let i = 0; i < height.length; i++) height[i] = 215 + 24 * (random() - 0.5)
  for (let i = 0; i < (citrus ? 1550 : 3400); i++) {
    const x = random() * n
    const y = random() * n
    const r = (0.65 + random()) * (citrus ? 1.65 : 0.85)
    const depth = (0.3 + random()) * (citrus ? 125 : 62)
    for (let j = Math.floor(y - r); j <= y + r; j++) {
      for (let k = Math.floor(x - r); k <= x + r; k++) {
        const d = ((j - y) ** 2 + (k - x) ** 2) / (r * r)
        if (d >= 1) continue
        height[((j + n) % n) * n + ((k + n) % n)] += depth * (1 - d) ** 2 * ((citrus ? 3.4 : 1) * d - 1)
      }
    }
  }
  const pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < height.length; i++) {
    const v = clamp(height[i], 45, 255)
    pixels[i * 4] = pixels[i * 4 + 1] = pixels[i * 4 + 2] = v
    pixels[i * 4 + 3] = 255
  }
  const map = new THREE.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(3, 1.5)
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

function sculpt(
  shape: (point: THREE.Vector3, color: THREE.Color) => void,
  roughness: number,
  bumpScale: number,
  peel = false,
  segments = 128,
) {
  const geo = new THREE.SphereGeometry(1, segments, segments / 2)
  const pos = geo.attributes.position
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)
  const p = new THREE.Vector3()
  const color = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    shape(p, color)
    pos.setXYZ(i, p.x, p.y, p.z)
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  geo.setAttribute('color', colors)
  geo.computeVertexNormals()
  // Smooth the duplicated vertices at the UV seam and poles.
  const normals = geo.attributes.normal
  for (let row = 0; row <= segments / 2; row++) {
    const a = row * (segments + 1)
    const b = a + segments
    const step = row === 0 || row === segments / 2 ? 1 : segments
    const sum = new THREE.Vector3()
    for (let i = a; i <= b; i += step) sum.add(p.fromBufferAttribute(normals, i))
    sum.normalize()
    for (let i = a; i <= b; i += step) normals.setXYZ(i, sum.x, sum.y, sum.z)
  }
  const grain = skin(peel)
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness, map: grain, bumpMap: grain, bumpScale,
  })
  return new THREE.Mesh(geo, material)
}

/** Match the actual width of the sculpt, ignoring any stem or leaf, and rest it on the floor. */
function place(mesh: THREE.Mesh, size: number) {
  const bounds = new THREE.Box3().setFromObject(mesh, true)
  const group = new THREE.Group()
  group.scale.setScalar(size / (bounds.max.x - bounds.min.x))
  mesh.position.set(-(bounds.max.x + bounds.min.x) / 2, -bounds.min.y, -(bounds.max.z + bounds.min.z) / 2)
  group.add(mesh)
  return group
}

export function peppercorn(size: number) {
  const umber = new THREE.Color(0x140f0b)
  const husk = new THREE.Color(0x5e5044)
  const stem = new THREE.Color(0xa48c69)
  const mesh = sculpt((p, color) => {
    const { x, y, z } = p
    // The skin shrivels into deep branching furrows and finer folds between them.
    const warp = noise(p, 4, 11)
    const fine = noise(p, 27, 5)
    const crease = abs(noise(p, 4.8, 3) + 0.52 * warp + 0.058 * fine)
    const valley = spot(crease, 0.14)
    const ridge = spot(crease - 0.23, 0.14)
    const scar = Math.hypot(x * 0.85, z) + 0.03 * fine
    const pit = y > 0 ? spot(scar, 0.24) : 0
    const lip = y > 0 ? spot(scar - 0.185, 0.055) : 0
    const radius = 0.97 + 0.09 * noise(p, 2) + 0.05 * warp + 0.025 * fine
      - 0.058 * valley + 0.012 * ridge - 0.13 * pit + 0.045 * lip
    color.copy(umber).lerp(husk, clamp(0.43 + warp * 0.56 + fine * 0.94 + 0.14 * ridge, 0, 1))
      .lerp(stem, 0.58 * lip + 0.23 * pit).multiplyScalar(1 - 0.8 * valley)
    p.multiplyScalar(radius)
    p.y *= 0.96
  }, 0.71, 1.88, false, 192)
  mesh.rotation.set(0.79, 0.1, 0.33)
  return place(mesh, size)
}

export function pea(size: number) {
  const green = new THREE.Color(0x287218)
  const yellow = new THREE.Color(0x9bdf42)
  const scar = new THREE.Color(0xc9df6c)
  const mesh = sculpt((p, color) => {
    const { x, y, z } = p
    const blotch = noise(p, 3)
    const wrinkles = noise(p, 10, 1)
    const vein = x + 0.035 * sin(y * 5) + 0.02 * wrinkles
    const hilum = Math.hypot(vein * 2.2, y - 0.29)
    const cleft = z > 0 ? spot(hilum, 0.33) : 0
    const seam = z > 0 ? spot(vein, 0.035) * spot(y - 0.16, 0.75) : 0
    color.copy(green).lerp(yellow, clamp(0.56 + 0.32 * blotch + 0.12 * wrinkles + 0.1 * y, 0, 1))
      .multiplyScalar(1 - 0.42 * seam - 0.38 * cleft)
    if (z > 0) color.lerp(scar, 1 - smoothstep(hilum + 0.018 * wrinkles, 0.066, 0.205))
    p.multiplyScalar(1 + 0.04 * blotch + 0.006 * wrinkles - 0.095 * cleft - 0.017 * seam)
    p.y *= 0.94
    p.x *= 1 - 0.025 * spot(y, 0.42)
  }, 0.45, 0.31)
  mesh.rotation.set(-0.47, -0.45, 0.28, 'ZXY')
  return place(mesh, size)
}

/** Two milled long-grain kernels lying parallel, measured across their combined width.
 * The proportions are 6.7 × 1.9 × 1.8 mm (Arkansas Rice Research Studies 2023, Table 6). */
export function rice(size: number) {
  const pair = new THREE.Group()
  const ivory = new THREE.Color(0xfff6da)
  const straw = new THREE.Color(0xd1ac78)
  for (const side of [-1, 1]) {
    const kernel = sculpt((p, color) => {
      const { x, y } = p
      const z = p.z * side
      const fleck = noise(p, 19, 3 * side)
      // Gently curved flanks, a shallow lengthwise groove and a nick at the germ end.
      const groove = spot(x + 0.27 + 0.11 * z, 0.115) * (1 - z * z)
      const germ = spot(z - 0.88, 0.15) * spot(x - 0.14, 0.33)
      const taper = 1 - 0.12 * z + 0.016 * fleck
      p.set(
        x * taper + 0.083 * z * z,
        y * (1.8 / 1.9) * taper * (1 - 0.065 * groove - 0.25 * germ),
        p.z * (6.7 / 1.9) * (1.15 - 0.15 * z * z),
      )
      const fibers = sin(36 * x + 3 * z + 0.9 * fleck)
      color.copy(ivory).lerp(straw, clamp(0.15 + 0.08 * fibers + 0.18 * groove + 0.48 * germ + 0.1 * fleck, 0, 1))
    }, 0.5, 0.35, false, 80)
    const grain = place(kernel, size / 2)
    grain.position.set(side * size / 4, 0, side * size * 0.032)
    pair.add(grain)
  }
  return pair
}

export function sesame(size: number) {
  const honey = new THREE.Color(0xb67432)
  const ivory = new THREE.Color(0xffedc2)
  const mesh = sculpt((p, color) => {
    const { x, y, z } = p
    const grain = noise(p, 22)
    const flank = 1 - 0.32 * x - 0.14 * x * x
    const rim = spot(y - 0.04, 0.18)
    const rib = spot(z + 0.07 * sin(x * 3), 0.09)
    const tip = smoothstep(x, 0.66, 1)
    const lines = sin(45 * z + 2 * x + grain)
    p.set(x, 0.29 * y * flank + 0.054 * x * x + 0.016 * rib + 0.006 * grain,
      0.57 * flank * z + 0.04 * x * x)
    color.copy(honey).lerp(ivory, clamp(0.88 + 0.09 * grain + 0.028 * lines
      - 0.2 * rim + 0.1 * rib - 0.63 * tip, 0, 1))
  }, 0.54, 0.58)
  mesh.rotation.y = 0.29
  return place(mesh, size)
}

type Citrus = 'grapefruit' | 'orange' | 'lime'

const skins = {
  grapefruit: [0xffc648, 0xe44c2e],
  orange: [0xe44d03, 0xff970b],
  lime: [0x146515, 0x99ca20],
}

export function citrus(size: number, kind: Citrus) {
  const lime = kind === 'lime'
  const grapefruit = kind === 'grapefruit'
  const [base, blush] = skins[kind].map(c => new THREE.Color(c))
  const peel = sculpt((p, color) => {
    const { x, y, z } = p
    const theta = Math.atan2(z, x)
    const dist = Math.hypot(x, z)
    const patch = noise(p, 2.6, 7)
    const grain = noise(p, 19)
    const mottling = patch * 0.45 + grain * 0.17 + noise(p, 7) * 0.26
    const flush = grapefruit ? 0.12 + 0.82 * spot(x - 0.18, 0.66) * spot(y - 0.05, 0.61)
      : lime ? 0.34 - 0.14 * y : 0.51 + 0.16 * y
    const folds = cos(theta * 9 + 1.2 * sin(3 * theta) + dist * 4) * spot(dist - 0.19, 0.14) * dist
    const dimple = spot(dist, y > 0 ? 0.19 : 0.1)
    const radius = 1 + 0.021 * patch + 0.006 * grain - 0.047 * folds
    p.multiplyScalar(radius)
    if (lime) {
      const taper = 0.83 - 0.125 * y * y
      p.x *= taper
      p.z *= taper
      p.y *= 1 + 0.106 * spot(dist, 0.21) - 0.032 * dimple
    } else {
      p.y *= (grapefruit ? 0.9 : 0.95) - 0.094 * dimple
    }
    color.copy(base).lerp(blush, clamp(flush + mottling * (lime ? 0.58 : 1), 0, 1))
      .multiplyScalar(1 - 0.62 * dimple - 0.44 * folds + 0.06 * grain)
  }, lime ? 0.42 : 0.54, lime ? 1.43 : 1.5, true)
  peel.rotation.set(lime ? 0.41 : 0.38, 0, lime ? 1.23 : 0.26, 'ZXY')
  const group = place(peel, size)

  // A recessed five-pointed calyx, with a cut stalk and a leaf on the orange.
  const stalk = new THREE.Group()
  stalk.position.y = lime ? 1.063 : grapefruit ? 0.81 : 0.865
  const olive = new THREE.MeshStandardMaterial({ color: grapefruit ? 0x837032 : 0x476017, roughness: 0.8 })
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * 2 * PI
    const sepal = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), olive)
    sepal.scale.set(0.044, 0.02, 0.092)
    sepal.position.set(0.073 * sin(angle), 0.012, 0.073 * cos(angle))
    sepal.rotation.set(lime ? 0.38 : -0.23, angle, 0, 'YXZ')
    stalk.add(sepal)
  }
  const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.055, kind === 'orange' ? 0.105 : 0.065, 9),
    new THREE.MeshStandardMaterial({ color: 0x917441, roughness: 0.87 }))
  twig.position.y = kind === 'orange' ? 0.051 : 0.032
  twig.rotation.z = -0.16
  stalk.add(twig)
  if (kind === 'orange') stalk.add(leaf())
  peel.add(stalk)
  return group
}

/** A folded, arched citrus leaf. The midrib, branching veins and edges are part of the surface. */
function leaf() {
  const geo = new THREE.PlaneGeometry(1, 1, 48, 24)
  const pos = geo.attributes.position
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)
  const green = new THREE.Color(0x21490f)
  const light = new THREE.Color(0x89ab2a)
  const color = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getX(i) + 0.5
    const v = pos.getY(i) * 2
    const width = sin(PI * t) ** 0.86
    const rib = spot(v, 0.055)
    const veins = spot(sin((t - abs(v) * 0.1) * PI * 8), 0.22)
    const arch = 0.085 + 0.14 * sin(PI * t) - 0.16 * t * t
    pos.setXYZ(i, t * 0.98, arch + width * (0.09 * abs(v) - 0.096 * v + 0.012 * rib),
      width * (0.21 * v + 0.07) - 0.13 * t)
    color.copy(green).lerp(light, 0.1 + 0.07 * v + 0.09 * veins + 0.58 * rib + 0.12 * t)
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  geo.setAttribute('color', colors)
  geo.computeVertexNormals()
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.48 }))
}
