/**
 * Real WAV + Synth Hybrid Audio Engine for Neon Star Run
 */
export class SpaceAudio {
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
    for (const [k, url] of [
      ['laser', './assets/sfx/sfx_laser_shot.wav'],
      ['missile', './assets/sfx/sfx_missile_launch.wav'],
      ['explosion', './assets/sfx/sfx_explosion.wav']
    ]) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        this.buffers.set(k, await this.ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {}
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
    // Crisp fallback synth
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = key === 'explosion' ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(key === 'laser' ? 860 : 240, t);
    o.frequency.exponentialRampToValueAtTime(key === 'laser' ? 380 : 60, t + 0.14);
    g.gain.setValueAtTime(volume * 0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.17);
  }
}
