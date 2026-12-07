import * as THREE from 'three'

/** Inner and outer edges of Saturn's main rings (C ring to A ring), in Saturn radii. */
export const RING_INNER = 1.24
export const RING_OUTER = 2.27

/**
 * A flat ring in Saturn radii, lying in the x-z plane, with UVs that run across the ring
 * (u = 0 at the inner edge, 1 at the outer), which is how the ring texture strip is laid out.
 */
export function createRingGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(RING_INNER, RING_OUTER, 128, 1)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    uv.setXY(i, (v.length() - RING_INNER) / (RING_OUTER - RING_INNER), 0.5)
  }
  geo.rotateX(-Math.PI / 2)
  return geo
}
