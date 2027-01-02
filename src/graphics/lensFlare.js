/**
 * ASTERBATTLE v6 — Photorealistic Star Corona & Anamorphic Lens Flare (lensFlare.js)
 * Procedural blazing distant star, horizontal anamorphic cinema streak, and soft radial halo.
 */
import * as Moon from '../../moonstone/index.mjs';

function makeStarCoronaTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 124);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.12, 'rgba(235,248,255,0.92)');
  g.addColorStop(0.32, 'rgba(130,205,255,0.38)');
  g.addColorStop(0.65, 'rgba(60,120,255,0.08)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new Moon.CanvasTexture(c);
  tex.colorSpace = Moon.SRGBColorSpace;
  return tex;
}

function makeAnamorphicStreakTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 32, 512, 32);
  g.addColorStop(0.0, 'rgba(0,0,0,0)');
  g.addColorStop(0.25, 'rgba(100,200,255,0.22)');
  g.addColorStop(0.46, 'rgba(220,245,255,0.85)');
  g.addColorStop(0.5, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.54, 'rgba(220,245,255,0.85)');
  g.addColorStop(0.75, 'rgba(100,200,255,0.22)');
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 24, 512, 16);

  const vg = ctx.createRadialGradient(256, 32, 2, 256, 32, 240);
  vg.addColorStop(0, 'rgba(255,255,255,0.45)');
  vg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 512, 64);

  const tex = new Moon.CanvasTexture(c);
  tex.colorSpace = Moon.SRGBColorSpace;
  return tex;
}

const coronaTex = makeStarCoronaTex();
const streakTex = makeAnamorphicStreakTex();

export function createKeyStarFlare(skin) {
  const group = new Moon.Group();
  group.position.set(115, 165, -620);

  const core = new Moon.Sprite(
    new Moon.SpriteMaterial({
      map: coronaTex,
      color: skin.sunColor,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: Moon.AdditiveBlending,
      fog: false
    })
  );
  core.scale.set(150, 150, 1);
  group.add(core);

  const streak = new Moon.Sprite(
    new Moon.SpriteMaterial({
      map: streakTex,
      color: skin.laserColor,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: Moon.AdditiveBlending,
      fog: false
    })
  );
  streak.scale.set(360, 26, 1);
  group.add(streak);

  return {
    group,
    update(time, ultra) {
      group.visible = ultra;
      if (!ultra) return;
      const shimmer = 0.92 + Math.sin(time * 2.4) * 0.08;
      core.scale.set(150 * shimmer, 150 * shimmer, 1);
      streak.scale.set(360 * shimmer, 24 + Math.sin(time * 3.1) * 3, 1);
    }
  };
}
