// Orbit rings and belts, drawn by three.js at the height of the orbital plane, so they float
// above low buildings instead of running through them (MapLibre's own lines can't leave the
// ground).
//
// Lines are screen-space ribbons: each segment is a quad widened to a fixed number of pixels in
// the vertex shader, clipped against the near plane first, so rings that pass behind the camera
// stay correct. Vertices are stored in meters around the Sun ("Sun meters": x east, z south);
// the layer places and scales the whole group each frame.

import * as THREE from 'three'

const lineVertex = /* glsl */ `
  attribute vec3 aStart;
  attribute vec3 aEnd;
  attribute float aStartDist;
  attribute float aEndDist;
  attribute vec2 aCorner; // x: side (-1 or 1), y: 0 at the start, 1 at the end
  uniform vec2 uResolution;
  uniform float uWidth;
  varying float vDist;

  void main() {
    mat4 m = projectionMatrix * modelViewMatrix;
    vec4 a = m * vec4(aStart, 1.0);
    vec4 b = m * vec4(aEnd, 1.0);
    float da = a.z + a.w;
    float db = b.z + b.w;
    if (da < 0.0 && db < 0.0) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    float distA = aStartDist;
    float distB = aEndDist;
    if (da < 0.0) {
      float t = da / (da - db) + 1e-4;
      a = mix(a, b, t);
      distA = mix(distA, distB, t);
    } else if (db < 0.0) {
      float t = db / (db - da) + 1e-4;
      b = mix(b, a, t);
      distB = mix(distB, distA, t);
    }
    vec2 pa = a.xy / a.w * uResolution;
    vec2 pb = b.xy / b.w * uResolution;
    vec2 dir = pb - pa;
    dir = length(dir) > 1e-6 ? normalize(dir) : vec2(1.0, 0.0);
    vec2 normal = vec2(-dir.y, dir.x) * aCorner.x * uWidth;
    vec4 p = aCorner.y < 0.5 ? a : b;
    vDist = aCorner.y < 0.5 ? distA : distB;
    gl_Position = vec4(p.xy + normal / uResolution * p.w, p.z, p.w);
  }
`

const lineFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uDash; // dash period in meters; 0 for a solid line
  varying float vDist;

  void main() {
    if (uDash > 0.0 && fract(vDist / uDash) > 0.4) discard;
    gl_FragColor = vec4(uColor, uOpacity);
  }
`

export type LineStyle = { color: string; opacity: number; widthPx: number; dashPx?: number }

/** A screen-space line through `points` (Sun meters, y up). */
export class GuideLine extends THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  private style: LineStyle

  constructor(points: THREE.Vector3[], style: LineStyle) {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('aCorner', new THREE.Float32BufferAttribute([-1, 0, 1, 0, -1, 1, 1, 1], 2))
    geometry.setIndex([0, 1, 2, 2, 1, 3])
    super(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: lineVertex,
        fragmentShader: lineFragment,
        uniforms: {
          uResolution: { value: new THREE.Vector2(1, 1) },
          uWidth: { value: 1 },
          uColor: { value: new THREE.Color() },
          uOpacity: { value: 1 },
          uDash: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        // Which way a ribbon's quad winds depends on the segment's direction on screen.
        side: THREE.DoubleSide,
      }),
    )
    this.frustumCulled = false
    this.style = style
    this.setStyle(style)
    this.setPoints(points)
  }

  setPoints(points: THREE.Vector3[]) {
    const n = Math.max(0, points.length - 1)
    const start = new Float32Array(n * 3)
    const end = new Float32Array(n * 3)
    const d0 = new Float32Array(n)
    const d1 = new Float32Array(n)
    let dist = 0
    for (let i = 0; i < n; i++) {
      points[i].toArray(start, i * 3)
      points[i + 1].toArray(end, i * 3)
      d0[i] = dist
      dist += points[i].distanceTo(points[i + 1])
      d1[i] = dist
    }
    const g = this.geometry
    // Reuse the buffers when the count is unchanged (rotating redraws every ring many times a
    // second); replacing them would leak GPU memory.
    const put = (name: string, data: Float32Array, size: number) => {
      const old = g.getAttribute(name) as THREE.InstancedBufferAttribute | undefined
      if (old && old.array.length === data.length) {
        ;(old.array as Float32Array).set(data)
        old.needsUpdate = true
      } else {
        g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size))
      }
    }
    put('aStart', start, 3)
    put('aEnd', end, 3)
    put('aStartDist', d0, 1)
    put('aEndDist', d1, 1)
    g.instanceCount = n
  }

  setStyle(style: LineStyle) {
    this.style = style
    const u = this.material.uniforms
    u.uColor.value.set(style.color)
    u.uOpacity.value = style.opacity
  }

  /**
   * Per frame: the drawing buffer size, device pixels per CSS pixel, and meters per CSS pixel
   * near the map center, so widths and dashes stay about a fixed size on screen.
   */
  update(bufferW: number, bufferH: number, dpr: number, metersPerPx: number) {
    const u = this.material.uniforms
    // Half the buffer, since clip space runs from -1 to 1.
    u.uResolution.value.set(bufferW / 2, bufferH / 2)
    u.uWidth.value = (this.style.widthPx * dpr) / 2
    u.uDash.value = this.style.dashPx ? this.style.dashPx * metersPerPx : 0
  }

  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}

/** A flat, faint annulus at height `y`, from `inner` to `outer` meters around the Sun. */
export function beltFill(inner: number, outer: number, y: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(inner, outer, 256, 1)
  // RingGeometry lies in x-y; lay it flat in x-z.
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, y, 0)
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0x9aa7c7, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }),
  )
  mesh.frustumCulled = false
  return mesh
}
