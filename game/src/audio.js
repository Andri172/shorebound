// Shorebound — sound. Every sound is synthesised with WebAudio: no audio
// files, no network. A tiny helper builds short envelopes of oscillators and
// filtered noise — chops, splashes, howls, fire crackle and the rescue horn.

let ctx = null;
let master = null;
let crackleTimer = null;

export function ensureAudio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', volume = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, volume, filterFreq, delay = 0, type = 'bandpass') {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
  src.stop(t0 + dur);
}

export const sfx = {
  chop() {
    noiseBurst(0.09, 0.5, 900, 0, 'lowpass');
    tone(140, 0.08, 'triangle', 0.25, 70);
  },
  pickup() {
    tone(520, 0.09, 'sine', 0.18, 760);
  },
  splash() {
    noiseBurst(0.35, 0.3, 1200, 0, 'lowpass');
    tone(300, 0.25, 'sine', 0.1, 120);
  },
  swing() {
    noiseBurst(0.12, 0.25, 1800, 0, 'bandpass');
  },
  hit() {
    noiseBurst(0.14, 0.5, 500, 0, 'lowpass');
    tone(90, 0.16, 'square', 0.2, 50);
  },
  hurt() {
    tone(220, 0.25, 'sawtooth', 0.22, 90);
  },
  craft() {
    tone(440, 0.08, 'triangle', 0.16);
    tone(660, 0.1, 'triangle', 0.16, null, 0.09);
    tone(880, 0.14, 'triangle', 0.14, null, 0.18);
  },
  cook() {
    noiseBurst(0.4, 0.22, 2400, 0, 'bandpass');
  },
  drink() {
    tone(420, 0.12, 'sine', 0.15, 260);
    tone(380, 0.12, 'sine', 0.12, 220, 0.14);
  },
  howl() {
    tone(620, 1.1, 'sine', 0.12, 880);
    tone(620, 0.9, 'sine', 0.08, 700, 0.35);
  },
  grunt() {
    tone(140, 0.3, 'square', 0.14, 80);
    tone(110, 0.25, 'square', 0.1, 70, 0.2);
  },
  fire() {
    noiseBurst(0.3, 0.14, 3000, 0, 'highpass');
    tone(180, 0.5, 'sawtooth', 0.05, 90);
  },
  sleep() {
    tone(330, 0.5, 'sine', 0.1, 260);
    tone(262, 0.7, 'sine', 0.09, 196, 0.5);
  },
  win() {
    tone(392, 0.3, 'triangle', 0.2);
    tone(523, 0.3, 'triangle', 0.2, null, 0.25);
    tone(659, 0.5, 'triangle', 0.22, null, 0.5);
    tone(784, 0.8, 'triangle', 0.2, null, 0.75);
  },
  lose() {
    tone(220, 0.6, 'sine', 0.18, 110);
    tone(165, 0.9, 'sine', 0.14, 82, 0.5);
  },
};

// A loop of random crackle pops while a fire burns nearby.
export function startFireCrackle() {
  if (!ctx || crackleTimer !== null) return;
  crackleTimer = setInterval(() => {
    if (Math.random() < 0.6) noiseBurst(0.05 + Math.random() * 0.08, 0.08 + Math.random() * 0.12, 2000 + Math.random() * 2500, 0, 'bandpass');
  }, 260);
}

export function stopFireCrackle() {
  if (crackleTimer !== null) {
    clearInterval(crackleTimer);
    crackleTimer = null;
  }
}
