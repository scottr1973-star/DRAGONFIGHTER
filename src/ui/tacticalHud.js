/**
 * ASTERBATTLE v6 — Diegetic Starfighter Cockpit HUD Controller (tacticalHud.js)
 * Drives the recessed Target-ID CRT Monitor with live rotating 3D-style wireframe scanner,
 * physical status LEDs, analog/bar cockpit gauges, weapon pod ammo bars,
 * minimalist lock-on corner brackets, live 60fps Radar, Boss Bar, Hitmarkers & Killfeed.
 */
import * as THREE from 'three';

const _proj = new THREE.Vector3();

export class TacticalHud {
  constructor() {
    this.scoreEl = document.getElementById('score');
    this.bestEl = document.getElementById('best');
    this.comboEl = document.getElementById('combo');
    this.phaseEl = document.getElementById('phaseLabel');
    this.hullArc = document.getElementById('hullArc');
    this.shieldArc = document.getElementById('shieldArc');
    this.rollArc = document.getElementById('rollArc');
    this.hullText = document.getElementById('hullPct');
    this.shieldText = document.getElementById('shieldPct');
    this.missilePips = [
      document.getElementById('mPip0'),
      document.getElementById('mPip1'),
      document.getElementById('mPip2')
    ];
    this.switchPips = [
      document.getElementById('swPip0'),
      document.getElementById('swPip1'),
      document.getElementById('swPip2')
    ];
    this.btnMissileCount = document.getElementById('missileCount');
    this.rollBarFill = document.getElementById('rollBarFill');

    this.lockEl = document.getElementById('lockBracket');

    // Dedicated Recessed Cockpit Target-ID Monitor + Wireframe Canvas
    this.monWrap = document.getElementById('targetMonitor');
    this.monName = document.getElementById('monName');
    this.monClass = document.getElementById('monClass');
    this.monDist = document.getElementById('monDist');
    this.monHpFill = document.getElementById('monHpFill');
    this.monTag = document.getElementById('monTag');
    this.wireCanvas = document.getElementById('targetWireframe');
    this.wireCtx = this.wireCanvas ? this.wireCanvas.getContext('2d') : null;
    this.wirePhase = 0;

    // Gauges & LEDs
    this.gaugeThrust = document.getElementById('gaugeThrust');
    this.gaugeShield = document.getElementById('gaugeShield');
    this.gaugeHeat = document.getElementById('gaugeHeat');
    this.ledShld = document.getElementById('ledShld');
    this.ledLock = document.getElementById('ledLock');
    this.ledRoll = document.getElementById('ledRoll');
    this.ledWarn = document.getElementById('ledWarn');

    // Boss bar & warning
    this.bossBarWrap = document.getElementById('bossBarWrap');
    this.bossNameEl = document.getElementById('bossName');
    this.bossClassEl = document.getElementById('bossClass');
    this.bossHpFill = document.getElementById('bossHpFill');
    this.warningBanner = document.getElementById('warningBanner');

    this.hitmarker = document.getElementById('hitmarker');
    this.damageFlash = document.getElementById('damageFlash');
    this.killfeed = document.getElementById('killfeed');

    this.radarCanvas = document.getElementById('radarCanvas');
    this.radarCtx = this.radarCanvas ? this.radarCanvas.getContext('2d') : null;
    this.radarSweep = 0;

    this._hitTimer = 0;
    this._dmgTimer = 0;
    this._warnTimer = 0;
    this._arcLen = 157;
  }

