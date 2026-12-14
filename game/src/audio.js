// Synthesized sound: every effect is a few oscillators and a noise buffer,
// so the game ships no audio files and makes no network requests. A quiet
// plucked-string loop plays under the battle until muted.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

function tone({ freq, end, type = 'sine', dur = 0.18, vol = 0.2, delay = 0 }) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.15, vol = 0.18, delay = 0, low = 400, high = 2400 }) {
  if (muted || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime((low + high) / 2, t0);
  filter.Q.value = 0.7;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone({ freq: 660, end: 880, type: 'triangle', dur: 0.09, vol: 0.12 }); },
  move() { noise({ dur: 0.12, vol: 0.07, low: 300, high: 900 }); },
  step() { noise({ dur: 0.05, vol: 0.045, low: 200, high: 700 }); },
  swing() { noise({ dur: 0.14, vol: 0.13, low: 900, high: 3400 }); },
  hit() {
    noise({ dur: 0.16, vol: 0.22, low: 250, high: 1600 });
    tone({ freq: 150, end: 60, type: 'square', dur: 0.16, vol: 0.13 });
  },
  crit() {
    noise({ dur: 0.24, vol: 0.26, low: 500, high: 4200 });
    tone({ freq: 980, end: 240, type: 'sawtooth', dur: 0.22, vol: 0.12 });
    tone({ freq: 196, end: 55, type: 'square', dur: 0.26, vol: 0.16, delay: 0.02 });
  },
  miss() { noise({ dur: 0.18, vol: 0.09, low: 1400, high: 3800 }); },
  bow() { tone({ freq: 340, end: 90, type: 'triangle', dur: 0.16, vol: 0.14 }); noise({ dur: 0.1, vol: 0.06, low: 1800, high: 4200 }); },
  magic() {
    tone({ freq: 520, end: 1560, type: 'sine', dur: 0.3, vol: 0.13 });
    tone({ freq: 780, end: 2340, type: 'sine', dur: 0.3, vol: 0.07, delay: 0.05 });
  },
  nova() {
    noise({ dur: 0.55, vol: 0.3, low: 120, high: 900 });
    tone({ freq: 110, end: 38, type: 'sine', dur: 0.55, vol: 0.3 });
    tone({ freq: 660, end: 1320, type: 'triangle', dur: 0.3, vol: 0.08 });
  },
  heal() {
    [523, 659, 784].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.32, vol: 0.11, delay: i * 0.09 }));
  },
  poison() { tone({ freq: 300, end: 140, type: 'sawtooth', dur: 0.28, vol: 0.07 }); },
  shield() { tone({ freq: 392, type: 'triangle', dur: 0.3, vol: 0.14 }); tone({ freq: 587, type: 'triangle', dur: 0.34, vol: 0.1, delay: 0.07 }); },
  death() { tone({ freq: 220, end: 45, type: 'triangle', dur: 0.5, vol: 0.18 }); noise({ dur: 0.3, vol: 0.1, low: 150, high: 700 }); },
  turn() { tone({ freq: 440, type: 'triangle', dur: 0.16, vol: 0.12 }); tone({ freq: 587, type: 'triangle', dur: 0.2, vol: 0.12, delay: 0.1 }); },
  enemyTurn() { tone({ freq: 311, type: 'triangle', dur: 0.18, vol: 0.12 }); tone({ freq: 233, type: 'triangle', dur: 0.24, vol: 0.12, delay: 0.11 }); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.42, vol: 0.15, delay: i * 0.13 })); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.46, vol: 0.14, delay: i * 0.16 })); },
  denied() { tone({ freq: 180, end: 140, type: 'square', dur: 0.12, vol: 0.07 }); },
};

// A slow dorian pluck pattern over a low drone note, quiet enough to think to.
const MELODY = [293.7, 0, 349.2, 440, 0, 392, 349.2, 0, 293.7, 0, 261.6, 293.7, 0, 0, 220, 0];
export function startMusic() {
  if (musicTimer || muted) return;
  if (!ensureContext()) return;
  const tick = () => {
    if (muted) return;
    const note = MELODY[musicStep % MELODY.length];
    if (note) tone({ freq: note, type: 'triangle', dur: 0.85, vol: 0.045 });
    if (musicStep % 16 === 0) tone({ freq: 73.4, type: 'sine', dur: 3.4, vol: 0.05 });
    if (musicStep % 16 === 8) tone({ freq: 98, type: 'sine', dur: 3.4, vol: 0.035 });
    musicStep += 1;
  };
  tick();
  musicTimer = setInterval(tick, 460);
}

export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}

export function setMuted(value) {
  muted = value;
  if (muted) stopMusic();
  else startMusic();
  return muted;
}

export function isMuted() { return muted; }

// Browsers require a user gesture before audio; call from any click/key.
export function unlockAudio() {
  if (ensureContext() && !muted) startMusic();
}
