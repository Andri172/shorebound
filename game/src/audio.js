// audio.js — every sound in Shorebound is synthesised with WebAudio: no audio
// files, nothing to load. Short oscillator blips and filtered noise bursts
// cover chops, pickups, eating, splashes, animal calls and the rescue horn.
// The fire crackle is a looping noise source whose gain the game rides.

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.fireGain = null;
  }

  /** Browsers only allow audio after a gesture; call from the start input. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startFireLoop();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.2, freq = 800, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t0);
  }

  startFireLoop() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() < 0.06 ? 1 : 0.25);
    const src = this.ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 500;
    this.fireGain = this.ctx.createGain();
    this.fireGain.gain.value = 0;
    src.connect(filter); filter.connect(this.fireGain); this.fireGain.connect(this.master);
    src.start();
  }

  /** level 0..1 — how close the player stands to a lit fire. */
  setFireLevel(level) {
    if (this.fireGain && this.ctx) {
      this.fireGain.gain.setTargetAtTime(this.muted ? 0 : level * 0.16, this.ctx.currentTime, 0.2);
    }
  }

  chop()   { this.noise(0.08, 0.35, 900); this.tone(140, 0.07, 'square', 0.12, 70); }
  pickup() { this.tone(660, 0.09, 'sine', 0.18, 990); }
  eat()    { this.noise(0.12, 0.2, 500); this.tone(220, 0.1, 'sine', 0.1, 160, 0.05); }
  drink()  { this.tone(300, 0.16, 'sine', 0.14, 520); this.tone(380, 0.14, 'sine', 0.1, 640, 0.1); }
  build()  { this.noise(0.1, 0.3, 700); this.tone(180, 0.12, 'triangle', 0.2, 120, 0.09); this.noise(0.1, 0.25, 700, 0.2); }
  hurt()   { this.tone(160, 0.18, 'sawtooth', 0.22, 60); }
  swing()  { this.noise(0.07, 0.12, 2400); }
  splash() { this.noise(0.25, 0.2, 1200); }
  howl()   { this.tone(520, 0.9, 'sine', 0.13, 880); this.tone(540, 0.8, 'sine', 0.08, 900, 0.15); }
  grunt()  { this.tone(110, 0.16, 'sawtooth', 0.16, 70); }
  thunder(){ this.noise(0.9, 0.3, 220); }
  win()    { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.2, null, i * 0.16)); }
  lose()   { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.18, null, i * 0.2)); }
}
