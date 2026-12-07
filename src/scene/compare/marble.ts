import * as THREE from 'three'

/**
 * A cat's-eye marble is a lens. Follow the ray through both glass surfaces and
 * intersect a twisted ribbon of colored glass inside. This also works against
 * the card's transparent backdrop, where there's no scene color to refract.
 */
export function marble(size: number) {
  const glass = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vEye;
      void main() {
        vNormal = normal;
        vEye = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vEye;

      // Two tall studio windows and a strip of light above the floor.
      float windowLight(vec3 r, vec3 axis, vec2 size) {
        vec3 right = normalize(cross(vec3(0., 1., 0.), axis));
        vec2 uv = vec2(dot(r, right), dot(r, cross(axis, right)));
        vec2 edge = smoothstep(size, size + 0.046, abs(uv));
        return (1. - edge.x) * (1. - edge.y) * step(0., dot(r, axis));
      }

      // Local coordinates of a sheet of glass twisted around a tilted axis.
      vec3 ribbon(vec3 p) {
        p.xy = mat2(0.8, 0.6, -0.6, 0.8) * p.xy;
        float a = 3.10 * p.y + 0.34 + 0.21 * sin(6. * p.y + 0.6);
        p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
        p.z += 0.077 * sin(8. * p.x + 1.6 * p.y);
        return p;
      }

      vec3 pigment(vec3 p) {
        float w = 0.44 * sqrt(max(0.001, 1. - p.y * p.y / 0.5));
        float t = p.x / w;
        float grain = 0.5 + 0.5 * sin(97. * t + 2. * sin(p.y * 8. + t * 16.));
        vec3 milk = vec3(0.94, 0.96, 0.85);
        vec3 blue = mix(vec3(0.004, 0.034, 0.36), vec3(0.008, 0.62, 0.84), smoothstep(-0.9, -0.48, t));
        vec3 warm = mix(vec3(1.0, 0.48, 0.012), vec3(0.77, 0.012, 0.004), smoothstep(0.24, 0.55, t));
        vec3 color = mix(blue, warm, smoothstep(-0.10, 0.08, t));
        float streak = 0.085 * sin(p.y * 8.) + 0.085 * p.y;
        color = mix(color, milk, 1. - smoothstep(0.086, 0.146, abs(t + 0.06 + streak)));
        color = mix(color, milk, 0.72 * (1. - smoothstep(0.01, 0.035, abs(abs(t) - 0.79 + streak))));
        return color * (0.68 + 0.11 * grain + 0.36 * cos(t * 7. + 5. * p.y));
      }

      void main() {
        vec3 n = normalize(vNormal);
        vec3 eye = normalize(vEye);
        vec3 ray = refract(-eye, n, 1. / 1.51);
        float chord = -2. * dot(n, ray);
        vec3 back = n + ray * chord;
        vec3 exitRay = refract(ray, -back, 1.51);
        vec3 reflected = reflect(-eye, n);
        float mu = clamp(dot(n, eye), 0., 1.);
        float fresnel = 0.042 + 0.958 * pow(1. - mu, 5.);

        // Transmitted light and the inverted reflection of the studio floor.
        vec3 color = mix(vec3(0.018, 0.051, 0.066), vec3(0.12, 0.32, 0.4),
          smoothstep(-0.35, 0.9, exitRay.y));
        color += vec3(0.6, 0.98, 1.15) * pow(max(0., dot(exitRay, normalize(vec3(-0.37, 0.88, -0.38)))), 14.);
        color += vec3(0.05, 0.13, 0.16) * exp(-22. * abs(exitRay.y + 0.41));

        // Find sign changes along the chord and interpolate the actual crossing.
        vec3 prev = ribbon(n);
        for (int i = 1; i <= 24; i++) {
          vec3 p = ribbon(n + ray * (chord * float(i) / 24.));
          if ((prev.z < 0.) != (p.z < 0.)) {
            float crossing = prev.z / (prev.z - p.z);
            vec3 hit = mix(prev, p, crossing);
            float edge = hit.x * hit.x / 0.194 + hit.y * hit.y / 0.5;
            if (edge < 1.) {
              vec3 dye = pigment(hit) * (1.22 - 0.029 * (float(i) + crossing));
              color = mix(color, dye, 0.96 * (1. - smoothstep(0.83, 1., edge)));
              break;
            }
          }
          prev = p;
        }

        // Small trapped air bubbles catch the light inside the glass.
        for (int i = 0; i < 14; i++) {
          float f = float(i);
          vec3 center = vec3(0.49 * sin(2.4*f), 0.54 * cos(4.1*f), 0.35 * sin(0.9*f));
          vec3 delta = center - n;
          vec3 d = (delta - ray * dot(delta, ray)) / (0.008 + 0.011 * fract(f * 0.65));
          float r = length(d);
          color += (0.16 - 0.46 * d.y) * smoothstep(0.1, 0.76, r) * (1. - smoothstep(0.69, 1.2, r));
        }

        vec3 studio = mix(vec3(0.007, 0.021, 0.03), vec3(0.21, 0.37, 0.55), smoothstep(-0.4, 1., reflected.y));
        // The far surface returns a thin internal reflection near the rim.
        color *= 1. - 0.85 * smoothstep(0.43, 0.81, 1. - mu);
        color += vec3(0.22, 0.58, 0.64) * exp(-38. * abs(mu - 0.31)) * max(0., -n.y);
        color += vec3(0.16, 0.4, 0.49) * pow(max(0., dot(n, normalize(vec3(0.68, -0.42, 0.63)))), 27.);
        color = mix(color, studio, fresnel);
        color += vec3(0.50, 0.92, 1.) * pow(1. - mu, 12.);
        color += 0.38 * pow(max(0., dot(reflected, normalize(vec3(-0.62, 0.85, 0.4)))), 13.);
        color += 0.42 * windowLight(reflected, normalize(vec3(-0.94, 0.67, 0.03)), vec2(0.05, 0.23));
        color += 2.6 * windowLight(reflected, normalize(vec3(-0.66, 0.9, 0.38)), vec2(0.155, 0.23));
        color += 0.36 * windowLight(reflected, normalize(vec3(0.86, 0.62, -0.50)), vec2(0.049, 0.33));
        gl_FragColor = vec4(max(color, 0.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(size / 2, 80, 48), glass)
  sphere.position.y = size / 2
  return sphere
}
