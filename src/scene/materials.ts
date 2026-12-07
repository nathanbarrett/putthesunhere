// Shader materials for the Sun, its glow, and the pool of light it throws on the ground.
//
// The scene is drawn with MapLibre's projection matrix as the camera's whole transform, so
// three.js's view matrix is the identity and "world space" is meters around the render origin.
// Shaders that need the view direction get the camera position as a uniform instead.

import * as THREE from 'three'

// 3D simplex noise by Ian McEwan and Stefan Gustavson (Ashima Arts), MIT license.
const SIMPLEX = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`

export function createSunMaterial(lowDetail: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCameraPos: { value: new THREE.Vector3() },
      uOctaves: { value: lowDetail ? 3 : 5 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vObjPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vObjPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCameraPos;
      uniform int uOctaves;
      varying vec3 vObjPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      ${SIMPLEX}
      float fbm(vec3 p) {
        float a = 0.5, s = 0.0;
        for (int i = 0; i < 6; i++) {
          if (i >= uOctaves) break;
          s += a * snoise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return s;
      }
      void main() {
        vec3 n = normalize(vObjPos);
        float t = uTime;
        // Granulation: small boiling cells, slowly churning.
        float gran = fbm(n * 7.0 + vec3(0.0, t * 0.06, t * 0.04));
        // Larger supergranulation and brightness waves.
        float big = fbm(n * 2.2 - vec3(t * 0.015));
        // A few dark sunspots that drift.
        float spotField = snoise(n * 2.6 + vec3(17.0, t * 0.01, 3.0));
        float spots = smoothstep(0.7, 0.85, spotField) * smoothstep(0.85, 0.2, abs(n.y));
        float heat = 0.62 + 0.30 * gran + 0.14 * big;
        vec3 col = mix(vec3(0.75, 0.18, 0.01), vec3(1.0, 0.55, 0.10), smoothstep(0.15, 0.65, heat));
        col = mix(col, vec3(1.0, 0.92, 0.62), smoothstep(0.66, 1.0, heat));
        // Sunspots are cooler, so they look dark against the rest of the surface.
        col = mix(col, vec3(0.16, 0.05, 0.01), spots * 0.85);
        // Limb darkening: the edge of the disc looks dimmer and redder, as on the real Sun.
        vec3 V = normalize(uCameraPos - vWorldPos);
        float mu = clamp(dot(normalize(vWorldNormal), V), 0.0, 1.0);
        col *= 0.38 + 0.62 * pow(mu, 0.5);
        col += vec3(1.0, 0.45, 0.08) * pow(1.0 - mu, 4.0) * 0.5;
        gl_FragColor = vec4(col * 1.3, 1.0);
      }`,
  })
}

/** A camera-facing disc of soft light around the Sun. */
export function createGlowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uInner: { value: 1 / 3 }, uStrength: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uInner;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        if (r > 1.0) discard;
        float outer = max(0.0, (r - uInner) / (1.0 - uInner));
        float a = pow(max(0.0, 1.0 - outer), 3.0) * 0.85 * step(uInner * 0.9, r);
        a += pow(max(0.0, 1.0 - r), 6.0) * 0.4;
        vec3 c = mix(vec3(1.0, 0.85, 0.5), vec3(1.0, 0.42, 0.08), clamp(outer * 1.4, 0.0, 1.0));
        gl_FragColor = vec4(c, a * uStrength);
      }`,
  })
}

/** The warm pool of light on the ground under and around the Sun. */
export function createGroundLightMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uStrength: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        if (r > 1.0) discard;
        float a = pow(1.0 - r, 2.6) * 0.55 + pow(1.0 - r, 12.0) * 0.5;
        vec3 c = mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.78, 0.45), pow(1.0 - r, 6.0));
        gl_FragColor = vec4(c, a * uStrength);
      }`,
  })
}
