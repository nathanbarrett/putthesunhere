// Everyday objects for the info-card comparison, modeled in three.js.
// Every builder returns an object whose bottom sits at y = 0, sized in scene units, where
// `size` is the object's real size (diameter, or height for the mannequin) in those units.

import * as THREE from 'three'
import type { CompareArt } from '../../data/bodies'

// ---- Small procedural helpers -----------------------------------------------------------

/** Deterministic pseudo-random numbers, so an object looks the same every time. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** 3D value noise in [-1, 1]. */
function noise3(x: number, y: number, z: number): number {
  const h = (i: number, j: number, k: number) => {
    const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453
    return (n - Math.floor(n)) * 2 - 1
  }
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const zi = Math.floor(z)
  const f = (t: number) => t * t * (3 - 2 * t)
  const u = f(x - xi)
  const v = f(y - yi)
  const w = f(z - zi)
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  return lerp(
    lerp(lerp(h(xi, yi, zi), h(xi + 1, yi, zi), u), lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    lerp(lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  )
}

/** Push each vertex of a unit-ish sphere outward by `amount(direction)`. */
function displace(geo: THREE.BufferGeometry, amount: (n: THREE.Vector3) => number) {
  const pos = geo.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const len = v.length()
    const n = v.clone().normalize()
    v.copy(n.multiplyScalar(len * (1 + amount(n))))
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  return geo
}

let dimpleTexture: THREE.CanvasTexture | null = null
/** A bump map of tiny pits, like citrus peel. */
function dimples(): THREE.CanvasTexture {
  if (dimpleTexture) return dimpleTexture
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#808080'
  g.fillRect(0, 0, c.width, c.height)
  const r = rng(7)
  for (let i = 0; i < 9000; i++) {
    const x = r() * c.width
    const y = r() * c.height
    const rad = 1.5 + r() * 3
    const grad = g.createRadialGradient(x, y, 0, x, y, rad)
    grad.addColorStop(0, 'rgba(30,30,30,0.9)')
    grad.addColorStop(1, 'rgba(128,128,128,0)')
    g.fillStyle = grad
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  dimpleTexture = new THREE.CanvasTexture(c)
  dimpleTexture.wrapS = THREE.RepeatWrapping
  return dimpleTexture
}

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true
      c.receiveShadow = true
    }
  })
  return o
}

// ---- The objects ------------------------------------------------------------------------

function marble(size: number): THREE.Object3D {
  const r = size / 2
  const group = new THREE.Group()
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(r, 64, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xdcefff,
      roughness: 0.04,
      metalness: 0,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.2,
      specularIntensity: 1,
    }),
  )
  // Colored ribbons that wind just inside the glass, like a classic swirl marble.
  const swirl = (color: number, phase: number) => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 80; i++) {
      const t = i / 80
      const y = (t - 0.5) * r * 1.72
      const rad = Math.sqrt(Math.max(0, r * r - y * y)) * 0.8
      const a = phase + t * Math.PI * 1.6
      pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad))
    }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, r * 0.075, 8)
    return new THREE.Mesh(tube, new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.12 }))
  }
  const inside = new THREE.Group()
  inside.add(swirl(0xffa51f, 0), swirl(0x2f7de1, (Math.PI * 2) / 3), swirl(0xf2f2f2, (Math.PI * 4) / 3))
  inside.rotation.set(0.35, 0, 0.25)
  group.add(inside, glass)
  group.position.y = r
  return shadowed(group)
}

function peppercorn(size: number): THREE.Object3D {
  const r = size / 2
  // Wrinkles: ridged noise, so the skin folds into sharp creases.
  const geo = displace(new THREE.SphereGeometry(r, 160, 120), (n) => {
    const w = 1 - Math.abs(noise3(n.x * 4.5 + 3, n.y * 4.5, n.z * 4.5))
    return -0.08 * (1 - w * w) + 0.02 * noise3(n.x * 16, n.y * 16, n.z * 16)
  })
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x2b1d15, roughness: 0.75 }))
  mesh.position.y = r * 0.93
  return shadowed(mesh)
}

function lentil(size: number): THREE.Object3D {
  const r = size / 2
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(r, 48, 24),
    new THREE.MeshStandardMaterial({ color: 0xd8642c, roughness: 0.55 }),
  )
  mesh.scale.set(1, 0.42, 1)
  mesh.rotation.z = 0.12
  mesh.position.y = r * 0.44
  return shadowed(mesh)
}