  updateStats({ score, best, combo, phaseName, hp, maxHp, shield, maxShield, rollReadyPct, missiles, heat = 0, rolling = false }) {
    if (this.scoreEl) this.scoreEl.textContent = Math.floor(score).toLocaleString();
    if (this.bestEl) this.bestEl.textContent = Math.floor(best).toLocaleString();
    if (this.comboEl) {
      this.comboEl.textContent = `x${combo}`;
      this.comboEl.parentElement.classList.toggle('hot', combo >= 3);
    }
    if (this.phaseEl) this.phaseEl.textContent = phaseName;

    const hpFrac = Math.max(0, Math.min(1, hp / maxHp));
    const shFrac = Math.max(0, Math.min(1, shield / maxShield));
    const rlFrac = Math.max(0, Math.min(1, rollReadyPct));

    if (this.hullArc) {
      this.hullArc.style.strokeDashoffset = String(this._arcLen * (1 - hpFrac));
      this.hullArc.style.stroke = hpFrac < 0.35 ? '#ff3358' : hpFrac < 0.65 ? '#ffb838' : '#00f0ff';
    }
    if (this.shieldArc) this.shieldArc.style.strokeDashoffset = String(this._arcLen * (1 - shFrac));
    if (this.rollArc) this.rollArc.style.strokeDashoffset = String(this._arcLen * (1 - rlFrac));
    if (this.hullText) this.hullText.textContent = `${Math.ceil(hpFrac * 100)}%`;
    if (this.shieldText) this.shieldText.textContent = `${Math.ceil(shFrac * 100)}%`;

    for (let i = 0; i < this.missilePips.length; i++) {
      if (this.missilePips[i]) this.missilePips[i].classList.toggle('ready', i < missiles);
      if (this.switchPips[i]) this.switchPips[i].classList.toggle('ready', i < missiles);
    }
    if (this.btnMissileCount) this.btnMissileCount.textContent = `x${missiles}`;
    if (this.rollBarFill) this.rollBarFill.style.width = `${Math.round(rlFrac * 100)}%`;

    if (this.gaugeThrust) this.gaugeThrust.style.width = `${rolling ? 100 : 78 + Math.round(Math.sin(performance.now() * 0.008) * 6)}%`;
    if (this.gaugeShield) this.gaugeShield.style.width = `${Math.round(shFrac * 100)}%`;
    if (this.gaugeHeat) this.gaugeHeat.style.width = `${Math.round(Math.min(1, 0.14 + heat * 0.86) * 100)}%`;

    if (this.ledShld) this.ledShld.classList.toggle('on', shFrac > 0.25);
    if (this.ledRoll) this.ledRoll.classList.toggle('on', rlFrac >= 0.99 || rolling);
    if (this.ledWarn) this.ledWarn.classList.toggle('alert', hpFrac < 0.4);
  }

  _drawWireframe(target) {
    if (!this.wireCtx || !this.wireCanvas) return;
    const ctx = this.wireCtx;
    const w = this.wireCanvas.width;
    const h = this.wireCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle scanner grid
    ctx.strokeStyle = 'rgba(0, 232, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5);
    ctx.moveTo(w * 0.5, 0); ctx.lineTo(w * 0.5, h);
    ctx.stroke();

    if (!target) {
      // Sweeping standby pulse line
      const sx = ((this.wirePhase * 28) % w);
      ctx.strokeStyle = 'rgba(0, 232, 255, 0.55)';
      ctx.beginPath(); ctx.moveTo(sx, 2); ctx.lineTo(sx, h - 2); ctx.stroke();
      return;
    }

    const isBio = target.spec.kind === 'beast';
    const isBoss = Boolean(target.spec.isBoss);
    const col = isBio ? '#ff55e0' : '#4ceeff';
    const rot = Math.sin(this.wirePhase * 1.9) * 0.35;
    const cx = w * 0.5;
    const cy = h * 0.5;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(Math.cos(rot) * 0.95 + 0.15, 1);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.4;
    ctx.shadowColor = col;
    ctx.shadowBlur = 5;

    ctx.beginPath();
    if (isBio) {
      // Undulating Bio-Leviathan / Manta / Wyrm wireframe
      const wingY = Math.sin(this.wirePhase * 5.2) * 5;
      ctx.moveTo(0, -14);
      ctx.lineTo(10, -4);
      ctx.lineTo(24, wingY);
      ctx.lineTo(10, 6);
      ctx.lineTo(4, 15);
      ctx.lineTo(-4, 15);
      ctx.lineTo(-10, 6);
      ctx.lineTo(-24, wingY);
      ctx.lineTo(-10, -4);
      ctx.closePath();
      ctx.moveTo(0, -14); ctx.lineTo(0, 15);
    } else if (isBoss) {
      // Heavy Dreadnought / Carrier silhouette
      ctx.moveTo(0, -16);
      ctx.lineTo(14, -8); ctx.lineTo(22, 4); ctx.lineTo(16, 14);
      ctx.lineTo(-16, 14); ctx.lineTo(-22, 4); ctx.lineTo(-14, -8);
      ctx.closePath();
      ctx.moveTo(-14, -2); ctx.lineTo(14, -2);
      ctx.moveTo(-18, 6); ctx.lineTo(18, 6);
    } else {
      // Swept-wing starfighter wireframe
      ctx.moveTo(0, -15);
      ctx.lineTo(6, -3); ctx.lineTo(23, 8); ctx.lineTo(8, 12);
      ctx.lineTo(4, 15); ctx.lineTo(-4, 15); ctx.lineTo(-8, 12);
      ctx.lineTo(-23, 8); ctx.lineTo(-6, -3);
      ctx.closePath();
      ctx.moveTo(0, -15); ctx.lineTo(0, 15);
    }
    ctx.stroke();
    ctx.restore();
  }

