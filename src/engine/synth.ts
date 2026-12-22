import { InstrumentId, ScaleId } from './types';

/**
 * Every sound is computed once into a short buffer and then only played back, so a busy scene
 * costs a few buffer players instead of hundreds of oscillators.
 */

const SCALE_STEPS: Record<ScaleId, { root: number; steps: number[] }> = {
  pentatonic: { root: 196, steps: [0, 2, 4, 7, 9] },
  major: { root: 261.63, steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { root: 220, steps: [0, 2, 3, 5, 7, 8, 10] },
  chromatic: { root: 261.63, steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
};

/** Frequency of a step of the scale; steps continue into the next octaves. */
export function pitchOf(scale: ScaleId, step: number): number {
  const { root, steps } = SCALE_STEPS[scale] ?? SCALE_STEPS.pentatonic;
  const s = Math.max(0, Math.round(step));
  const octave = Math.floor(s / steps.length);
  return root * 2 ** (octave + steps[s % steps.length] / 12);
}

/** Small repeatable noise source, so a preview and an export sound the same. */
function noiseSource(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 2147483648) - 1;
  };
}

/** Adds a ringing partial that dies away exponentially. */
function addPartial(out: Float32Array, rate: number, freq: number, gain: number, decay: number, start = 0): void {
  if (freq > rate * 0.45) return;
  const omega = (2 * Math.PI * freq) / rate;
  const r = Math.exp(-1 / (decay * rate));
  const k = 2 * r * Math.cos(omega);
  const r2 = r * r;
  let y1 = 0;
  let y2 = -Math.sin(omega) / r;
  for (let i = Math.floor(start * rate); i < out.length; i++) {
    const y = k * y1 - r2 * y2;
    y2 = y1;
    y1 = y;
    out[i] += y * gain;
  }
}

function shape(out: Float32Array, rate: number, attack: number, fade = 0.02): Float32Array<ArrayBuffer> {
  const a = Math.max(1, attack * rate);
  const f = Math.max(1, fade * rate);
  for (let i = 0; i < out.length; i++) {
    const rise = i < a * 6 ? 1 - Math.exp(-i / a) : 1;
    const fall = Math.min(1, (out.length - i) / f);
    out[i] *= rise * fall;
  }
  return out as Float32Array<ArrayBuffer>;
}

type Partial3 = [ratio: number, gain: number, decay: number];
const BODIES: Record<Exclude<InstrumentId, 'pluck'>, { partials: Partial3[]; attack: number; click: number; gain: number }> = {
  marimba: { partials: [[1, 1, 0.36], [3.93, 0.3, 0.08], [9.2, 0.1, 0.025]], attack: 0.0012, click: 0.16, gain: 0.8 },
  kalimba: { partials: [[1, 1, 0.75], [2.01, 0.14, 0.4], [5.42, 0.18, 0.06], [8.9, 0.07, 0.03]], attack: 0.0008, click: 0.1, gain: 0.72 },
  glass: { partials: [[1, 0.85, 1.1], [2.76, 0.32, 0.7], [5.4, 0.15, 0.36], [8.93, 0.06, 0.16]], attack: 0.0015, click: 0.03, gain: 0.6 },
  soft: { partials: [[1, 1, 0.5], [2, 0.22, 0.3], [3, 0.07, 0.16]], attack: 0.009, click: 0, gain: 0.85 },
};

export function renderTone(instrument: InstrumentId, freq: number, rate: number): Float32Array<ArrayBuffer> {
  // Low notes ring longer than high ones.
  const stretch = Math.max(0.45, Math.min(1.5, (440 / freq) ** 0.5));
  if (instrument === 'pluck') return renderPluck(freq, rate, stretch);
  const body = BODIES[instrument] ?? BODIES.marimba;
  const longest = Math.max(...body.partials.map((p) => p[2])) * stretch;
  const out = new Float32Array(Math.ceil(Math.min(3, longest * 5) * rate));
  for (const [ratio, gain, decay] of body.partials) {
    addPartial(out, rate, freq * ratio, gain * body.gain, decay * stretch);
  }
  if (body.click > 0) {
    const noise = noiseSource(Math.round(freq * 7));
    const n = Math.floor(0.012 * rate);
    let low = 0;
    for (let i = 0; i < n; i++) {
      low += (noise() - low) * 0.35;
      out[i] += low * body.click * Math.exp(-i / (0.0022 * rate));
    }
  }
  return shape(out, rate, body.attack);
}

/** Karplus-Strong string. */
function renderPluck(freq: number, rate: number, stretch: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(1.6 * stretch * rate));
  const period = rate / freq;
  const size = Math.floor(period);
  const part = period - size;
  const line = new Float32Array(size + 1);
  const noise = noiseSource(Math.round(freq * 13));
  let low = 0;
  for (let i = 0; i < line.length; i++) {
    low += (noise() - low) * 0.55;
    line[i] = low;
  }
  const keep = Math.exp(-1 / (0.42 * stretch * freq));
  let at = 0;
  let last = 0;
  for (let i = 0; i < out.length; i++) {
    const next = (at + 1) % line.length;
    const sample = line[at] * (1 - part) + line[next] * part;
    out[i] = sample * 1.5;
    const filtered = (sample + last) * 0.5 * keep;
    last = sample;
    line[at] = filtered;
    at = next;
  }
  return shape(out, rate, 0.0008);
}

