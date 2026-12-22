import { SampleId, SoundBank } from './synth';
import { AudioCategory, AudioConfig, InstrumentId, ScaleId, SoundEvent } from './types';

/** Nodes that every sound runs through, the same for the preview and for an export. */
class Mixer {
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  readonly music: GainNode;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bank: SoundBank
  ) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 16;
    limiter.ratio.value = 7;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.16;
    // The limiter lifts quiet passages, so the output needs some headroom.
    const output = ctx.createGain();
    output.gain.value = 0.78;
    limiter.connect(output);
    output.connect(ctx.destination);

    this.dry = ctx.createGain();
    this.dry.connect(limiter);
    const room = ctx.createConvolver();
    room.buffer = bank.room();
    this.wet = ctx.createGain();
    this.wet.connect(room);
    room.connect(limiter);
    this.music = ctx.createGain();
    this.music.connect(limiter);
  }

  set(config: AudioConfig, smooth: boolean): void {
    const volume = config.enabled ? config.masterVolume : 0;
    const music = config.bgmEnabled ? volume * config.bgmVolume : 0;
    const pairs: Array<[GainNode, number]> = [
      [this.dry, volume],
      [this.wet, volume * config.reverb * 0.8],
      [this.music, music],
    ];
    for (const [node, value] of pairs) {
      if (smooth) node.gain.setTargetAtTime(value, this.ctx.currentTime, 0.04);
      else node.gain.value = value;
    }
  }

  play(buffer: AudioBuffer, when: number, volume: number, pan: number, echo = 1, rate = 1): AudioBufferSourceNode {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.7, Math.min(0.7, pan * 0.7));
    source.connect(gain);
    gain.connect(panner);
    panner.connect(this.dry);
    if (echo > 0) {
      const send = this.ctx.createGain();
      send.gain.value = echo;
      panner.connect(send);
      send.connect(this.wet);
    }
    source.start(when);
    return source;
  }

  /** Turns one event of the simulation into sound. Returns the players that were started. */
  event(event: SoundEvent, config: AudioConfig, when: number): AudioBufferSourceNode[] {
    const category = config.categories[event.category];
    if (!category?.enabled || category.volume <= 0) return [];
    const level = category.volume * event.intensity;
    const { pan, pitchIndex: step } = event;
    const started: AudioBufferSourceNode[] = [];
    const tone = (offset: number, volume: number, delay = 0, echo = 1) =>
      started.push(this.play(this.bank.tone(config.instrument, config.scale, step + offset), when + delay, volume * level, pan, echo));
    const sample = (id: SampleId, volume: number, delay = 0, rate = 1, echo = 0.5) =>
      started.push(this.play(this.bank.sample(id), when + delay, volume * level, pan, echo, rate));
    // Thirds and fifths inside the scale: every second step of a seven-note scale, neighbours in a pentatonic one.
    const third = config.scale === 'chromatic' ? 4 : 2;
    const fifth = config.scale === 'chromatic' ? 7 : config.scale === 'pentatonic' ? 3 : 4;
    const octave = config.scale === 'chromatic' ? 12 : config.scale === 'pentatonic' ? 5 : 7;

    switch (event.category) {
      case 'wallBounce':
        tone(0, 0.62);
        sample('thump', 0.26 * event.intensity, 0, 1.25, 0);
        break;
      case 'ballCollision':
        sample('tick', 0.8, 0, 0.85 + (step % 10) * 0.05, 0.3);
        break;
      case 'spikeCollision':
        sample('thud', 0.7);
        tone(0, 0.3);
        break;
      case 'ballDestruction':
        sample('crack', 0.5, 0, 0.92 + (step % 6) * 0.05, 0.8);
        sample('thump', 0.6, 0, 1, 0);
        tone(0, 0.42);
        tone(third, 0.36, 0.028);
        tone(fifth, 0.34, 0.056);
        break;
      case 'ballMultiplication':
        sample('pop', 0.3, 0, 0.9 + (step % 8) * 0.05);
        tone(0, 0.32);
        tone(third, 0.3, 0.05);
        break;
      case 'portalTeleportation':
        sample('whoosh', 0.5, 0, 1.1, 1);
        tone(0, 0.36, 0.02);
        tone(octave, 0.34, 0.1);
        break;
      case 'targetHit':
        tone(0, 0.55);
        tone(octave, 0.26, 0.012);
        sample('tick', 0.22, 0, 0.7);
        break;
      case 'combo':
        tone(octave, 0.42, 0.07);
        break;
      case 'levelCompletion':
        sample('thump', 1, 0, 0.8, 0.4);
        sample('crack', 0.42, 0, 0.8, 1);
        [0, third, fifth, octave, octave + third, octave + fifth, octave * 2].forEach((offset, i) =>
          tone(offset, 0.5 - i * 0.03, 0.05 + i * 0.075, 1.4)
        );
        [0, third, fifth].forEach((offset) => tone(offset, 0.3, 0.62, 1.6));
        break;
    }
    return started;
  }
}

