import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { StudioAudioEngine } from './audio';
import { renderSimulationFrame } from './renderer';
import { createInitialSimulation, stepSimulation } from './simulation';
import {
  ExportConfig,
  getExportDimensions,
  ProjectScene,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'audio' | 'finalizing' | 'done' | 'cancelled' | 'error';
  currentFrame: number;
  totalFrames: number;
  percent: number;
  etaSec: number;
  message: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  filename: string;
  format: 'mp4' | 'webm';
  width: number;
  height: number;
  fps: number;
  frames: number;
  durationSec: number;
  byteSize: number;
  audioIncluded: boolean;
}

async function pickSupportedVideoCodec(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const candidates = [
    'avc1.640032', // High Level 5.0 (supports 1080x1920@60)
    'avc1.64002a', // High Level 4.2
    'avc1.4d0032', // Main Level 5.0
    'avc1.4d002a', // Main Level 4.2
    'avc1.42002a', // Baseline Level 4.2
    'avc1.42001f',
  ];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (support.supported) return codec;
    } catch {
      // Try next codec profile
    }
  }
  return null;
}

async function canEncodeAAC(sampleRate: number, numberOfChannels: number): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined') return false;
  try {
    const support = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate,
      numberOfChannels,
      bitrate: 192000,
    });
    return Boolean(support.supported);
  } catch {
    return false;
  }
}

function makeFilename(scene: ProjectScene, ext: 'mp4' | 'webm'): string {
  const slug = scene.mode.toLowerCase();
  const res = scene.exportConfig.resolution;
  const fps = scene.exportConfig.fps;
  return `viralballs-${slug}-${res}-${fps}fps-${scene.physics.seed}.${ext}`;
}

export async function exportSimulationVideo(
  scene: ProjectScene,
  exportConfig: ExportConfig,
  audioEngine: StudioAudioEngine,
  onProgress: (progress: ExportProgress) => void,
  signal: AbortSignal
): Promise<ExportResult> {
  const { width, height } = getExportDimensions(exportConfig);
  const fps = exportConfig.fps;
  const durationSec = Math.max(1, Math.min(120, Math.round(exportConfig.durationSec)));
  const totalFrames = durationSec * fps;
  const bitrate = Math.round(exportConfig.bitrateMbps * 1_000_000);
  const fixedDt = 1 / fps;

  onProgress({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames,
    percent: 0,
    etaSec: 0,
    message: 'Przygotowywanie deterministycznego rendereru...',
  });

  // Render full-resolution 1080x1920 logical world, then scale to output canvas
  const worldCanvas = document.createElement('canvas');
  worldCanvas.width = WORLD_WIDTH;
  worldCanvas.height = WORLD_HEIGHT;
  const worldCtx = worldCanvas.getContext('2d', { alpha: false });
  if (!worldCtx) throw new Error('Nie można utworzyć kontekstu 2D Canvas.');

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d', { alpha: false });
  if (!outCtx) throw new Error('Nie można utworzyć wyjściowego kontekstu Canvas.');

  const h264Codec = await pickSupportedVideoCodec(width, height, fps, bitrate);
  const canAac = exportConfig.includeAudio && scene.audio.enabled ? await canEncodeAAC(48000, 2) : false;

  if (h264Codec && typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') {
    return renderWithWebCodecsMp4({
      scene,
      exportConfig,
      audioEngine,
      worldCanvas,
      worldCtx,
      outCanvas,
      outCtx,
      width,
      height,
      fps,
      durationSec,
      totalFrames,
      bitrate,
      fixedDt,
      h264Codec,
      includeAudio: canAac,
      onProgress,
      signal,
    });
  }

  // Fallback for browsers without WebCodecs H.264 encoder
  return renderWithMediaRecorderFallback({
    scene,
    exportConfig,
    worldCanvas,
    worldCtx,
    outCanvas,
    outCtx,
    width,
    height,
    fps,
    durationSec,
    totalFrames,
    bitrate,
    fixedDt,
    onProgress,
    signal,
  });
}

