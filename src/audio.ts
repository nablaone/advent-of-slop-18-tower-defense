// All sounds are synthesised with the Web Audio API.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = localStorage.getItem('elves-muted') === '1';
let noise: AudioBuffer | null = null;

export function initAudio(): void {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.45;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function isMuted(): boolean {
  return muted;
}
export function setMuted(m: boolean): void {
  muted = m;
  localStorage.setItem('elves-muted', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : 0.45;
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0, vibrato = 0): void {
  if (!ctx || !master || muted) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  if (vibrato) {
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 6;
    lg.gain.value = vibrato;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t0);
    lfo.stop(t0 + dur);
  }
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function thump(vol: number, freq: number, dur = 0.2): void {
  if (!ctx || !master || !noise || muted) return;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  const t0 = ctx.currentTime;
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t0);
  s.stop(t0 + dur);
}

let lastTwang = 0;
export const sfx = {
  twang(): void {
    if (!ctx) return;
    if (ctx.currentTime - lastTwang < 0.05) return;
    lastTwang = ctx.currentTime;
    tone(600 + Math.random() * 120, 0.14, 'triangle', 0.1, 220);
  },
  poof(): void {
    const base = [784, 988, 1175, 1568];
    const shift = Math.random() < 0.5 ? 1 : 1.12;
    base.forEach((f, i) => tone(f * shift, 0.18, 'sine', 0.12, undefined, i * 0.05));
    thump(0.15, 2500, 0.15);
  },
  sad(): void {
    [392, 370, 349].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.07, undefined, i * 0.3));
    tone(330, 0.9, 'sawtooth', 0.07, 300, 0.9, 8);
  },
  grunt(): void {
    tone(120 + Math.random() * 40, 0.25, 'sawtooth', 0.08, 70);
  },
  bonk(): void {
    thump(0.35, 500, 0.18);
    tone(180, 0.12, 'square', 0.05, 90);
  },
  splat(): void {
    thump(0.12, 1200, 0.1);
  },
  fanfare(): void {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.5 : 0.16, 'square', 0.06, undefined, i * 0.13));
  },
  lose(): void {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.12, undefined, i * 0.35));
  },
};
