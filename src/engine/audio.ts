import { AudioCategory, AudioConfig, SoundEvent } from './types';

const SCALES: Record<AudioConfig['scale'], number[]> = {
  pentatonic: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
  major: [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99],
  minor: [220.0, 246.94, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25, 659.25],
  chromatic: [261.63, 277.18, 293.66, 311.13, 329.63, 349.23, 369.99, 392.0, 415.3, 440.0, 466.16, 493.88, 523.25],
  marimba: [196.0, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99],
};

function scheduleSoundEvent(
  ctx: BaseAudioContext,
  destination: AudioNode,
  event: SoundEvent,
  config: AudioConfig,
  when: number
): void {
  if (!config.enabled) return;
  const cat = config.categories[event.category];
  if (!cat || !cat.enabled) return;

  const vol = Math.max(0.001, Math.min(1, config.masterVolume * cat.volume * event.intensity));
  const scale = SCALES[config.scale] ?? SCALES.pentatonic;
  const freq = scale[event.pitchIndex % scale.length];

  const gain = ctx.createGain();
  gain.connect(destination);

  if (event.category === 'wallBounce') {
    const osc = ctx.createOscillator();
    osc.type = config.scale === 'marimba' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.015, when + 0.04);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol * 0.28, when + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);
    osc.connect(gain);
    osc.start(when);
    osc.stop(when + 0.24);
  } else if (event.category === 'ballCollision') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.4, when);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.85, when + 0.06);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol * 0.16, when + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.075);
    osc.connect(gain);
    osc.start(when);
    osc.stop(when + 0.085);
  } else if (event.category === 'spikeCollision' || event.category === 'ballDestruction') {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(event.category === 'spikeCollision' ? 420 : 280, when);
    osc.frequency.exponentialRampToValueAtTime(65, when + 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, when);
    filter.frequency.exponentialRampToValueAtTime(220, when + 0.14);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol * 0.24, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
    osc.connect(filter);
    filter.connect(gain);
    osc.start(when);
    osc.stop(when + 0.17);
  } else if (event.category === 'ballMultiplication') {
    [1, 1.25, 1.5].forEach((mult, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const t = when + idx * 0.03;
      osc.frequency.setValueAtTime(freq * mult, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol * 0.16, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(g);
      g.connect(destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  } else if (event.category === 'portalTeleportation') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, when);
    osc.frequency.exponentialRampToValueAtTime(920, when + 0.14);
    osc.frequency.exponentialRampToValueAtTime(340, when + 0.28);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol * 0.22, when + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.3);
    osc.connect(gain);
    osc.start(when);
    osc.stop(when + 0.32);
  } else if (event.category === 'targetHit') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.5, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol * 0.28, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.34);
    osc.connect(gain);
    osc.start(when);
    osc.stop(when + 0.36);
  } else if (event.category === 'levelCompletion') {
    [1, 1.25, 1.5, 2].forEach((mult, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const t = when + idx * 0.055;
      osc.frequency.setValueAtTime(392 * mult, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol * 0.2, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(g);
      g.connect(destination);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  } else if (event.category === 'combo') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 2, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(vol * 0.16, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
    osc.connect(gain);
    osc.start(when);
    osc.stop(when + 0.18);
  }
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmBuffer: AudioBuffer | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmGain: GainNode | null = null;
  private lastPlayedAt: Record<string, number> = {};

  ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playEvents(events: SoundEvent[], config: AudioConfig): void {
    if (!config.enabled || events.length === 0) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const last = this.lastPlayedAt[ev.category] ?? 0;
      const minGap = ev.category === 'ballCollision' ? 0.045 : 0.03;
      if (now - last < minGap) continue;
      this.lastPlayedAt[ev.category] = now;
      scheduleSoundEvent(ctx, ctx.destination, ev, config, now);
    }
  }

  previewCategory(category: AudioCategory, config: AudioConfig): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    scheduleSoundEvent(
      ctx,
      ctx.destination,
      { frame: 0, timeSec: 0, category, intensity: 0.9, pitchIndex: 4 },
      { ...config, enabled: true, categories: { ...config.categories, [category]: { ...config.categories[category], enabled: true } } },
      ctx.currentTime + 0.01
    );
  }

  async loadBgm(file: File): Promise<string> {
    const ctx = this.ensureContext();
    if (!ctx) throw new Error('AudioContext niedostępny w tej przeglądarce.');
    const arrayBuffer = await file.arrayBuffer();
    this.bgmBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    return file.name;
  }

  clearBgm(): void {
    this.stopBgm();
    this.bgmBuffer = null;
  }

  getBgmBuffer(): AudioBuffer | null {
    return this.bgmBuffer;
  }

  startBgm(config: AudioConfig): void {
    if (!this.bgmBuffer || !config.enabled || !config.bgmEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopBgm();
    const src = ctx.createBufferSource();
    src.buffer = this.bgmBuffer;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = config.masterVolume * config.bgmVolume;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
    this.bgmSource = src;
    this.bgmGain = gain;
  }

  updateBgmVolume(config: AudioConfig): void {
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(
        config.enabled && config.bgmEnabled ? config.masterVolume * config.bgmVolume : 0,
        this.ctx.currentTime,
        0.05
      );
    }
  }

  stopBgm(): void {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch {
        // Ignore already stopped
      }
      this.bgmSource.disconnect();
      this.bgmSource = null;
    }
    if (this.bgmGain) {
      this.bgmGain.disconnect();
      this.bgmGain = null;
    }
  }

  async renderOfflineAudio(
    events: SoundEvent[],
    config: AudioConfig,
    durationSec: number,
    sampleRate = 48000
  ): Promise<AudioBuffer> {
    const length = Math.max(1, Math.ceil(durationSec * sampleRate));
    const offline = new OfflineAudioContext(2, length, sampleRate);

    // Master limiter so simultaneous viral bounces never clip
    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -8;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.connect(offline.destination);

    if (config.enabled) {
      if (this.bgmBuffer && config.bgmEnabled) {
        const bgmSrc = offline.createBufferSource();
        bgmSrc.buffer = this.bgmBuffer;
        bgmSrc.loop = true;
        const bgmGain = offline.createGain();
        bgmGain.gain.value = config.masterVolume * config.bgmVolume;
        bgmSrc.connect(bgmGain);
        bgmGain.connect(compressor);
        bgmSrc.start(0);
        bgmSrc.stop(durationSec);
      }

      const lastByCat: Record<string, number> = {};
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.timeSec < 0 || ev.timeSec >= durationSec) continue;
        const prev = lastByCat[ev.category] ?? -1;
        const minGap = ev.category === 'ballCollision' ? 0.04 : 0.025;
        if (ev.timeSec - prev < minGap) continue;
        lastByCat[ev.category] = ev.timeSec;
        scheduleSoundEvent(offline, compressor, ev, config, ev.timeSec);
      }
    }

    return offline.startRendering();
  }
}

export const AUDIO_CATEGORY_LABELS: Record<AudioCategory, string> = {
  ballCollision: 'Kolizje między kulkami',
  wallBounce: 'Odbicia od ścian i pierścieni',
  spikeCollision: 'Uderzenie w kolce',
  ballDestruction: 'Rozbicie bloków / kulek',
  ballMultiplication: 'Mnożenie kulek',
  portalTeleportation: 'Teleportacja w portalu',
  targetHit: 'Trafienie w cel',
  levelCompletion: 'Ukończenie / ucieczka',
  combo: 'Dźwięk combo',
};
