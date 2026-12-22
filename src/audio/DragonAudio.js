/**
 * DRAGON FIGHTER v3 — Real WAV + Organic Fantasy Hybrid Audio Engine (DragonAudio.js)
 * Replaces legacy sci-fi audio with real draconic roars, elemental breath blasts,
 * heavy wingbeats, fiery explosions, and crystalline relic chimes.
 */
export class DragonAudio {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
  }

  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this._preload();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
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
    // Organic low-end fantasy fallback while WAVs finish preloading
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = key === 'relic' ? 'sine' : 'sawtooth';
    const startFreq = key === 'relic' ? 660 : key === 'roar' ? 110 : 165;
    const endFreq = key === 'relic' ? 1180 : 48;
    o.frequency.setValueAtTime(startFreq, t);
    o.frequency.exponentialRampToValueAtTime(endFreq, t + 0.22);
    g.gain.setValueAtTime(volume * 0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.25);
  }
}
