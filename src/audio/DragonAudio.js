/**
 * DRAGON FIGHTER v4.2 — Organic Dragon Fire-Breath & Fantasy Audio Engine
 * Plays real roaring dragon fire-breath whoosh WAVs (zero sci-fi laser/explosion pops)
 * with a noise-swept flame-whoosh WebAudio fallback while buffers preload.
 */
export class DragonAudio {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.noiseBuffer = null;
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
    const len = this.ctx.sampleRate * 1.2;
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
      ['hit', './assets/sfx/sfx_hit_impact.wav']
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
    // Authentic swept-noise flame-whoosh fallback for dragonfire & nova
    if ((key === 'breath' || key === 'nova') && this.noiseBuffer) {
      const dur = key === 'nova' ? 0.9 : 0.42;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(240, t);
      bp.frequency.exponentialRampToValueAtTime(key === 'nova' ? 1050 : 820, t + dur * 0.35);
      bp.frequency.exponentialRampToValueAtTime(220, t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(volume * 0.9, t + 0.04);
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
}
