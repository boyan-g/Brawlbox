// Tiny synthesizer: every sound is generated, no audio files.

export class Sfx {
  constructor() { this.ctx = null; this.vol = 0.45; this.noiseBuf = null; this.muted = false; this.lastT = {}; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination);
    const n = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, n, n);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  tone(type, f0, f1, dur, vol = 0.3, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.3, f0 = 2000, f1 = 400, q = 1, type = 'lowpass') {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  play(name, o = {}) {
    if (!this.ctx || this.muted) return;
    const now = performance.now();
    if (now - (this.lastT[name] || 0) < 30) return;   // don't stack identical sounds
    this.lastT[name] = now;
    const s = o.strength || 0;
    switch (name) {
      case 'jump': this.tone('square', 280, 560, 0.09, 0.08); break;
      case 'djump': this.tone('square', 420, 900, 0.1, 0.08); break;
      case 'walljump': this.tone('square', 350, 700, 0.08, 0.08); this.noise(0.05, 0.08, 3000, 1500); break;
      case 'land': this.noise(0.06, 0.12, 900, 200); break;
      case 'dash': this.noise(0.12, 0.12, 5000, 900, 1.2, 'bandpass'); break;
      case 'swing': this.noise(0.06, 0.07, 6000, 2500, 1, 'highpass'); break;
      case 'heavy': this.noise(0.14, 0.12, 4000, 800, 1, 'bandpass'); break;
      case 'hit': {
        const k = Math.min(1, s / 600);
        this.tone('square', 180 - k * 90, 60, 0.08 + k * 0.1, 0.12 + k * 0.1);
        this.noise(0.08 + k * 0.15, 0.25 + k * 0.2, 3500, 300);
        break;
      }
      case 'ko': this.noise(0.7, 0.5, 2500, 60); this.tone('sine', 120, 30, 0.6, 0.4); this.tone('square', 600, 80, 0.3, 0.08); break;
      case 'lava': this.noise(0.6, 0.4, 1500, 80); this.tone('sine', 200, 40, 0.5, 0.25); break;
      case 'spring': this.tone('sine', 200, 900, 0.18, 0.18); this.tone('triangle', 400, 1200, 0.15, 0.08, 0.05); break;
      case 'boing': this.tone('sine', 180, 600, 0.15, 0.15); break;
      case 'pickup': this.tone('square', 660, 660, 0.05, 0.07); this.tone('square', 880, 880, 0.05, 0.07, 0.05); this.tone('square', 1320, 1320, 0.08, 0.07, 0.1); break;
      case 'shoot': this.tone('square', 1100, 200, 0.09, 0.07); break;
      case 'throw': this.noise(0.1, 0.1, 3000, 1200, 1, 'bandpass'); break;
      case 'boom': this.noise(0.6, 0.55, 1800, 50); this.tone('sine', 90, 30, 0.5, 0.35); break;
      case 'break': this.noise(0.18, 0.3, 2500, 300); this.tone('square', 150, 80, 0.08, 0.06); break;
      case 'chip': this.noise(0.05, 0.12, 3000, 1500); break;
      case 'crumble': this.noise(0.3, 0.2, 800, 100); break;
      case 'spike': this.tone('sawtooth', 500, 150, 0.12, 0.1); this.noise(0.1, 0.2, 5000, 1000); break;
      case 'tech': this.tone('triangle', 900, 1400, 0.08, 0.15); break;
      case 'pogo': this.tone('square', 500, 800, 0.06, 0.07); break;
      case 'bump': this.noise(0.07, 0.12, 1200, 200); break;
      case 'portal': this.tone('sine', 300, 1200, 0.2, 0.1); break;
      case 'flip': this.tone('triangle', 800, 300, 0.2, 0.08); break;
      case 'shock': this.noise(0.2, 0.25, 1200, 80); break;
      case 'reflect': this.tone('square', 1500, 2200, 0.06, 0.07); break;
      case 'charge': this.tone('sawtooth', 120, 240, 0.5, 0.04); break;
      case 'beep': this.tone('square', 440, 440, 0.12, 0.12); break;
      case 'go': this.tone('square', 880, 880, 0.3, 0.14); this.tone('square', 1320, 1320, 0.3, 0.06); break;
      case 'game': this.tone('square', 523, 523, 0.15, 0.1); this.tone('square', 659, 659, 0.15, 0.1, 0.15); this.tone('square', 784, 784, 0.4, 0.1, 0.3); break;
      case 'join': this.tone('triangle', 520, 1040, 0.12, 0.12); break;
      case 'spawn': this.tone('triangle', 300, 900, 0.15, 0.06); break;
    }
  }
}