/** Dry crack with a handful of ringing splinters. */
function renderCrack(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(0.6 * rate));
  const noise = noiseSource(901);
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const n = noise();
    low += (n - low) * 0.22;
    out[i] = (n - low) * 0.42 * Math.exp(-t / 0.035) + low * 0.5 * Math.exp(-t / 0.05);
  }
  const pick = noiseSource(77);
  for (let i = 0; i < 16; i++) {
    const freq = 1700 + 5200 * (pick() * 0.5 + 0.5) ** 1.3;
    addPartial(out, rate, freq, 0.05 + 0.05 * (pick() * 0.5 + 0.5), 0.03 + 0.09 * (pick() * 0.5 + 0.5), 0.004 + 0.16 * (pick() * 0.5 + 0.5) ** 1.6);
  }
  return shape(out, rate, 0.0004);
}

/** Low body of a hit: a tone that drops quickly. */
function renderThump(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(0.4 * rate));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    phase += (2 * Math.PI * (46 + 120 * Math.exp(-t / 0.028))) / rate;
    out[i] = Math.sin(phase) * Math.exp(-t / 0.085);
  }
  return shape(out, rate, 0.001);
}

/** Muted knock for a ball that stops for good. */
function renderThud(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(0.3 * rate));
  const noise = noiseSource(311);
  let low = 0;
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    low += (noise() - low) * 0.08;
    phase += (2 * Math.PI * (105 + 110 * Math.exp(-t / 0.02))) / rate;
    out[i] = Math.sin(phase) * 0.7 * Math.exp(-t / 0.06) + low * 1.4 * Math.exp(-t / 0.03);
  }
  return shape(out, rate, 0.0008);
}

/** Air that rushes by: noise through a band that sweeps upwards. */
function renderWhoosh(rate: number): Float32Array<ArrayBuffer> {
  const seconds = 0.42;
  const out = new Float32Array(Math.ceil(seconds * rate));
  const noise = noiseSource(5023);
  let low = 0;
  let band = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate / seconds;
    const f = 2 * Math.sin((Math.PI * (420 + 3600 * t ** 1.6)) / rate);
    const high = noise() - low - 0.42 * band;
    band += f * high;
    low += f * band;
    out[i] = band * 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 1.6;
  }
  return shape(out, rate, 0.002);
}

/** Small bubble for a ball that appears. */
function renderPop(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(0.12 * rate));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    phase += (2 * Math.PI * (360 + 7200 * t)) / rate;
    out[i] = Math.sin(phase) * Math.exp(-t / 0.022);
  }
  return shape(out, rate, 0.001);
}

/** Dry click of two balls. */
function renderTick(rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(0.08 * rate));
  addPartial(out, rate, 1450, 0.7, 0.012);
  addPartial(out, rate, 3900, 0.4, 0.006);
  return shape(out, rate, 0.0004);
}

const SAMPLES = {
  crack: renderCrack,
  thump: renderThump,
  thud: renderThud,
  whoosh: renderWhoosh,
  pop: renderPop,
  tick: renderTick,
};
export type SampleId = keyof typeof SAMPLES;

export class SoundBank {
  private readonly cache = new Map<string, AudioBuffer>();

  constructor(private readonly rate: number) {}

  private store(key: string, make: () => Float32Array<ArrayBuffer>): AudioBuffer {
    const known = this.cache.get(key);
    if (known) return known;
    const data = make();
    const buffer = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: this.rate });
    buffer.copyToChannel(data, 0);
    this.cache.set(key, buffer);
    return buffer;
  }

  tone(instrument: InstrumentId, scale: ScaleId, step: number): AudioBuffer {
    const freq = pitchOf(scale, step);
    return this.store(`${instrument}:${freq.toFixed(1)}`, () => renderTone(instrument, freq, this.rate));
  }

  sample(id: SampleId): AudioBuffer {
    return this.store(id, () => SAMPLES[id](this.rate));
  }

  /** Impulse of a small bright hall. */
  room(): AudioBuffer {
    const known = this.cache.get('room');
    if (known) return known;
    const length = Math.ceil(1.9 * this.rate);
    const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: this.rate });
    for (let channel = 0; channel < 2; channel++) {
      const data = new Float32Array(length);
      const noise = noiseSource(1200 + channel * 71);
      let low = 0;
      for (let i = 0; i < length; i++) {
        const t = i / this.rate;
        // The tail gets darker as it fades.
        low += (noise() - low) * (0.12 + 0.6 * Math.exp(-t * 2.6));
        data[i] = low * Math.exp(-t / 0.42) * Math.min(1, t / 0.012);
      }
      buffer.copyToChannel(data, channel);
    }
    this.cache.set('room', buffer);
    return buffer;
  }
}
