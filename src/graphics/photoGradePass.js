/**
 * ASTERBATTLE v6 — Photorealistic Pixel & Color Manipulation ShaderPass (photoGradePass.js)
 * Real-time cinema post-process:
 *  - Per-pixel adaptive micro-contrast sharpening (unsharp mask on luminance)
 *  - Cinema split-tone color grading (deep steel-cyan shadows, crisp neutral mids, warm incandescent highlights)
 *  - Subtle radial optical chromatic aberration (scales with barrel-roll / warp velocity)
 *  - Photographic micro-grain dither (eliminates 8-bit space-sky banding)
 *  - Subtle anamorphic lens vignette
 */
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const PhotoGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    uTime: { value: 0 },
    uSharpness: { value: 0.42 },
    uChromatic: { value: 0.0014 },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.018 },
    uContrast: { value: 1.09 },
    uSaturation: { value: 1.12 },
    uWarpBoost: { value: 0.0 }
  },

  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uSharpness;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uWarpBoost;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 applyFilmicGrade(vec3 col) {
      // S-curve filmic micro-contrast
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));

      // Subtle cinema split-toning: cool titanium-cyan shadows, warm solar highlights
      vec3 shadowTint = vec3(0.92, 0.99, 1.08);
      vec3 highlightTint = vec3(1.06, 1.01, 0.94);
      float hiMask = smoothstep(0.45, 0.95, lum);
      float shMask = 1.0 - smoothstep(0.05, 0.52, lum);
      col *= mix(vec3(1.0), shadowTint, shMask * 0.35);
      col *= mix(vec3(1.0), highlightTint, hiMask * 0.28);

      // Vibrance-aware saturation
      col = mix(vec3(lum), col, uSaturation);
      return clamp(col, 0.0, 1.0);
    }

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Radial optical chromatic aberration (stronger toward glass periphery & during barrel roll)
      float caAmt = (uChromatic + uWarpBoost * 0.0045) * smoothstep(0.18, 0.85, dist);
      vec2 caOffset = centered * caAmt;

      float r = texture2D(tDiffuse, vUv + caOffset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec3 center = vec3(r, g, b);

      // Per-pixel adaptive micro-contrast sharpening (4-tap Laplacian unsharp mask)
      if (uSharpness > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
        vec3 blur = (n + s + e + w) * 0.25;
        vec3 detail = center - blur;
        // Clamp haloing on extreme neon edges while sharpening metal rivets & panels
        detail = clamp(detail, vec3(-0.18), vec3(0.18));
        center = clamp(center + detail * uSharpness, 0.0, 1.0);
      }

      // Cinema color grade
      vec3 col = applyFilmicGrade(center);

      // Subtle optical lens vignette
      float vig = 1.0 - smoothstep(0.46, 0.96, dist) * uVignette;
      col *= vig;

      // Fine photographic micro-grain dither (crushes dark-sky 8-bit banding)
      float grain = (hash12(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
      col = clamp(col + grain, 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export function createPhotoGradePass(width, height) {
  const pass = new ShaderPass(PhotoGradeShader);
  pass.uniforms.uResolution.value.set(width, height);
  return pass;
}
