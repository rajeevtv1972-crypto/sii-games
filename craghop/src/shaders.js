/**
 * Custom GLSL ES shaders for WebGL 2 / Three.js r187 (per shader-programming skill):
 * - No uniform initializers in GLSL
 * - highp float precision
 * - Normalized interpolated vectors in fragment stage
 * - No reversed smoothstep edges
 */

import * as THREE from 'three';

/** Altitude-reactive Sky Dome: sunlit alpine cyan -> apricot twilight -> violet summit zenith. */
export function createSkyDomeMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uCinematic: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.42, -0.72).normalize() },
      uBaseTop: { value: new THREE.Color(0x2e7e9d) },
      uBaseMid: { value: new THREE.Color(0x90ccd3) },
      uBaseHor: { value: new THREE.Color(0xf7e3c5) },
      uTopTop: { value: new THREE.Color(0x3a2a60) },
      uTopMid: { value: new THREE.Color(0xbc6176) },
      uTopHor: { value: new THREE.Color(0xffbe86) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = position;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vWorldDir;
      uniform float uTime;
      uniform float uProgress;
      uniform float uCinematic;
      uniform vec3 uSunDir;
      uniform vec3 uBaseTop;
      uniform vec3 uBaseMid;
      uniform vec3 uBaseHor;
      uniform vec3 uTopTop;
      uniform vec3 uTopMid;
      uniform vec3 uTopHor;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

        vec3 topCol = mix(uBaseTop, uTopTop, uProgress);
        vec3 midCol = mix(uBaseMid, uTopMid, uProgress);
        vec3 horCol = mix(uBaseHor, uTopHor, uProgress);

        float lowBand = smoothstep(0.42, 0.64, h);
        float highBand = smoothstep(0.60, 0.94, h);
        vec3 col = mix(horCol, midCol, lowBand);
        col = mix(col, topCol, highBand);

        // Warm sunlit solar disc + atmospheric halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.88, 0.66) * pow(sunDot, 10.0) * 0.28;
        col += vec3(1.0, 0.96, 0.86) * smoothstep(0.996, 0.9992, sunDot) * 1.1;

        // High drifting stylized cirrus bands
        if (dir.y > 0.06) {
          vec2 cuv = dir.xz / (dir.y + 0.35) * 1.8;
          float c = noise(cuv + vec2(uTime * 0.012, -uTime * 0.005));
          c += 0.5 * noise(cuv * 2.1 - vec2(uTime * 0.008, 0.0));
          float wisps = smoothstep(0.95, 1.38, c) * smoothstep(0.06, 0.32, dir.y);
          vec3 cloudTint = mix(vec3(1.0, 0.97, 0.92), vec3(1.0, 0.80, 0.72), uProgress);
          col = mix(col, cloudTint, wisps * 0.36);
        }

        col = mix(col,pow(max(col,vec3(0.0)),vec3(1.45))*0.74,uCinematic);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Billowing animated cloud-sea plane far below the floating island spire. */
export function createCloudSeaMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uCinematic: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.y += sin(p.x * 0.045 + uTime * 0.25) * 1.2 + cos(p.z * 0.055 - uTime * 0.2) * 1.1;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uProgress;
      uniform float uCinematic;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.022;
        float n1 = vnoise(p + vec2(uTime * 0.025, uTime * 0.014));
        float n2 = vnoise(p * 2.15 - vec2(uTime * 0.018, -uTime * 0.01));
        float billow = clamp(n1 * 0.65 + n2 * 0.35, 0.0, 1.0);

        vec3 shadeCol = mix(vec3(0.68, 0.82, 0.89), vec3(0.76, 0.56, 0.68), uProgress);
        vec3 litCol = mix(vec3(1.0, 0.96, 0.89), vec3(1.0, 0.82, 0.70), uProgress);
        vec3 col = mix(shadeCol, litCol, smoothstep(0.28, 0.78, billow));

        float dist = length(vWorldPos.xz);
        float radialFade = 1.0 - smoothstep(105.0, 210.0, dist);
        float alpha = smoothstep(0.18, 0.65, billow) * radialFade * 0.88;
        col = mix(col,pow(max(col,vec3(0.0)),vec3(1.4))*0.77,uCinematic);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/** Expanding acoustic Croak wave ring shader (Dodo Duckie nod!). */
export function createPulseRingMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAlpha: { value: 0 },
      uColor: { value: new THREE.Color(0xffe173) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform float uAlpha;
      uniform vec3 uColor;
      void main() {
        float dist = length(vUv - 0.5) * 2.0;
        float ring = smoothstep(0.66, 0.84, dist) * (1.0 - smoothstep(0.88, 1.0, dist));
        gl_FragColor = vec4(uColor, ring * uAlpha);
      }
    `,
  });
}

/** Fresnel rim glow halo for grapple anchors & summit beacon. */
export function createFresnelMaterial(colorHex = 0xffe07a, power = 2.6) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uPower: { value: power },
      uIntensity: { value: 0.7 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uIntensity;
      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(vViewDir);
        float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), uPower);
        gl_FragColor = vec4(uColor * f * uIntensity, f * uIntensity);
      }
    `,
  });
}
