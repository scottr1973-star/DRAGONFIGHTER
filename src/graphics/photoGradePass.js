/**
 * DRAGON FIGHTER v6 — High-End DreamWorks Animated-Feature ShaderPass
 * Unifies the entire 3D world (dragons, cliffs, trees, castles, pagodas, river, fire)
 * into a cohesive high-end DreamWorks / Puss in Boots stylized CGI animated-film look:
 *  - Subtle luminance-guided Sobel silhouette contour accent (crisp animated-feature definition)
 *  - Soft painterly tonal roll-off & vibrant warm-golden sun vs. lush cool-sky color harmony
 *  - Luminous lifted shadows (zero muddy grey/black)
 *  - Subtle filmic vignette & anti-banding dither
 */
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const PhotoGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    uTime: { value: 0 },
    uSharpness: { value: 0.36 },
    uOutlineStrength: { value: 0.24 },
    uChromatic: { value: 0.0004 },
    uVignette: { value: 0.16 },
    uGrain: { value: 0.006 },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.32 },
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
    uniform float uOutlineStrength;
    uniform float uChromatic;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uWarpBoost;
    varying vec2 vUv;

    float luma(vec3 c) {
      return dot(c, vec3(0.2126, 0.7152, 0.0722));
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 applyDreamworksGrade(vec3 col) {
      // Luminous animated-film shadow lift (rich deep indigo-teal shadows, never muddy black)
      col = col * 0.95 + vec3(0.018, 0.022, 0.034);

      // Soft painterly S-curve contrast
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float lum = luma(col);

      // DreamWorks warm sunlit gold highlights vs. rich atmospheric cool-sky shadows
      vec3 shadowTint = vec3(0.90, 0.98, 1.12);
      vec3 highlightTint = vec3(1.09, 1.04, 0.92);
      float hiMask = smoothstep(0.40, 0.94, lum);
      float shMask = 1.0 - smoothstep(0.05, 0.48, lum);
      col *= mix(vec3(1.0), shadowTint, shMask * 0.36);
      col *= mix(vec3(1.0), highlightTint, hiMask * 0.36);

      // Vibrant animated-feature saturation (protects blazing fire highlights from clipping)
      float satBoost = mix(uSaturation, 1.08, smoothstep(0.68, 0.98, lum));
      col = mix(vec3(lum), col, satBoost);
      return clamp(col, 0.0, 1.0);
    }

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      float caAmt = (uChromatic + uWarpBoost * 0.0032) * smoothstep(0.28, 0.92, dist);
      vec2 caOffset = centered * caAmt;

      vec3 center = vec3(
        texture2D(tDiffuse, vUv + caOffset).r,
        texture2D(tDiffuse, vUv).g,
        texture2D(tDiffuse, vUv - caOffset).b
      );

      // 3x3 neighborhood for subtle painterly smoothing + stylized animated-film silhouette contours
      vec3 tl = texture2D(tDiffuse, vUv + vec2(-texel.x,  texel.y)).rgb;
      vec3 tc = texture2D(tDiffuse, vUv + vec2( 0.0,      texel.y)).rgb;
      vec3 tr = texture2D(tDiffuse, vUv + vec2( texel.x,  texel.y)).rgb;
      vec3 ml = texture2D(tDiffuse, vUv + vec2(-texel.x,  0.0)).rgb;
      vec3 mr = texture2D(tDiffuse, vUv + vec2( texel.x,  0.0)).rgb;
      vec3 bl = texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)).rgb;
      vec3 bc = texture2D(tDiffuse, vUv + vec2( 0.0,     -texel.y)).rgb;
      vec3 br = texture2D(tDiffuse, vUv + vec2( texel.x, -texel.y)).rgb;

      // Sobel edge detection on luminance for refined DreamWorks/Puss-in-Boots silhouette ink accent
      float gx = -luma(tl) - 2.0 * luma(ml) - luma(bl) + luma(tr) + 2.0 * luma(mr) + luma(br);
      float gy = -luma(tl) - 2.0 * luma(tc) - luma(tr) + luma(bl) + 2.0 * luma(bc) + luma(br);
      float edge = smoothstep(0.14, 0.42, length(vec2(gx, gy)));

      // Soft painterly surface denoise on flat areas while keeping sculpted edges super crisp
      vec3 smoothCol = (tl + tc + tr + ml + center * 2.0 + mr + bl + bc + br) / 10.0;
      vec3 baseCol = mix(smoothCol, center, clamp(0.45 + edge * 0.55, 0.0, 1.0));

      // Gentle micro-contrast pop
      vec3 detail = clamp(center - smoothCol, vec3(-0.12), vec3(0.12));
      baseCol = clamp(baseCol + detail * uSharpness, 0.0, 1.0);

      // Apply warm DreamWorks stylized color grade
      vec3 col = applyDreamworksGrade(baseCol);

      // Subtle warm-indigo animated-film contour accent (never harsh black lines, never darkens fire)
      float fireProtect = 1.0 - smoothstep(0.75, 0.96, luma(col));
      vec3 inkTint = col * vec3(0.42, 0.46, 0.56);
      col = mix(col, inkTint, edge * uOutlineStrength * fireProtect);

      // Gentle optical vignette
      float vig = 1.0 - smoothstep(0.54, 0.98, dist) * uVignette;
      col *= vig;

      // Ultra-fine anti-banding dither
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