  flashHit(isKill = false) {
    if (!this.hitmarker) return;
    this._hitTimer = isKill ? 0.24 : 0.14;
    this.hitmarker.classList.add('active');
    this.hitmarker.classList.toggle('kill', isKill);
  }

  flashDamage() {
    if (!this.damageFlash) return;
    this._dmgTimer = 0.28;
    this.damageFlash.classList.add('active');
  }

  showWarning(text) {
    if (!this.warningBanner) return;
    this.warningBanner.textContent = text;
    this.warningBanner.classList.add('active');
    this._warnTimer = 2.6;
  }

  pushKill(label, points) {
    if (!this.killfeed) return;
    const item = document.createElement('div');
    item.className = 'kf-item';
    item.innerHTML = `<span class="kf-pts">+${points}</span> ${label}`;
    this.killfeed.prepend(item);
    while (this.killfeed.children.length > 4) this.killfeed.lastChild.remove();
    setTimeout(() => item.remove(), 2800);
  }

  updateTargetLock(target, camera, playerPos, viewportW, viewportH) {
    const hasTarget = Boolean(target && !target.dead);
    if (this.ledLock) this.ledLock.classList.toggle('on', hasTarget);
    this._drawWireframe(hasTarget ? target : null);

    if (!hasTarget) {
      if (this.lockEl) this.lockEl.style.opacity = '0';
      if (this.monWrap) this.monWrap.classList.remove('locked', 'bio');
      if (this.monName) this.monName.textContent = 'SCANNING';
      if (this.monClass) this.monClass.textContent = 'NO LOCK';
      if (this.monDist) this.monDist.textContent = '---M';
      if (this.monTag) this.monTag.textContent = 'STBY';
      if (this.monHpFill) this.monHpFill.style.width = '0%';
      return;
    }

    const dist = Math.round(target.group.position.distanceTo(playerPos));
    const hpPct = Math.max(0, Math.min(100, (target.hp / target.maxHp) * 100));
    const isBio = target.spec.kind === 'beast';

    if (this.monWrap) {
      this.monWrap.classList.add('locked');
      this.monWrap.classList.toggle('bio', isBio);
    }
    if (this.monName) this.monName.textContent = target.spec.name;
    if (this.monClass) this.monClass.textContent = target.spec.cls;
    if (this.monDist) this.monDist.textContent = `${dist}M`;
    if (this.monTag) this.monTag.textContent = isBio ? 'BIO-SIG' : 'CRAFT';
    if (this.monHpFill) this.monHpFill.style.width = `${hpPct}%`;

    if (!this.lockEl) return;
    _proj.copy(target.group.position).project(camera);
    if (_proj.z > 1) {
      this.lockEl.style.opacity = '0';
      return;
    }
    const sx = (_proj.x * 0.5 + 0.5) * viewportW;
    const sy = (-_proj.y * 0.5 + 0.5) * viewportH;
    this.lockEl.style.opacity = '1';
    this.lockEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
    this.lockEl.classList.toggle('bio', isBio);
  }

