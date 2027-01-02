/**
 * DRAGON FIGHTER v5 — Photorealistic Flowing & Skybox-Reflective Canyon Water Shader
 * Built for the Moonskai Game Machine runtime.
 * Features:
 * - Multi-octave scrolling flowing water waves & analytical surface normal ripples
 * - True Fresnel equirectangular reflection of the realm's live 2K skybox
 * - Blazing animated sun-glitter specular highlights across moving wave crests
 * - Deep-to-shallow shoreline color transition + animated whitewater riverbank foam
 */
import * as Moon from '../../moonstone/index.mjs';

const WATER_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 p = position;
    // Subtle rolling river surface swells flowing toward the player (+Z)
    float w1 = sin(p.z * 0.085 - uTime * 3.8 + p.x * 0.12) * 0.16;
    float w2 = cos(p.x * 0.24 + p.z * 0.14 - uTime * 4.6) * 0.09;
    p.y += w1 + w2;

    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform sampler2D uSkyMap;
  uniform float uTime;
  uniform float uScroll;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec3 vWorldPos;
  varying vec2 vUv;

  const float PI = 3.14159265359;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float waveHeight(vec2 p, float t) {
    // Flowing current moves along +Z (p.y increases toward player)
    vec2 flow1 = p * vec2(0.22, 0.14) + vec2(0.0, -t * 1.9);
    vec2 flow2 = p * vec2(0.48, 0.36) + vec2(t * 0.35, -t * 2.8);
    vec2 flow3 = p * vec2(1.15, 0.92) + vec2(-t * 0.55, -t * 4.1);
    float h = noise2(flow1) * 0.55 + noise2(flow2) * 0.30 + noise2(flow3) * 0.15;
    return h;
  }

  vec3 sampleEquirectSky(vec3 dir) {
    vec3 d = normalize(dir);
    float u = atan(d.z, d.x) / (2.0 * PI) + 0.5;
    float v = asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5;
    return texture2D(uSkyMap, vec2(u, v)).rgb;
  }

  void main() {
    vec2 wp = vec2(vWorldPos.x, vWorldPos.z - uScroll);
    float eps = 0.38;
    float hC = waveHeight(wp, uTime);
    float hX = waveHeight(wp + vec2(eps, 0.0), uTime);
    float hZ = waveHeight(wp + vec2(0.0, eps), uTime);

    // Analytical perturbed water normal
    vec3 N = normalize(vec3((hC - hX) * 1.65, 1.0, (hC - hZ) * 1.65));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    // True Fresnel skybox reflection!
    vec3 R = reflect(-V, N);
    R.y = abs(R.y) * 0.85 + 0.08;
    vec3 skyRefl = sampleEquirectSky(R);
    float fresnel = clamp(0.08 + 0.88 * pow(1.0 - max(dot(N, V), 0.0), 3.2), 0.0, 0.96);

    // v19.7 Crystal-clear aerial river channel: sapphire center -> glowing turquoise shallows + submerged pebbles & caustics
    float edgeDist = abs(vUv.x - 0.5) * 2.0; // 0 at center, 1 at edge
    float shallowMask = smoothstep(0.28, 0.90, edgeDist);
    float pebbleN = noise2(wp * 1.4 + N.xz * 1.2);
    float caust1 = pow(1.0 - abs(noise2(wp * 0.42 + vec2(uTime * 0.22, -uTime * 0.35)) * 2.0 - 1.0), 4.2);
    float caust2 = pow(1.0 - abs(noise2(wp * 0.65 + vec2(-uTime * 0.18, -uTime * 0.28) + 2.4) * 2.0 - 1.0), 4.6);
    vec3 bedCol = mix(vec3(0.08, 0.24, 0.28), vec3(0.28, 0.44, 0.42), pebbleN);
    vec3 waterBody = mix(uDeepColor, uShallowColor, shallowMask);
    waterBody = mix(waterBody, bedCol, shallowMask * 0.36);
    waterBody += vec3(0.22, 0.62, 0.68) * max(caust1, caust2) * (0.35 + shallowMask * 0.55);

    // Combine body & skybox reflection via Fresnel (slightly clearer from aerial view)
    vec3 col = mix(waterBody, skyRefl * 1.12, clamp(fresnel * 0.78, 0.04, 0.76));

    // Crisp animated sun-glitter specular path dancing across wave crests
    vec3 H = normalize(L + V);
    float specBroad = pow(max(dot(N, H), 0.0), 36.0) * 0.48;
    float specSharp = pow(max(dot(N, H), 0.0), 220.0) * 2.1;
    col += uSunColor * (specBroad + specSharp);

    // Animated whitewater foam along both riverbanks + subtle current streaks
    float foamNoise = noise2(wp * vec2(0.45, 0.25) + vec2(0.0, -uTime * 2.4));
    float bankFoam = smoothstep(0.76, 0.95, edgeDist + (foamNoise - 0.5) * 0.18);
    float streakFoam = smoothstep(0.74, 0.88, hC) * 0.16;
    col = mix(col, vec3(0.92, 0.96, 1.0), clamp(bankFoam * 0.68 + streakFoam, 0.0, 0.78));

    // Soft shoreline alpha feathering so water blends seamlessly into rocky banks
    float alpha = 1.0 - smoothstep(0.90, 1.0, edgeDist);

    // Distance atmospheric fog blend matching scene.fog
    float camDist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(uFogNear, uFogFar, camDist);
    col = mix(col, uFogColor, fogFactor);

    gl_FragColor = vec4(col, alpha * 0.94);
  }
`;

const REALM_WATER_STYLES = {
  european: { deep: 0x0b3d5c, shallow: 0x1ea6b8 },
  chinese:  { deep: 0x094842, shallow: 0x1ab59c },
  nordic:   { deep: 0x082f59, shallow: 0x1d94cc },
  aztec:    { deep: 0x0b4c42, shallow: 0x20b296 }
};

export function createFlowingRiver(realm, skyTex, sunPos) {
  const style = REALM_WATER_STYLES[realm.id] || REALM_WATER_STYLES.european;
  const uniforms = {
    uSkyMap:       { value: skyTex },
    uTime:         { value: 0 },
    uScroll:       { value: 0 },
    uDeepColor:    { value: new Moon.Color(style.deep) },
    uShallowColor: { value: new Moon.Color(style.shallow) },
    uSunColor:     { value: new Moon.Color(realm.sunColor) },
    uSunDir:       { value: sunPos.clone().normalize() },
    uFogColor:     { value: new Moon.Color(realm.fogColor) },
    uFogNear:      { value: realm.fogNear },
    uFogFar:       { value: realm.fogFar }
  };

  const mat = new Moon.ShaderMaterial({
    uniforms,
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false
  });

  const geo = new Moon.PlaneGeometry(54, 780, 28, 64);
  geo.rotateX(-Math.PI / 2);
  const mesh = new Moon.Mesh(geo, mat);
  mesh.position.set(0, -19.2, -325);
  mesh.userData.waterUniforms = uniforms;
  return mesh;
}
