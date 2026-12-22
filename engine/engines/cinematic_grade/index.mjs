/** Moonskai cinematic grade adapter.
 * Source: user-provided ASTERBATTLE v6 photoGradePass.js, adapted to explicit injected backend and controlled profiles.
 * Apply to tone-mapped/display-domain scene colour before UI, not linear HDR lighting.
 * No claim of photorealism or mobile frame rate; measure on target hardware.
 */
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const GRADE_PROFILES=Object.freeze({
 reference:Object.freeze({sharpness:0,chromatic:0,vignette:0,grain:0,contrast:1,saturation:1,splitTone:0}),
 mobile:Object.freeze({sharpness:.12,chromatic:0,vignette:.08,grain:0,contrast:1.025,saturation:1.04,splitTone:.22}),
 cinema:Object.freeze({sharpness:.32,chromatic:.0008,vignette:.20,grain:.008,contrast:1.06,saturation:1.09,splitTone:.8}),
 asterbattle:Object.freeze({sharpness:.42,chromatic:.0014,vignette:.28,grain:.018,contrast:1.09,saturation:1.12,splitTone:1})
});
const limits={sharpness:[0,.65],chromatic:[0,.006],vignette:[0,.6],grain:[0,.035],contrast:[.7,1.4],saturation:[0,1.6],splitTone:[0,1]};
export function resolveGrade(profile='reference',overrides={}){
 const p=GRADE_PROFILES[profile==='vivid'?'asterbattle':profile];if(!p)throw Error('unknown grade profile');
 const out={...p};
 for(const [k,[lo,hi]] of Object.entries(limits)){if(k in overrides){if(!Number.isFinite(overrides[k]))throw Error('non-finite grade '+k);out[k]=clamp(overrides[k],lo,hi)}}
 return out;
}
function descriptor(T, settings) { return {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new T.Vector2(settings.width, settings.height) },
    uTime: { value: 0 },
    uSharpness: { value: settings.sharpness },
    uChromatic: { value: settings.chromatic },
    uVignette: { value: settings.vignette },
    uGrain: { value: settings.grain },
    uContrast: { value: settings.contrast },
    uSaturation: { value: settings.saturation },
    uWarpBoost: { value: 0.0 },
    uSplitTone: { value: settings.splitTone }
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
    uniform float uSplitTone;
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
      col *= mix(vec3(1.0), shadowTint, shMask * 0.35 * uSplitTone);
      col *= mix(vec3(1.0), highlightTint, hiMask * 0.28 * uSplitTone);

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
      float alpha = texture2D(tDiffuse, vUv).a;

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

      gl_FragColor = vec4(col, alpha);
    }
  `
};
}

export function createMoonskaiGradePass(T,ShaderPass,{profile='reference',width=1,height=1,overrides={}}={}){
 if(typeof T?.Vector2!=='function'||typeof ShaderPass!=='function')throw Error('renderer adapter required');
 const size=(x)=>{if(!Number.isFinite(x)||x<1)throw Error('invalid drawing buffer size');return Math.floor(x)};
 const pass=new ShaderPass(descriptor(T,{...resolveGrade(profile,overrides),width:size(width),height:size(height)}));
 const names={sharpness:'uSharpness',chromatic:'uChromatic',vignette:'uVignette',grain:'uGrain',contrast:'uContrast',saturation:'uSaturation',splitTone:'uSplitTone'};
 let disposed=false;
 return {pass,setSize(w,h){if(disposed)return;pass.uniforms.uResolution.value.set(size(w),size(h))},
 setProfile(p,o={}){if(disposed)return;const values=resolveGrade(p,o);for(const k of Object.keys(names))pass.uniforms[names[k]].value=values[k];pass.uniforms.uWarpBoost.value=0},
 update(time=0,warp=0){if(disposed)return;pass.uniforms.uTime.value=Number.isFinite(time)?time:0;pass.uniforms.uWarpBoost.value=clamp(Number.isFinite(warp)?warp:0,0,1)},
 dispose(){if(disposed)return;disposed=true;pass.dispose?.()}};
}
