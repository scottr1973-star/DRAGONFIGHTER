/**
 * DRAGON FIGHTER v5.1 — Continuous Roaring Dragon Fire-Breath & Fantasy Audio Engine
 * Uses a seamless looping roaring flamethrower-whoosh stream (setBreathActive) with
 * silky fade-in/fade-out envelopes so holding FLAME sounds like a real dragon exhaling
 * a continuous roaring sheet of fire — ZERO percussive machine-gun re-triggering.
 */
export class DragonAudio {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.noiseBuffer = null;

    // Continuous looping dragon fire-breath stream nodes
    this.breathNode = null;
    this.breathGain = null;
    this.breathFilter = null;
    this.breathActive = false;
    this._lastStepIdx = -1;
    this._lastBrushIdx = -1;
  }

  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this._buildNoiseBuffer();
      this._preload();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  _buildNoiseBuffer() {
    const len = this.ctx.sampleRate * 2.0;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.12) * 0.65;
    }
    this.noiseBuffer = buf;
  }

  async _preload() {
    const manifest = [
      ['breath', './assets/sfx/sfx_dragon_breath.wav'],
      ['nova', './assets/sfx/sfx_inferno_nova.wav'],
      ['roar', './assets/sfx/sfx_dragon_roar.wav'],
      ['flap', './assets/sfx/sfx_wing_flap.wav'],
      ['explosion', './assets/sfx/sfx_dragon_explosion.wav'],
      ['relic', './assets/sfx/sfx_relic_pickup.wav'],
      ['hit', './assets/sfx/sfx_hit_impact.wav'],
      ['step_snow_1', './assets/sfx/sfx_step_snow_1.wav'],
      ['step_snow_2', './assets/sfx/sfx_step_snow_2.wav'],
      ['step_snow_3', './assets/sfx/sfx_step_snow_3.wav'],
      ['step_snow_4', './assets/sfx/sfx_step_snow_4.wav'],
      ['brush_rustle_1', './assets/sfx/sfx_brush_rustle_1.wav'],
      ['brush_rustle_2', './assets/sfx/sfx_brush_rustle_2.wav'],
      ['brush_rustle_3', './assets/sfx/sfx_brush_rustle_3.wav']
    ];
    await Promise.all(manifest.map(async ([key, url]) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const decoded = await this.ctx.decodeAudioData(await res.arrayBuffer());
        this.buffers.set(key, decoded);
      } catch {
        // Fallback synthesis remains active if audio decoding fails
      }
    }));
  }

  _ensureBreathStream() {
    if (!this.ctx || this.breathGain) return;
    const buf = this.buffers.get('breath') || this.noiseBuffer;
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(0);
    this.breathNode = src;
    this.breathFilter = filter;
    this.breathGain = gain;
  }

  /**
   * Smoothly opens or closes the continuous roaring dragon fire-breath jet (ZERO percussive clicks).
   */
  setBreathActive(active, intensity = 0.56) {
    if (!this.ctx) return;
    if (active && !this.breathGain) this._ensureBreathStream();
    if (!this.breathGain) return;

    // Upgrade from fallback noise to studio WAV once preloaded
    const wav = this.buffers.get('breath');
    if (wav && this.breathNode && this.breathNode.buffer !== wav && !this.breathActive && active) {
      try { this.breathNode.stop(); } catch {}
      this.breathNode = null;
      this.breathGain.disconnect();
      this.breathGain = null;
      this.breathFilter = null;
      this._ensureBreathStream();
    }

    if (active === this.breathActive) return;
    this.breathActive = active;
    const now = this.ctx.currentTime;
    this.breathGain.gain.cancelScheduledValues(now);
    this.breathFilter.frequency.cancelScheduledValues(now);

    if (active) {
      // Silky 90ms flame-ignition swell & resonant whoosh sweep
      this.breathGain.gain.setTargetAtTime(intensity, now, 0.055);
      this.breathFilter.frequency.setValueAtTime(520, now);
      this.breathFilter.frequency.setTargetAtTime(2200, now, 0.085);
    } else {
      // Smooth 180ms airy furnace exhale tail
      this.breathGain.gain.setTargetAtTime(0.0001, now, 0.085);
      this.breathFilter.frequency.setTargetAtTime(420, now, 0.09);
    }
  }

  play(key, volume = 0.5, rate = 1.0) {
    if (!this.ctx) return;
    const buf = this.buffers.get(key);
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      g.gain.value = volume;
      src.connect(g).connect(this.ctx.destination);
      src.start(0);
      return;
    }
    const t = this.ctx.currentTime;
    if (key === 'nova' && this.noiseBuffer) {
      const dur = 1.05;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.0;
      bp.frequency.setValueAtTime(240, t);
      bp.frequency.exponentialRampToValueAtTime(1100, t + 0.35);
      bp.frequency.exponentialRampToValueAtTime(220, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(volume * 0.85, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp).connect(g).connect(this.ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
      return;
    }
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = key === 'relic' ? 'sine' : 'triangle';
    const startFreq = key === 'relic' ? 660 : 120;
    const endFreq = key === 'relic' ? 1180 : 52;
    o.frequency.setValueAtTime(startFreq, t);
    o.frequency.exponentialRampToValueAtTime(endFreq, t + 0.22);
    g.gain.setValueAtTime(volume * 0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.25);
  }

  _pickVariant(prefix, count, lastKeyProp) {
    const available = [];
    for (let i = 1; i <= count; i++) {
      const k = `${prefix}${i}`;
      if (this.buffers.has(k)) available.push({ i, buf: this.buffers.get(k) });
    }
    if (!available.length) return null;
    let pool = available;
    if (available.length > 1) {
      pool = available.filter((v) => v.i !== this[lastKeyProp]);
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this[lastKeyProp] = chosen.i;
    return chosen.buf;
  }

  playBrushRustle(sprint = false) {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const buf = this._pickVariant('brush_rustle_', 3, '_lastBrushIdx');
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = (sprint ? 1.02 : 0.93) + Math.random() * 0.14;
      const g = this.ctx.createGain();
      g.gain.value = (sprint ? 0.50 : 0.34) * (0.9 + Math.random() * 0.2);
      src.connect(g).connect(this.ctx.destination);
      src.start(0);
      return;
    }
    // Lightweight fallback if brush WAVs haven't finished decoding
    if (!this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, t);
    bp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(sprint ? 0.11 : 0.07, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    src.connect(bp).connect(g).connect(this.ctx.destination);
    src.start(t);
    src.stop(t + 0.40);
  }

  playFootstep(inWater = false, sprint = false, surface = 'snow') {
    if (!this.ctx || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const t = this.ctx.currentTime;
    if (inWater) {
      // Realistic multi-layered water-wading splash: slosh body + sparkling droplet burst + wet boot thump
      const dur = sprint ? 0.34 : 0.28;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(420 + Math.random() * 140, t);
      bp.frequency.exponentialRampToValueAtTime(1650 + Math.random() * 450, t + 0.08);
      bp.frequency.exponentialRampToValueAtTime(520, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(sprint ? 0.34 : 0.24, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp).connect(g).connect(this.ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);

      // Crisp high-frequency water spray droplets
      const sp = this.ctx.createBufferSource();
      sp.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400 + Math.random() * 800, t);
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.001, t + 0.02);
      sg.gain.linearRampToValueAtTime(sprint ? 0.14 : 0.09, t + 0.06);
      sg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.9);
      sp.connect(hp).connect(sg).connect(this.ctx.destination);
      sp.start(t + 0.015);
      sp.stop(t + dur);

      // Soft submerged boot plunge resonance
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(135, t);
      o.frequency.exponentialRampToValueAtTime(58, t + 0.11);
      og.gain.setValueAtTime(0.10, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(og).connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.13);
      return;
    }
    // v20.0 Real field-recorded crunching snow / woodland footstep foley
    const stepBuf = this._pickVariant('step_snow_', 4, '_lastStepIdx');
    if (stepBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = stepBuf;
      const g = this.ctx.createGain();
      if (surface === 'snow') {
        src.playbackRate.value = (sprint ? 1.03 : 0.94) + Math.random() * 0.14;
        g.gain.value = (sprint ? 0.58 : 0.42) * (0.9 + Math.random() * 0.18);
        src.connect(g).connect(this.ctx.destination);
      } else {
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = surface === 'stone' ? 2100 : 2850;
        src.playbackRate.value = (surface === 'stone' ? 1.10 : 0.85) + Math.random() * 0.14;
        g.gain.value = (surface === 'stone'
          ? (sprint ? 0.30 : 0.21)
          : (sprint ? 0.48 : 0.34)) * (0.9 + Math.random() * 0.18);
        src.connect(lp).connect(g).connect(this.ctx.destination);
      }
      src.start(0);
      return;
    }
    // Fallback procedural crunch while WAVs finish decoding
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(620 + Math.random() * 220, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(sprint ? 0.09 : 0.06, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(lp).connect(g).connect(this.ctx.destination);
    src.start(t);
    src.stop(t + 0.10);
  }
}