function drawWorldToOutput(
  worldCanvas: HTMLCanvasElement,
  outCtx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  bgColor: string
): void {
  outCtx.fillStyle = bgColor;
  outCtx.fillRect(0, 0, outW, outH);
  // Preserve 9:16 framing inside any target aspect ratio (cover/contain fit cleanly)
  const scale = Math.min(outW / WORLD_WIDTH, outH / WORLD_HEIGHT);
  const dw = WORLD_WIDTH * scale;
  const dh = WORLD_HEIGHT * scale;
  const dx = (outW - dw) * 0.5;
  const dy = (outH - dh) * 0.5;
  outCtx.drawImage(worldCanvas, 0, 0, WORLD_WIDTH, WORLD_HEIGHT, dx, dy, dw, dh);
}

interface InternalWebCodecsArgs {
  scene: ProjectScene;
  exportConfig: ExportConfig;
  audioEngine: StudioAudioEngine;
  worldCanvas: HTMLCanvasElement;
  worldCtx: CanvasRenderingContext2D;
  outCanvas: HTMLCanvasElement;
  outCtx: CanvasRenderingContext2D;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  totalFrames: number;
  bitrate: number;
  fixedDt: number;
  h264Codec: string;
  includeAudio: boolean;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}

async function renderWithWebCodecsMp4(args: InternalWebCodecsArgs): Promise<ExportResult> {
  const {
    scene,
    audioEngine,
    worldCanvas,
    worldCtx,
    outCanvas,
    outCtx,
    width,
    height,
    fps,
    durationSec,
    totalFrames,
    bitrate,
    fixedDt,
    h264Codec,
    includeAudio,
    onProgress,
    signal,
  } = args;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    ...(includeAudio
      ? {
          audio: {
            codec: 'aac',
            sampleRate: 48000,
            numberOfChannels: 2,
          },
        }
      : {}),
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: h264Codec,
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: 'quality',
  });

  const sim = createInitialSimulation(scene);
  const startTime = performance.now();
  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (signal.aborted) {
      try {
        videoEncoder.close();
      } catch {
        // Ignore
      }
      onProgress({
        phase: 'cancelled',
        currentFrame: frameIdx,
        totalFrames,
        percent: (frameIdx / totalFrames) * 100,
        etaSec: 0,
        message: 'Renderowanie anulowane.',
      });
      throw new DOMException('Render cancelled', 'AbortError');
    }
    if (encodeError) throw encodeError;

    renderSimulationFrame(worldCtx, sim, scene, { editMode: false, showSafeGuides: false });
    drawWorldToOutput(worldCanvas, outCtx, width, height, scene.visual.backgroundColor);

    const timestampUs = Math.round((frameIdx * 1_000_000) / fps);
    const vf = new VideoFrame(outCanvas, {
      timestamp: timestampUs,
      duration: frameDurationUs,
    });
    const isKeyFrame = frameIdx % (fps * 2) === 0;
    videoEncoder.encode(vf, { keyFrame: isKeyFrame });
    vf.close();

    // Advance deterministic simulation to next exact frame
    stepSimulation(sim, scene, fixedDt);

    // Yield periodically to keep UI responsive & prevent encoder queue buildup
    if (videoEncoder.encodeQueueSize > 12 || frameIdx % 4 === 0) {
      await new Promise<void>((r) => setTimeout(r, 0));
      const elapsedSec = Math.max(0.05, (performance.now() - startTime) / 1000);
      const fpsRate = (frameIdx + 1) / elapsedSec;
      const etaSec = Math.max(0, (totalFrames - frameIdx - 1) / Math.max(0.1, fpsRate));
      onProgress({
        phase: 'rendering',
        currentFrame: frameIdx + 1,
        totalFrames,
        percent: ((frameIdx + 1) / totalFrames) * (includeAudio ? 86 : 96),
        etaSec,
        message: `Renderowanie klatki ${frameIdx + 1} / ${totalFrames}`,
      });
    }
  }

  await videoEncoder.flush();
  videoEncoder.close();

  if (includeAudio && !signal.aborted) {
    onProgress({
      phase: 'audio',
      currentFrame: totalFrames,
      totalFrames,
      percent: 90,
      etaSec: 2,
      message: 'Synteza zsynchronizowanej ścieżki audio...',
    });

    const audioBuffer = await audioEngine.renderOfflineAudio(sim.soundEvents, scene.audio, durationSec, 48000);
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      sampleRate: 48000,
      numberOfChannels: 2,
      bitrate: 192000,
    });

    const left = audioBuffer.getChannelData(0);
    const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
    const chunkSize = 1024;
    for (let offset = 0; offset < left.length; offset += chunkSize) {
      const len = Math.min(chunkSize, left.length - offset);
      const planar = new Float32Array(len * 2);
      planar.set(left.subarray(offset, offset + len), 0);
      planar.set(right.subarray(offset, offset + len), len);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: 48000,
        numberOfFrames: len,
        numberOfChannels: 2,
        timestamp: Math.round((offset / 48000) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }

  onProgress({
    phase: 'finalizing',
    currentFrame: totalFrames,
    totalFrames,
    percent: 98,
    etaSec: 0,
    message: 'Pakowanie pliku MP4...',
  });

  muxer.finalize();
  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  const url = URL.createObjectURL(blob);

  onProgress({
    phase: 'done',
    currentFrame: totalFrames,
    totalFrames,
    percent: 100,
    etaSec: 0,
    message: `Gotowe! Wyrenderowano ${totalFrames} klatek w formacie MP4.`,
  });

  return {
    blob,
    url,
    filename: makeFilename(scene, 'mp4'),
    format: 'mp4',
    width,
    height,
    fps,
    frames: totalFrames,
    durationSec,
    byteSize: blob.size,
    audioIncluded: includeAudio,
  };
}

