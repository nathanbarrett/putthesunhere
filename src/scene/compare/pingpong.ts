import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

/** Build in meters, then scale the entire table by its regulation width. */
export function pingpong(width: number) {
  const w = 1.525
  const l = 2.74
  const h = 0.76
  const table = new THREE.Group()
  table.scale.setScalar(width / w)
  table.rotation.y = -0.28

  const paint = (color: number, roughness = 0.52, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const court = paint(0x145097, 0.43)
  const tape = paint(0xfafaf4, 0.81)
  const frame = paint(0x43566d, 0.38, 0.2)
  const alloy = paint(0xb9c3ca, 0.34, 0.3)
  const rubber = paint(0x242a32, 0.78)
  const trim = paint(0x358ad6)
  const wood = paint(0xde985e, 0.64)

  function box(parent: THREE.Group, mat: THREE.Material, x: number, y: number, z: number,
    dx: number, dy: number, dz: number, radius = 0) {
    const geo = radius ? new RoundedBoxGeometry(dx, dy, dz, 1, radius) : new THREE.BoxGeometry(dx, dy, dz)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }

  // Two hinged slabs and a narrow metal skirt below the playing surface.
  for (const side of [-1, 1]) {
    const z = side * (l / 4 + 0.001)
    const slab = box(table, court, 0, h - 0.0125, z, w, 0.025, l / 2 - 0.002, 0.004)
    slab.name = 'tabletop'
    box(table, frame, 0, h - 0.055, z, w - 0.026, 0.06, l / 2 - 0.034, 0.007)
    box(table, trim, 0, h - 0.068, z, w - 0.024, 0.009, l / 2 - 0.032)
    box(table, tape, 0, h + 0.0005, side * (l / 2 - 0.01), w, 0.001, 0.02)
    box(table, tape, side * (w / 2 - 0.01), h + 0.0005, 0, 0.02, 0.001, l - 0.04)

    // Folding legs, cross rail and rubber feet at the player ends.
    const legZ = side * 1.105
    box(table, frame, 0, 0.235, legZ, 1.24, 0.046, 0.045, 0.005)
    box(table, frame, 0, 0.17, side * 0.24, 1.18, 0.052, 0.05)
    for (const sign of [-1, 1]) {
      const legX = sign * 0.62
      box(table, alloy, legX, 0.36, legZ, 0.064, 0.68, 0.064, 0.008)
      box(table, rubber, legX, 0.023, legZ, 0.083, 0.046, 0.084, 0.008)
      box(table, alloy, legX, 0.061, legZ, 0.066, 0.021, 0.066)
      box(table, alloy, legX, 0.45, side * 0.897, 0.026, 0.605, 0.028).rotation.x = -side * 0.76

      // The wheel assembly and diagonal struts that support each half.
      const x = sign * 0.56
      box(table, frame, x, 0.394, side * 0.24, 0.055, 0.61, 0.055, 0.005)
      box(table, frame, x, 0.43, side * 0.51, 0.044, 0.75, 0.044).rotation.x = side * 0.82
      box(table, alloy, x, 0.094, side * 0.24, 0.066, 0.073, 0.04)
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.052, 20), rubber)
      wheel.rotation.z = Math.PI / 2
      wheel.position.set(x, 0.052, side * 0.24)
      table.add(wheel)
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.056, 16), alloy)
      hub.rotation.z = Math.PI / 2
      hub.position.copy(wheel.position)
      table.add(hub)
    }
  }
  box(table, tape, 0, h + 0.0005, 0, 0.003, 0.001, l - 0.04)

  // The mesh runs past both sidelines to the screw clamps.
  const netH = 0.1525
  const netW = w + 2 * netH
  const mesh = new Uint8Array(4 * 4 * 4)
  for (let i = 0; i < 16; i++) mesh[i * 4 + 1] = i < 4 || i % 4 === 0 ? 255 : 15
  const threads = new THREE.DataTexture(mesh, 4, 4)
  threads.needsUpdate = true
  threads.wrapS = threads.wrapT = THREE.RepeatWrapping
  threads.repeat.set(84, 7)
  threads.magFilter = THREE.LinearFilter
  threads.generateMipmaps = true
  threads.minFilter = THREE.LinearMipmapLinearFilter
  const net = new THREE.Mesh(new THREE.PlaneGeometry(netW, netH),
    new THREE.MeshStandardMaterial({
      color: 0x0d1420, alphaMap: threads, transparent: true,
      side: THREE.DoubleSide, depthWrite: false, roughness: 0.9,
    }))
  net.position.y = h + netH / 2
  table.add(net)
  box(table, tape, 0, h + netH - 0.009, 0, netW, 0.018, 0.006)
  for (const sign of [-1, 1]) {
    box(table, frame, sign * netW / 2, h + 0.057, 0, 0.03, 0.21, 0.04, 0.004)
    box(table, frame, sign * (w / 2 + 0.06), h - 0.034, 0, 0.205, 0.039, 0.074)
    box(table, alloy, sign * (w / 2 + 0.016), h - 0.079, 0, 0.022, 0.088, 0.035)
    box(table, rubber, sign * (w / 2 + 0.016), h - 0.124, 0, 0.056, 0.023, 0.04, 0.005)
  }

  // A laminated blade with rubber on both faces and a flared wood grip.
  const paddle = new THREE.Group()
  for (const [y, mat] of [[-0.005, rubber], [0, wood], [0.005, paint(0xd51722, 0.76)]] as const) {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.005, 40), mat)
    disc.scale.z = 1.1
    disc.position.y = y
    paddle.add(disc)
  }
  box(paddle, wood, 0, 0, 0.12, 0.032, 0.023, 0.109, 0.006)
  box(paddle, frame, 0, 0.011, 0.12, 0.009, 0.002, 0.104)
  paddle.rotation.set(0.03, 0.85, 0, 'YXZ')
  paddle.position.set(0.32, h + 0.015, 0.89)
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.02, 24, 16), tape)
  ball.position.set(0.112, h + 0.02, 0.86)
  table.add(paddle, ball)
  return table
}
