/**
 * ASTERBATTLE v5 — Realistic Multi-Stage Volumetric Explosions (explosionFx.js)
 * Procedural FBM fireballs, billowing charred smoke plumes, feathered blast shockwaves,
 * directional molten spark streaks, and tumbling glowing hull debris.
 * Zero external textures required — generated once on offscreen canvases for 60fps.
 */
import * as THREE from 'three';

function makeFireballTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Layered noisy plasma cloud puffs
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(255,255,245,1.0)');
  g.addColorStop(0.22, 'rgba(255,220,120,0.95)');
  g.addColorStop(0.48, 'rgba(255,110,25,0.72)');
  g.addColorStop(0.75, 'rgba(180,30,10,0.32)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Add turbulent billowy sub-puffs for organic fire silhouette
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + (i % 3) * 0.4;
    const dist = 10 + (i % 4) * 7;
    const rx = 64 + Math.cos(ang) * dist;
    const ry = 64 + Math.sin(ang) * dist;
    const rad = 16 + (i % 3) * 8;
    const pg = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    pg.addColorStop(0, 'rgba(255,235,170,0.55)');
    pg.addColorStop(0.55, 'rgba(255,95,20,0.28)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const dist = 6 + (i % 3) * 11;
    const rx = 64 + Math.cos(ang) * dist;
    const ry = 64 + Math.sin(ang) * dist;
    const rad = 22 + (i % 4) * 7;
    const g = ctx.createRadialGradient(rx, ry, 3, rx, ry, rad);
    g.addColorStop(0, 'rgba(38,34,42,0.48)');
    g.addColorStop(0.6, 'rgba(20,18,24,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeShockwaveTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 34, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.45, 'rgba(255,220,170,0.85)');
  g.addColorStop(0.7, 'rgba(255,140,60,0.45)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const fireTex = makeFireballTexture();
const smokeTex = makeSmokeTexture();
const waveTex = makeShockwaveTexture();

const debrisGeo = new THREE.BoxGeometry(0.48, 0.14, 0.34);
const sparkGeo = new THREE.CylinderGeometry(0.035, 0.01, 1.45, 5);
sparkGeo.rotateX(Math.PI / 2);
const waveGeo = new THREE.PlaneGeometry(2.6, 2.6);

export class VolumetricExplosionManager {
  constructor(scene, lightPool) {
    this.scene = scene;
    this.lightPool = lightPool;
    this.active = [];
  }

  spawn(pos, colorHex = 0xff8822, scale = 1.0, ultra = true) {
    const group = new THREE.Group();
    group.position.copy(pos);

    if (this.lightPool) {
      this.lightPool.trigger(pos, colorHex, scale * 1.25, ultra);
    }

    const baseCol = new THREE.Color(colorHex);
    const coolCol = new THREE.Color(0x881408);

    // 1. Blinding white-hot core flash
    const flashMat = new THREE.SpriteMaterial({
      map: fireTex,
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const flash = new THREE.Sprite(flashMat);
    flash.scale.setScalar(3.2 * scale);
    group.add(flash);

    // 2. Layered turbulent volumetric fireball puffs
    const fireballs = [];
    const fbCount = ultra ? Math.round(7 + scale * 3.5) : 5;
    for (let i = 0; i < fbCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: fireTex,
        color: i % 3 === 0 ? 0xffeedd : colorHex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const sp = new THREE.Sprite(mat);
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      sp.position.copy(dir).multiplyScalar(Math.random() * 0.65 * scale);
      const baseScale = (1.6 + Math.random() * 2.1) * scale;
      sp.scale.setScalar(baseScale * 0.45);
      sp.userData = {
        vel: dir.multiplyScalar((2.5 + Math.random() * 7.5) * scale),
        baseScale,
        rotSpd: (Math.random() - 0.5) * 3.2,
        startCol: mat.color.clone()
      };
      group.add(sp);
      fireballs.push(sp);
    }

    // 3. Billowing dark smoke puffs trailing behind the blast
    const smokes = [];
    const smCount = ultra ? Math.round(5 + scale * 2.5) : 3;
    for (let i = 0; i < smCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: smokeTex,
        color: 0x3a3238,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      sp.position.copy(dir).multiplyScalar(0.35 * scale);
      const baseScale = (2.4 + Math.random() * 2.6) * scale;
      sp.scale.setScalar(baseScale * 0.5);
      sp.userData = {
        vel: dir.multiplyScalar((1.6 + Math.random() * 4.2) * scale),
        baseScale
      };
      group.add(sp);
      smokes.push(sp);
    }

    // 4. Dual feathered shockwave blast rings
    const waves = [];
    for (let w = 0; w < 2; w++) {
      const mat = new THREE.MeshBasicMaterial({
        map: waveTex,
        color: w === 0 ? colorHex : 0xffe4b8,
        transparent: true,
        opacity: w === 0 ? 0.92 : 0.68,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const mesh = new THREE.Mesh(waveGeo, mat);
      if (w === 1) {
        mesh.rotation.x = Math.PI * 0.45;
        mesh.rotation.y = Math.random() * Math.PI;
      }
      mesh.scale.setScalar(0.6 * scale);
      group.add(mesh);
      waves.push(mesh);
    }

    // 5. High-velocity molten spark streaks + tumbling metallic hull debris
    const sparks = [];
    const spCount = ultra ? Math.round(14 * Math.min(2.0, scale)) : 8;
    for (let i = 0; i < spCount; i++) {
      const isDebris = i % 4 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isDebris ? 0xffbb66 : (i % 2 === 0 ? 0xffffff : colorHex),
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending
      });
      const m = new THREE.Mesh(isDebris ? debrisGeo : sparkGeo, mat);
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const spd = (isDebris ? 10 + Math.random() * 16 : 22 + Math.random() * 34) * scale;
      m.lookAt(dir);
      m.userData = {
        vel: dir.multiplyScalar(spd),
        isDebris,
        spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9)
      };
      m.scale.setScalar((isDebris ? 0.75 : 0.65) + Math.random() * 0.7 * scale);
      group.add(m);
      sparks.push(m);
    }

    this.scene.add(group);
    this.active.push({
      group,
      flash,
      fireballs,
      smokes,
      waves,
      sparks,
      baseCol,
      coolCol,
      scale,
      life: 0,
      maxLife: 1.05 * Math.min(1.65, Math.max(0.7, scale))
    });
  }

  /**
   * Staggered secondary explosions for cinematic boss kills.
   */
  spawnBossCascade(pos, colorHex, ultra = true) {
    this.spawn(pos, colorHex, 2.35, ultra);
    for (let k = 1; k <= 3; k++) {
      const offset = new THREE.Vector3(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6
      );
      const targetPos = pos.clone().add(offset);
      setTimeout(() => {
        this.spawn(targetPos, k === 3 ? 0xffffff : colorHex, k === 3 ? 2.8 : 1.5, ultra);
      }, k * 145);
    }
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const ex = this.active[i];
      ex.life += dt;
      const p = ex.life / ex.maxLife;

      if (p >= 1) {
        this.scene.remove(ex.group);
        this.active.splice(i, 1);
        continue;
      }

      // Flash peaks fast and drops cleanly
      const flashP = Math.min(1, p * 4.2);
      ex.flash.scale.setScalar((3.2 + flashP * 5.2) * ex.scale);
      ex.flash.material.opacity = Math.max(0, 1 - flashP);

      // Fireballs expand, decelerate (drag), rotate, and cool from white/orange to deep crimson
      for (const fb of ex.fireballs) {
        fb.position.addScaledVector(fb.userData.vel, dt);
        fb.userData.vel.multiplyScalar(Math.max(0.84, 1 - dt * 2.8));
        const sc = fb.userData.baseScale * (0.45 + Math.pow(p, 0.55) * 1.65);
        fb.scale.setScalar(sc);
        fb.material.rotation += fb.userData.rotSpd * dt;
        fb.material.color.copy(fb.userData.startCol).lerp(ex.coolCol, Math.min(1, p * 1.35));
        fb.material.opacity = Math.max(0, (1 - Math.pow(p, 1.3)) * 0.92);
      }

      // Smoke fades in as fire cools, then billows and dissipates
      for (const sm of ex.smokes) {
        sm.position.addScaledVector(sm.userData.vel, dt);
        sm.userData.vel.multiplyScalar(Math.max(0.88, 1 - dt * 1.9));
        const sc = sm.userData.baseScale * (0.55 + p * 1.95);
        sm.scale.setScalar(sc);
        const smOp = p < 0.25 ? (p / 0.25) * 0.52 : Math.max(0, (1 - (p - 0.25) / 0.75) * 0.52);
        sm.material.opacity = smOp;
      }

      // Shockwaves blast outward
      for (let w = 0; w < ex.waves.length; w++) {
        const wv = ex.waves[w];
        const spd = w === 0 ? 15.5 : 11.5;
        wv.scale.addScalar(dt * spd * ex.scale);
        wv.material.opacity = Math.max(0, (1 - p * 1.45) * (w === 0 ? 0.9 : 0.65));
      }

      // Sparks & tumbling debris
      for (const sp of ex.sparks) {
        sp.position.addScaledVector(sp.userData.vel, dt);
        sp.userData.vel.multiplyScalar(Math.max(0.86, 1 - dt * 2.2));
        if (sp.userData.isDebris) {
          sp.rotation.x += sp.userData.spin.x * dt;
          sp.rotation.y += sp.userData.spin.y * dt;
          sp.rotation.z += sp.userData.spin.z * dt;
        }
        sp.material.opacity = Math.max(0, 1 - p * 1.2);
      }
    }
  }

  clear() {
    for (const ex of this.active) this.scene.remove(ex.group);
    this.active = [];
  }
}