interface FallbackArgs {
  scene: ProjectScene;
  exportConfig: ExportConfig;
  worldCanvas: HTMLCanvasElement;
  worldCtx: CanvasRenderingContext2D;
  outCanvas: HTMLCanvasElement;
  outCtx: CanvasRenderingContext2D;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  totalFrames: number;
  bitrate: number;
  fixedDt: number;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}

async function renderWithMediaRecorderFallback(args: FallbackArgs): Promise<ExportResult> {
  const {
    scene,
    worldCanvas,
    worldCtx,
    outCanvas,
    outCtx,
    width,
    height,
    fps,
    durationSec,
    totalFrames,
    bitrate,
    fixedDt,
    onProgress,
    signal,
  } = args;

  const stream = outCanvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType: preferredMime,
    videoBitsPerSecond: bitrate,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    recorder.onerror = (ev) => reject(ev);
  });

  recorder.start();
  const sim = createInitialSimulation(scene);
  const startTime = performance.now();

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (signal.aborted) {
      recorder.stop();
      throw new DOMException('Render cancelled', 'AbortError');
    }
    renderSimulationFrame(worldCtx, sim, scene, { editMode: false, showSafeGuides: false });
    drawWorldToOutput(worldCanvas, outCtx, width, height, scene.visual.backgroundColor);
    if (track && typeof track.requestFrame === 'function') {
      track.requestFrame();
    }
    stepSimulation(sim, scene, fixedDt);

    if (frameIdx % 3 === 0) {
      await new Promise<void>((r) => setTimeout(r, 1));
      const elapsedSec = Math.max(0.05, (performance.now() - startTime) / 1000);
      const rate = (frameIdx + 1) / elapsedSec;
      onProgress({
        phase: 'rendering',
        currentFrame: frameIdx + 1,
        totalFrames,
        percent: ((frameIdx + 1) / totalFrames) * 95,
        etaSec: Math.max(0, (totalFrames - frameIdx - 1) / Math.max(0.1, rate)),
        message: `Renderowanie klatki ${frameIdx + 1} / ${totalFrames} (WebM fallback)`,
      });
    }
  }

  recorder.stop();
  const blob = await donePromise;
  const url = URL.createObjectURL(blob);

  onProgress({
    phase: 'done',
    currentFrame: totalFrames,
    totalFrames,
    percent: 100,
    etaSec: 0,
    message: `Gotowe! Wyeksportowano ${totalFrames} klatek.`,
  });

  return {
    blob,
    url,
    filename: makeFilename(scene, 'webm'),
    format: 'webm',
    width,
    height,
    fps,
    frames: totalFrames,
    durationSec,
    byteSize: blob.size,
    audioIncluded: false,
  };
}