  updateBossBar(boss) {
    if (!this.bossBarWrap) return;
    if (!boss || boss.dead) {
      this.bossBarWrap.classList.remove('active');
      return;
    }
    this.bossBarWrap.classList.add('active');
    if (this.bossNameEl) this.bossNameEl.textContent = boss.spec.name;
    if (this.bossClassEl) this.bossClassEl.textContent = boss.spec.cls;
    if (this.bossHpFill) {
      const pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
      this.bossHpFill.style.width = `${pct}%`;
    }
  }

  updateRadar(dt, playerPos, enemies, accentCss = '#00e8ff') {
    if (!this.radarCtx || !this.radarCanvas) return;
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = cx - 4;

    this.radarSweep = (this.radarSweep + dt * 2.4) % (Math.PI * 2);
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(0, 232, 255, 0.22)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66, 1.0]) {
      ctx.beginPath(); ctx.arc(cx, cy, r * frac, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.stroke();

    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0, 'rgba(0, 232, 255, 0.28)');
    grad.addColorStop(1, 'rgba(0, 232, 255, 0.02)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, this.radarSweep - 0.55, this.radarSweep);
    ctx.closePath();
    ctx.fill();

    const py = cy + r * 0.55;
    ctx.fillStyle = accentCss;
    ctx.beginPath();
    ctx.moveTo(cx, py - 5); ctx.lineTo(cx - 4, py + 4); ctx.lineTo(cx + 4, py + 4);
    ctx.closePath(); ctx.fill();

    const maxRangeZ = 220;
    const maxRangeX = 65;
    for (const e of enemies) {
      if (e.dead) continue;
      const dx = (e.group.position.x - playerPos.x) / maxRangeX;
      const dz = (playerPos.z - e.group.position.z) / maxRangeZ;
      const bx = cx + THREE.MathUtils.clamp(dx, -0.95, 0.95) * (r * 0.85);
      const by = py - THREE.MathUtils.clamp(dz, -0.25, 1.0) * (r * 1.35);
      if (Math.hypot(bx - cx, by - cy) > r - 3) continue;

      ctx.fillStyle = e.spec.radarColor || '#ff5555';
      if (e.spec.isBoss) {
        ctx.beginPath(); ctx.arc(bx, by, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
      } else if (e.spec.kind === 'beast') {
        ctx.beginPath();
        ctx.moveTo(bx, by - 4); ctx.lineTo(bx + 4, by);
        ctx.lineTo(bx, by + 4); ctx.lineTo(bx - 4, by);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(bx, by + 3.5); ctx.lineTo(bx - 3.5, by - 3); ctx.lineTo(bx + 3.5, by - 3);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  tick(dt) {
    this.wirePhase += dt;
    if (this._hitTimer > 0) {
      this._hitTimer -= dt;
      if (this._hitTimer <= 0 && this.hitmarker) this.hitmarker.classList.remove('active', 'kill');
    }
    if (this._dmgTimer > 0) {
      this._dmgTimer -= dt;
      if (this._dmgTimer <= 0 && this.damageFlash) this.damageFlash.classList.remove('active');
    }
    if (this._warnTimer > 0) {
      this._warnTimer -= dt;
      if (this._warnTimer <= 0 && this.warningBanner) this.warningBanner.classList.remove('active');
    }
  }
}