function pea(size: number): THREE.Object3D {
  const r = size / 2
  const geo = displace(new THREE.SphereGeometry(r, 48, 32), (n) => 0.025 * noise3(n.x * 3, n.y * 3, n.z * 3))
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({ color: 0x5f9e33, roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
  )
  mesh.position.y = r
  return shadowed(mesh)
}

function citrus(size: number, kind: 'grapefruit' | 'orange' | 'lime'): THREE.Object3D {
  const r = size / 2
  const colors = { grapefruit: 0xf2a65a, orange: 0xf08a1c, lime: 0x6da832 }
  const group = new THREE.Group()
  const peel = new THREE.Mesh(
    new THREE.SphereGeometry(r, 64, 48),
    new THREE.MeshPhysicalMaterial({
      color: colors[kind],
      roughness: 0.5,
      bumpMap: dimples(),
      bumpScale: 1.2,
      clearcoat: 0.25,
      clearcoatRoughness: 0.5,
      sheen: 0.3,
      sheenColor: new THREE.Color(0xffffff),
    }),
  )
  group.add(peel)
  if (kind === 'lime') {
    // A lime is a little longer than it is wide, with a nub at each end.
    peel.scale.set(1, 0.9, 0.9)
    const nub = (x: number) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r * 0.1, 16, 12), new THREE.MeshStandardMaterial({ color: 0x4d7f1c, roughness: 0.6 }))
      m.position.set(x, 0, 0)
      m.scale.set(0.8, 1, 1)
      return m
    }
    group.add(nub(r * 0.98), nub(-r * 0.98))
    group.position.y = r * 0.9
  } else {
    peel.scale.set(1, 0.94, 1)
    // The stem end: a little calyx on top.
    const calyx = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.07, r * 0.09, r * 0.05, 10),
      new THREE.MeshStandardMaterial({ color: kind === 'orange' ? 0x5c7a2a : 0x9a8a4a, roughness: 0.7 }),
    )
    calyx.position.y = r * 0.94
    group.add(calyx)
    group.position.y = r * 0.94
  }
  group.rotation.y = 0.6
  return shadowed(group)
}

function sesame(size: number): THREE.Object3D {
  // A flat teardrop, lying on its side.
  const len = size * 1.4
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const w = Math.sin(Math.PI * t) * (0.55 + 0.45 * t) * (size / 2)
    pts.push(new THREE.Vector2(w, t * len))
  }
  const geo = new THREE.LatheGeometry(pts, 32)
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xeedfb8, roughness: 0.6 }))
  mesh.scale.set(1, 1, 0.42)
  mesh.rotation.z = Math.PI / 2
  mesh.rotation.y = 0.5
  const group = new THREE.Group()
  mesh.position.set(len / 2, size * 0.21, 0)
  group.add(mesh)
  return shadowed(group)
}

/** A smooth art-store mannequin, `height` tall, standing relaxed. */
function person(height: number): THREE.Object3D {
  const H = height
  const mat = new THREE.MeshStandardMaterial({ color: 0xd7dbe3, roughness: 0.55 })
  const joint = new THREE.MeshStandardMaterial({ color: 0xb9bec9, roughness: 0.5 })
  const g = new THREE.Group()
  const capsule = (r: number, len: number) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 16), mat)
  const ball = (r: number) => new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), joint)

  const head = new THREE.Mesh(new THREE.SphereGeometry(H * 0.068, 32, 24), mat)
  head.scale.set(0.9, 1.1, 0.95)
  head.position.y = H * 0.915
  const neck = capsule(H * 0.022, H * 0.03)
  neck.position.y = H * 0.83
  const chest = capsule(H * 0.088, H * 0.12)
  chest.scale.set(1.15, 1, 0.75)
  chest.position.y = H * 0.68
  const hips = capsule(H * 0.075, H * 0.04)
  hips.scale.set(1.2, 1, 0.8)
  hips.position.y = H * 0.52
  g.add(head, neck, chest, hips)

  for (const side of [-1, 1]) {
    const thigh = capsule(H * 0.038, H * 0.17)
    thigh.position.set(side * H * 0.05, H * 0.37, 0)
    const knee = ball(H * 0.034)
    knee.position.set(side * H * 0.05, H * 0.265, 0)
    const shin = capsule(H * 0.03, H * 0.17)
    shin.position.set(side * H * 0.05, H * 0.15, 0)
    const foot = capsule(H * 0.022, H * 0.06)
    foot.rotation.x = Math.PI / 2
    foot.position.set(side * H * 0.05, H * 0.022, H * 0.025)
    const shoulder = ball(H * 0.032)
    shoulder.position.set(side * H * 0.125, H * 0.765, 0)
    const upper = capsule(H * 0.026, H * 0.12)
    upper.rotation.z = side * 0.12
    upper.position.set(side * H * 0.138, H * 0.67, 0)
    const elbow = ball(H * 0.024)
    elbow.position.set(side * H * 0.152, H * 0.575, 0)
    const fore = capsule(H * 0.022, H * 0.11)
    fore.rotation.z = side * 0.05
    fore.position.set(side * H * 0.158, H * 0.48, 0)
    const hand = new THREE.Mesh(new THREE.SphereGeometry(H * 0.025, 16, 12), mat)
    hand.scale.set(0.7, 1.2, 0.9)
    hand.position.set(side * H * 0.162, H * 0.395, 0)
    g.add(thigh, knee, shin, foot, shoulder, upper, elbow, fore, hand)
  }
  g.rotation.y = -0.35
  return shadowed(g)
}

/** Build the comparison object. `size` is its real size in scene units. */
export function buildObject(art: CompareArt, size: number): THREE.Object3D {
  switch (art) {
    case 'marble':
      return marble(size)
    case 'peppercorn':
      return peppercorn(size)
    case 'lentil':
      return lentil(size)
    case 'pea':
      return pea(size)
    case 'grapefruit':
    case 'orange':
    case 'lime':
      return citrus(size, art)
    case 'sesame':
      return sesame(size)
    case 'person':
      return person(size)
  }
}