/** Two sounds of one kind closer than this would only add noise. */
const MIN_GAP: Record<AudioCategory, number> = {
  ballCollision: 0.045,
  wallBounce: 0.032,
  spikeCollision: 0.06,
  ballDestruction: 0.04,
  ballMultiplication: 0.05,
  portalTeleportation: 0.08,
  targetHit: 0.03,
  levelCompletion: 0.3,
  combo: 0.08,
};
const MAX_VOICES = 72;

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bank: SoundBank | null = null;
  private mixer: Mixer | null = null;
  private bgmBuffer: AudioBuffer | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private lastPlayedAt: Partial<Record<AudioCategory, number>> = {};
  private voices = 0;
  private applied: AudioConfig | null = null;

  /** Creates the audio output. Browsers only let it start after a click or a key press. */
  ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.bank = new SoundBank(this.ctx.sampleRate);
      this.mixer = new Mixer(this.ctx, this.bank);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Computes the notes ahead of time, so the first bounces do not stutter. */
  warmUp(instrument: InstrumentId, scale: ScaleId): void {
    for (let step = 0; step <= 20; step++) this.bank?.tone(instrument, scale, step);
  }

  applyConfig(config: AudioConfig): void {
    this.mixer?.set(config, true);
  }

  private count(sources: AudioBufferSourceNode[]): void {
    this.voices += sources.length;
    for (const source of sources) source.addEventListener('ended', () => this.voices--, { once: true });
  }

  playEvents(events: SoundEvent[], config: AudioConfig): void {
    if (!config.enabled || events.length === 0 || !this.ctx || !this.mixer || !this.isRunning()) return;
    // Without this the first sounds would ignore the volume and reverb of the project.
    if (this.applied !== config) {
      this.mixer.set(config, this.applied !== null);
      this.applied = config;
    }
    const now = this.ctx.currentTime + 0.004;
    const first = events[0].timeSec;
    for (const event of events) {
      const when = now + Math.max(0, event.timeSec - first);
      if (when - (this.lastPlayedAt[event.category] ?? -1) < MIN_GAP[event.category]) continue;
      if (this.voices > MAX_VOICES && event.category !== 'levelCompletion') continue;
      this.lastPlayedAt[event.category] = when;
      this.count(this.mixer.event(event, config, when));
    }
  }

  previewCategory(category: AudioCategory, config: AudioConfig): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.mixer) return;
    const audible = {
      ...config,
      enabled: true,
      categories: { ...config.categories, [category]: { ...config.categories[category], enabled: true } },
    };
    this.mixer.set(audible, false);
    this.applied = null;
    const event: SoundEvent = { frame: 0, timeSec: 0, category, intensity: 0.9, pitchIndex: 5, pan: 0 };
    this.count(this.mixer.event(event, audible, ctx.currentTime + 0.02));
  }

  /** Short run up the scale, to hear an instrument right after choosing it. */
  previewInstrument(config: AudioConfig): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.mixer) return;
    this.mixer.set({ ...config, enabled: true }, false);
    this.applied = null;
    [0, 2, 4, 7].forEach((pitchIndex, i) => {
      const event: SoundEvent = { frame: 0, timeSec: 0, category: 'wallBounce', intensity: 0.8, pitchIndex, pan: 0 };
      this.count(this.mixer!.event(event, config, ctx.currentTime + 0.02 + i * 0.11));
    });
  }

  async loadBgm(file: File): Promise<string> {
    const ctx = this.ensureContext();
    if (!ctx) throw new Error('Ta przeglądarka nie obsługuje dźwięku');
    this.bgmBuffer = await ctx.decodeAudioData(await file.arrayBuffer());
    return file.name;
  }

  clearBgm(): void {
    this.stopBgm();
    this.bgmBuffer = null;
  }

  hasBgm(): boolean {
    return this.bgmBuffer !== null;
  }

  /** Starts the music at the current moment of the clip. */
  startBgm(config: AudioConfig, atSec = 0): void {
    this.stopBgm();
    if (!this.bgmBuffer || !config.enabled || !config.bgmEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.mixer) return;
    this.mixer.set(config, false);
    const source = ctx.createBufferSource();
    source.buffer = this.bgmBuffer;
    source.loop = true;
    source.connect(this.mixer.music);
    source.start(0, atSec % this.bgmBuffer.duration);
    this.bgmSource = source;
  }

  stopBgm(): void {
    if (!this.bgmSource) return;
    try {
      this.bgmSource.stop();
    } catch {
      // The source had already ended.
    }
    this.bgmSource.disconnect();
    this.bgmSource = null;
  }

  /** The complete soundtrack of a clip, with the same sounds as the preview. */
  async renderOfflineAudio(
    events: SoundEvent[],
    config: AudioConfig,
    durationSec: number,
    sampleRate = 48000
  ): Promise<AudioBuffer> {
    const offline = new OfflineAudioContext(2, Math.max(1, Math.ceil(durationSec * sampleRate)), sampleRate);
    if (config.enabled) {
      const mixer = new Mixer(offline, new SoundBank(sampleRate));
      mixer.set(config, false);
      if (this.bgmBuffer && config.bgmEnabled) {
        const source = offline.createBufferSource();
        source.buffer = this.bgmBuffer;
        source.loop = true;
        source.connect(mixer.music);
        source.start(0);
      }
      const last: Partial<Record<AudioCategory, number>> = {};
      for (const event of events) {
        if (event.timeSec < 0 || event.timeSec >= durationSec) continue;
        if (event.timeSec - (last[event.category] ?? -1) < MIN_GAP[event.category]) continue;
        last[event.category] = event.timeSec;
        mixer.event(event, config, event.timeSec);
      }
    }
    return offline.startRendering();
  }
}

export const AUDIO_CATEGORY_LABELS: Record<AudioCategory, string> = {
  wallBounce: 'Odbicia',
  ballDestruction: 'Pękanie',
  targetHit: 'Trafienia',
  levelCompletion: 'Finał',
  ballCollision: 'Zderzenia kulek',
  ballMultiplication: 'Nowe kulki',
  portalTeleportation: 'Portale',
  spikeCollision: 'Kolce i zastyganie',
  combo: 'Serie',
};

export const INSTRUMENTS: Array<{ id: InstrumentId; name: string }> = [
  { id: 'marimba', name: 'Marimba' },
  { id: 'kalimba', name: 'Kalimba' },
  { id: 'glass', name: 'Szkło' },
  { id: 'pluck', name: 'Struny' },
  { id: 'soft', name: 'Miękki' },
];

export const SCALES: Array<{ id: ScaleId; name: string }> = [
  { id: 'pentatonic', name: 'Pentatonika' },
  { id: 'major', name: 'Durowa' },
  { id: 'minor', name: 'Molowa' },
  { id: 'chromatic', name: 'Chromatyczna' },
];
