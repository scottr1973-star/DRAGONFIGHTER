/**
 * DRAGON FIGHTER v4.1 — Volumetric Turbulent Fireballs & Realm-Specific Elemental Nova Comets
 * Built for the Moonskai Game Machine runtime.
 * - Regular Dragonfire ('breath'): Roaring multi-layered turbulent fireball with flame tail & ember puffs.
 * - Elemental Nova ('nova'): Massive LONG realm-tailored elemental comet/lance:
 *     * European Highlands: Molten Inferno Comet (long roaring gold-crimson flame lance + ember/smoke wake)
 *     * Imperial Jade Sky: Celestial Jade Spirit-Flame Comet (emerald-gold spiraling serpent lance)
 *     * Frostspire Fjord: Glacial Cryo-Comet (jagged arctic ice-flame spear + frost vapor trail)
 *     * Solar Quetzal: Radiant Sun-Flare Comet (blazing solar-gold & turquoise plasma comet)
 * - Enemy Fireballs ('enemy'): Churning turbulent fireballs with streaking flame tails.
 */
import * as THREE from 'three';

/* ===== Procedural Soft Flame & Smoke Textures ===== */
function makeFlameSpriteTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  ctx.clearRect(0, 0, size, size);
  const blobs = [
    { x: 0,   y: 4,   r: 52, a: 0.95 },
    { x: -12, y: -6,  r: 36, a: 0.65 },
    { x: 14,  y: -10, r: 34, a: 0.65 },
    { x: -4,  y: -22, r: 28, a: 0.55 },
    { x: 6,   y: -28, r: 22, a: 0.45 },
    { x: 0,   y: 12,  r: 30, a: 0.85 }
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(cx + b.x, cy + b.y, 2, cx + b.x, cy + b.y, b.r);
    g.addColorStop(0.0, `rgba(255,255,255,${b.a})`);
    g.addColorStop(0.32, `rgba(255,235,170,${b.a * 0.85})`);
    g.addColorStop(0.68, `rgba(255,140,40,${b.a * 0.42})`);
    g.addColorStop(1.0, 'rgba(255,60,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmokeSpriteTexture() {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.48);
  g.addColorStop(0.0, 'rgba(72,58,50,0.52)');
  g.addColorStop(0.55, 'rgba(42,34,30,0.28)');
  g.addColorStop(1.0, 'rgba(20,16,14,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/* ===== GLSL Turbulent Fireball Core Shader ===== */
const FIRE_CORE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uTurbulence;
  uniform float uStretchZ;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vNoise;
  varying vec3 vLocalPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * noise3(p);
      p = p * 2.08 + vec3(1.7, 9.2, 4.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 p = position;
    vec3 samplePos = p * 2.3 + vec3(uSeed, uTime * 3.8, -uTime * 12.0);
    float n = fbm(samplePos);
    vNoise = n;
    vLocalPos = p;

    float tailFactor = smoothstep(-0.6, 1.0, p.z);
    float disp = (n - 0.42) * uTurbulence * (0.65 + tailFactor * 1.2);
    vec3 displaced = p + normal * disp;
    displaced.z *= uStretchZ;
    displaced.z += tailFactor * (n * 0.65 * uStretchZ);

    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FIRE_CORE_FRAG = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uOuterColor;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vNoise;
  varying vec3 vLocalPos;

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float heat = clamp(ndotv * 0.72 + vNoise * 0.62 - smoothstep(0.1, 1.15, vLocalPos.z) * 0.35, 0.0, 1.0);
    vec3 col = mix(uOuterColor, uMidColor, smoothstep(0.12, 0.58, heat));
    col = mix(col, uCoreColor, smoothstep(0.56, 0.92, heat));
    float flicker = 0.92 + 0.16 * sin(uTime * 28.0 + vNoise * 12.0);
    gl_FragColor = vec4(col * (1.58 * flicker), 1.0);
  }
`;

/* ===== GLSL Animated Eroded Flame Wake Cone Shader ===== */
const FIRE_TAIL_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uWhip;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float tip = 1.0 - uv.y;
    p.x += sin(uTime * 22.0 + uv.y * 10.0 + uSeed) * uWhip * tip;
    p.y += cos(uTime * 19.0 + uv.y * 9.0 + uSeed * 1.7) * uWhip * tip;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FIRE_TAIL_FRAG = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uOuterColor;
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;

  float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash2(i);
    float b = hash2(i + vec2(1.0, 0.0));
    float c = hash2(i + vec2(0.0, 1.0));
    float d = hash2(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 uv = vec2(vUv.x * 5.2 + uSeed, vUv.y * 3.2 + uTime * 6.4);
    float n = noise2(uv) * 0.65 + noise2(uv * 2.4 + vec2(1.4, uTime * 3.8)) * 0.35;
    float mask = smoothstep(0.04, 0.80, vUv.y) * smoothstep(0.24, 0.76, n + vUv.y * 0.44);
    if (mask < 0.04) discard;

    vec3 col = mix(uOuterColor, uMidColor, smoothstep(0.16, 0.62, vUv.y * n * 1.65));
    col = mix(col, uCoreColor, smoothstep(0.68, 0.98, vUv.y));
    gl_FragColor = vec4(col * 1.50, mask * 0.90);
  }
`;

/* ===== Realm-Specific Elemental Palettes ===== */
const REALM_PALETTES = {
  european: {
    core: 0xfff8dc,
    mid: 0xff7b1a,
    outer: 0xb81a04,
    accent: 0xffd24d,
    smokeColor: 0x362822
  },
  chinese: {
    core: 0xf4fff6,
    mid: 0x26f098,
    outer: 0x0b7a52,
    accent: 0xffd44a,
    smokeColor: 0x1d382e
  },
  nordic: {
    core: 0xffffff,
    mid: 0x5ce0ff,
    outer: 0x1266b8,
    accent: 0xc8f6ff,
    smokeColor: 0x3b5972
  },
  aztec: {
    core: 0xfffbe0,
    mid: 0xffb81c,
    outer: 0xd9380c,
    accent: 0x22e8b8,
    smokeColor: 0x423018
  }
};

function getRealmPalette(kind, realmId, fallbackColorHex) {
  const base = REALM_PALETTES[realmId] || REALM_PALETTES.european;
  if (kind === 'enemy') {
    const mid = new THREE.Color(fallbackColorHex || 0xff4018);
    const outer = mid.clone().multiplyScalar(0.5);
    return {
      core: new THREE.Color(0xfff4cc),
      mid,
      outer,
      accent: mid.clone().lerp(new THREE.Color(0xffb84d), 0.5),
      smokeColor: 0x322420
    };
  }
  return {
    core: new THREE.Color(base.core),
    mid: new THREE.Color(base.mid),
    outer: new THREE.Color(base.outer),
    accent: new THREE.Color(base.accent),
    smokeColor: base.smokeColor
  };
}

/* ===== Build Helical Elemental Ribbon Geometry for Long Nova Comets ===== */
function buildSpiralRibbonGeo(length = 11.5, radiusStart = 1.15, turns = 2.6, phaseOffset = 0) {
  const pts = [];
  const segs = 36;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const z = t * length;
    const r = radiusStart * (1 - t * 0.82) * (0.55 + Math.sin(t * Math.PI) * 0.65);
    const ang = t * Math.PI * 2 * turns + phaseOffset;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 36, 0.16, 6, false);
}

export class FireballVfxManager {
  constructor(scene) {
    this.scene = scene;
    this.flameTex = makeFlameSpriteTexture();
    this.smokeTex = makeSmokeSpriteTexture();

    // Shared geometries
    this.coreGeo = new THREE.IcosahedronGeometry(0.76, 2);

    // Regular fireball flame wake (punchy 4.8m blazing tail — upgraded to Nova-tier richness!)
    this.breathTailGeo = new THREE.ConeGeometry(0.95, 4.8, 12, 8, true);
    this.breathTailGeo.rotateX(Math.PI / 2);
    this.breathTailGeo.translate(0, 0, 2.4);

    // Long Nova Elemental Comet wake (massive 12.5m roaring flame lance!)
    this.novaTailInnerGeo = new THREE.ConeGeometry(1.15, 11.8, 14, 14, true);
    this.novaTailInnerGeo.rotateX(Math.PI / 2);
    this.novaTailInnerGeo.translate(0, 0, 5.9);

    this.novaTailOuterGeo = new THREE.ConeGeometry(1.75, 13.6, 14, 14, true);
    this.novaTailOuterGeo.rotateX(Math.PI / 2);
    this.novaTailOuterGeo.translate(0, 0, 6.8);

    // Dual spiraling elemental ribbons wrapped around the Long Nova comet tail
    this.spiralGeoA = buildSpiralRibbonGeo(11.6, 1.35, 2.6, 0);
    this.spiralGeoB = buildSpiralRibbonGeo(11.6, 1.35, 2.6, Math.PI);

    // Glacial ice-shard ring for Frostspire Nordic Nova
    this.iceShardGeo = new THREE.OctahedronGeometry(0.45, 0);
    this.iceShardGeo.scale(0.5, 0.5, 2.8);

    this.activeFireballs = new Set();
    this.trailParticles = [];
    this.maxTrailParticles = 280;
    this._tmpDir = new THREE.Vector3();
    this._tmpTarget = new THREE.Vector3();
  }

  /**
   * Creates a volumetric fireball ('breath' | 'enemy') OR a long realm-specific elemental comet ('nova').
   * @param {'breath'|'nova'|'enemy'} kind
   * @param {string} realmId
   * @param {number} fallbackColorHex
   */
  createFireball(kind = 'breath', realmId = 'european', fallbackColorHex = 0xff7b1a) {
    const palette = getRealmPalette(kind, realmId, fallbackColorHex);
    const seed = Math.random() * 100.0;
    const isNova = kind === 'nova';
    const scale = isNova ? 1.38 : (kind === 'enemy' ? 1.15 : 1.08);

    const group = new THREE.Group();
    group.scale.setScalar(scale);

    // 1. Churning Turbulent Core (stretched into a spearhead for Long Nova)
    const coreUniforms = {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uTurbulence: { value: isNova ? 0.44 : 0.36 },
      uStretchZ: { value: isNova ? 2.15 : 1.25 },
      uCoreColor: { value: palette.core },
      uMidColor: { value: palette.mid },
      uOuterColor: { value: palette.outer }
    };
    const coreMat = new THREE.ShaderMaterial({
      uniforms: coreUniforms,
      vertexShader: FIRE_CORE_VERT,
      fragmentShader: FIRE_CORE_FRAG
    });
    const coreMesh = new THREE.Mesh(this.coreGeo, coreMat);
    group.add(coreMesh);

    // 2. Animated Eroded Flame Wake Cone(s)
    const tailUniforms = {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uWhip: { value: isNova ? 0.65 : 0.30 },
      uCoreColor: { value: palette.core },
      uMidColor: { value: palette.mid },
      uOuterColor: { value: palette.outer }
    };
    const tailMat = new THREE.ShaderMaterial({
      uniforms: tailUniforms,
      vertexShader: FIRE_TAIL_VERT,
      fragmentShader: FIRE_TAIL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

    let spiralGroup = null;
    if (isNova) {
      // Massive LONG elemental flame comet!
      const innerTail = new THREE.Mesh(this.novaTailInnerGeo, tailMat);
      group.add(innerTail);

      const outerTail = new THREE.Mesh(this.novaTailOuterGeo, tailMat);
      outerTail.rotation.z = Math.PI * 0.5;
      group.add(outerTail);

      // Realm-specific spinning elemental spiral wrap around the long comet tail
      spiralGroup = new THREE.Group();
      const ribbonMat = new THREE.MeshBasicMaterial({
        color: palette.accent,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      spiralGroup.add(new THREE.Mesh(this.spiralGeoA, ribbonMat));
      spiralGroup.add(new THREE.Mesh(this.spiralGeoB, ribbonMat));

      // Frostspire Fjord: add orbiting glacial crystal spears along the cryo-comet!
      if (realmId === 'nordic') {
        const iceMat = new THREE.MeshBasicMaterial({
          color: 0xd8f8ff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending
        });
        for (let k = 0; k < 5; k++) {
          const shard = new THREE.Mesh(this.iceShardGeo, iceMat);
          const ang = (k / 5) * Math.PI * 2;
          shard.position.set(Math.cos(ang) * 1.15, Math.sin(ang) * 1.15, 1.8 + k * 1.1);
          spiralGroup.add(shard);
        }
      }
      group.add(spiralGroup);
    } else {
      // Regular Dragonfire & Enemy Fireballs: rich dual-sheath flaming fireball
      const tailMesh = new THREE.Mesh(this.breathTailGeo, tailMat);
      group.add(tailMesh);
      const crossTail = new THREE.Mesh(this.breathTailGeo, tailMat);
      crossTail.rotation.z = Math.PI * 0.5;
      crossTail.scale.set(1.18, 1.18, 1.08);
      group.add(crossTail);
    }

    // 3. Irregular Flame-Wisp Corona at the head
    const corona = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.flameTex,
      color: isNova ? palette.accent : palette.mid,
      transparent: true,
      opacity: isNova ? 0.92 : 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    const baseCorona = isNova ? 3.5 : 2.55;
    corona.scale.set(baseCorona, baseCorona, 1);
    group.add(corona);

    const fxData = {
      group,
      coreUniforms,
      tailUniforms,
      corona,
      baseCorona,
      spiralGroup,
      palette,
      kind,
      realmId,
      scale,
      trailAccum: 0,
      spinSpeed: (Math.random() > 0.5 ? 1 : -1) * (isNova ? 9.5 : 6.0)
    };
    group.userData.fireballFx = fxData;
    this.activeFireballs.add(fxData);
    return group;
  }

  /** Orient fireball so its roaring flame tail streams opposite its velocity vector. */
  orientAlongVelocity(group, vel) {
    if (!vel || vel.lengthSq() < 0.001) return;
    this._tmpDir.copy(vel).normalize();
    this._tmpTarget.copy(group.position).sub(this._tmpDir);
    group.lookAt(this._tmpTarget);
  }

  /** Emit a burst of flame puffs right out of the dragon's jaws when firing. */
  spawnMawBurst(origin, vel, realmId = 'european', count = 5) {
    const palette = getRealmPalette('breath', realmId);
    for (let i = 0; i < count; i++) {
      this._spawnParticle(
        origin,
        vel.clone().multiplyScalar(0.16 + Math.random() * 0.14).add(
          new THREE.Vector3((Math.random() - 0.5) * 6.5, (Math.random() - 0.5) * 6.5, (Math.random() - 0.5) * 4)
        ),
        i === 0 ? palette.core : palette.mid,
        1.25 + Math.random() * 1.0,
        0.18 + Math.random() * 0.12,
        false,
        palette.smokeColor
      );
    }
  }

  _spawnParticle(pos, vel, color, size, maxLife, isSmoke = false, smokeColorHex = 0x382a24) {
    if (this.trailParticles.length >= this.maxTrailParticles) {
      const oldest = this.trailParticles.shift();
      this.scene.remove(oldest.sprite);
      oldest.sprite.material.dispose();
    }
    const mat = new THREE.SpriteMaterial({
      map: isSmoke ? this.smokeTex : this.flameTex,
      color: isSmoke ? smokeColorHex : color.clone(),
      transparent: true,
      opacity: isSmoke ? 0.44 : 0.88,
      blending: isSmoke ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(size, size, 1);
    mat.rotation = Math.random() * Math.PI * 2;
    this.scene.add(sprite);
    this.trailParticles.push({
      sprite,
      vel,
      life: maxLife,
      maxLife,
      startSize: size,
      isSmoke,
      rotVel: (Math.random() - 0.5) * 4.5
    });
  }

  release(group) {
    const fx = group?.userData?.fireballFx;
    if (!fx) return;
    this.activeFireballs.delete(fx);
    group.traverse((obj) => {
      if (obj.material && obj.material.dispose) obj.material.dispose();
    });
  }

  clear() {
    for (const p of this.trailParticles) {
      this.scene.remove(p.sprite);
      p.sprite.material.dispose();
    }
    this.trailParticles = [];
    this.activeFireballs.clear();
  }

  /** Step all active fireball shaders, spiral comets, and billowing flame/smoke trails. */
  update(dt, time, ultraGfx = true) {
    const baseRate = ultraGfx ? 0.020 : 0.044;
    for (const fx of this.activeFireballs) {
      fx.coreUniforms.uTime.value = time;
      fx.tailUniforms.uTime.value = time;
      fx.corona.material.rotation += fx.spinSpeed * dt;
      const pulse = fx.baseCorona + Math.sin(time * 30.0 + fx.coreUniforms.uSeed.value) * 0.45;
      fx.corona.scale.set(pulse, pulse, 1);
      if (fx.spiralGroup) {
        fx.spiralGroup.rotation.z += fx.spinSpeed * 1.15 * dt;
      }

      const rate = fx.kind === 'nova' ? baseRate * 0.65 : baseRate;
      fx.trailAccum += dt;
      if (fx.trailAccum >= rate) {
        fx.trailAccum = 0;
        const p = fx.group.position;
        const spread = (fx.kind === 'nova' ? 0.95 : 0.55) * fx.scale;
        const jitter = new THREE.Vector3(
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * spread
        );
        const drift = new THREE.Vector3(
          (Math.random() - 0.5) * 4.5,
          2.2 + Math.random() * 3.5,
          (Math.random() - 0.5) * 4.5
        );
        const puffColor = Math.random() < 0.35
          ? fx.palette.core
          : (fx.kind === 'nova' && Math.random() < 0.45 ? fx.palette.accent : fx.palette.mid);

        this._spawnParticle(
          p.clone().add(jitter),
          drift,
          puffColor,
          (fx.kind === 'nova' ? 2.8 : 1.75) * fx.scale,
          fx.kind === 'nova' ? 0.42 : 0.24,
          false,
          fx.palette.smokeColor
        );
        if (ultraGfx && Math.random() < (fx.kind === 'nova' ? 0.52 : 0.30)) {
          this._spawnParticle(
            p.clone().add(jitter),
            drift.clone().multiplyScalar(0.8),
            fx.palette.outer,
            (fx.kind === 'nova' ? 3.2 : 1.85) * fx.scale,
            fx.kind === 'nova' ? 0.55 : 0.38,
            true,
            fx.palette.smokeColor
          );
        }
      }
    }

    for (let i = this.trailParticles.length - 1; i >= 0; i--) {
      const tp = this.trailParticles[i];
      tp.life -= dt;
      if (tp.life <= 0) {
        this.scene.remove(tp.sprite);
        tp.sprite.material.dispose();
        this.trailParticles.splice(i, 1);
        continue;
      }
      tp.sprite.position.addScaledVector(tp.vel, dt);
      const frac = tp.life / tp.maxLife;
      const grow = tp.isSmoke ? (1.0 + (1.0 - frac) * 1.45) : (0.55 + frac * 0.78);
      const sz = tp.startSize * grow;
      tp.sprite.scale.set(sz, sz, 1);
      tp.sprite.material.opacity = tp.isSmoke ? (frac * 0.40) : (frac * frac * 0.88);
      tp.sprite.material.rotation += tp.rotVel * dt;
    }
  }
}
