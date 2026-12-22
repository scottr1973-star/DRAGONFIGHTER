/**
 * DRAGON FIGHTER v7 — Razor-Crisp Animated-Feature Cinema Film-Grade ShaderPass
 * Clean, sharp, feature-film clarity (zero cartoon-outline gimmicks, zero muddy shadows):
 *  - Crisp adaptive micro-contrast sharpening on dragon scales, stonework, trees & water
 *  - Rich warm-golden highlights & luminous atmospheric shadows
 *  - Vibrant natural color balance
 */
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const PhotoGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    uTime: { value: 0 },
    uSharpness: { value: 0.48 },
    uChromatic: { value: 0.0005 },
    uVignette: { value: 0.18 },
    uGrain: { value: 0.008 },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.18 },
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

    vec3 applyCinemaGrade(vec3 col) {
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.94, 0.98, 1.05);
      vec3 highlightTint = vec3(1.06, 1.02, 0.94);
      float hiMask = smoothstep(0.46, 0.96, lum);
      float shMask = 1.0 - smoothstep(0.05, 0.48, lum);
      col *= mix(vec3(1.0), shadowTint, shMask * 0.28);
      col *= mix(vec3(1.0), highlightTint, hiMask * 0.28);
      col = mix(vec3(lum), col, uSaturation);
      return clamp(col, 0.0, 1.0);
    }

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      float caAmt = (uChromatic + uWarpBoost * 0.0035) * smoothstep(0.26, 0.90, dist);
      vec2 caOffset = centered * caAmt;

      vec3 center = vec3(
        texture2D(tDiffuse, vUv + caOffset).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - caOffset).b
      );

      if (uSharpness > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
        vec3 blur = (n + s + e + w) * 0.25;
        vec3 detail = clamp(center - blur, vec3(-0.15), vec3(0.15));
        center = clamp(center + detail * uSharpness, 0.0, 1.0);
      }

      vec3 col = applyCinemaGrade(center);
      float vig = 1.0 - smoothstep(0.52, 0.98, dist) * uVignette;
      col *= vig;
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
