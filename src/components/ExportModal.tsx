import { CheckCircle2, Download, Film, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { StudioAudioEngine } from '../engine/audio';
import { ExportProgress, ExportResult, exportSimulationVideo } from '../engine/exporter';
import { ExportConfig, getExportDimensions, ProjectScene } from '../engine/types';
import { StudioSlider, StudioToggle } from './ControlPrimitives';

interface ExportModalProps {
  open: boolean;
  scene: ProjectScene;
  audioEngine: StudioAudioEngine;
  onUpdateExportConfig: (patch: Partial<ExportConfig>) => void;
  onClose: () => void;
}

const QUALITY_BITRATES: Record<ExportConfig['quality'], number> = {
  standard: 8,
  high: 12,
  ultra: 20,
};

export function ExportModal({
  open,
  scene,
  audioEngine,
  onUpdateExportConfig,
  onClose,
}: ExportModalProps) {
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result?.url]);

  if (!open) return null;

  const cfg = scene.exportConfig;
  const dims = getExportDimensions(cfg);
  const totalFrames = cfg.durationSec * cfg.fps;
  const estMb = ((cfg.bitrateMbps * cfg.durationSec) / 8).toFixed(1);

  const handleStart = async () => {
    setErrorMsg(null);
    if (result?.url) {
      URL.revokeObjectURL(result.url);
      setResult(null);
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setRendering(true);

    try {
      const exported = await exportSimulationVideo(
        scene,
        cfg,
        audioEngine,
        (p) => setProgress(p),
        controller.signal
      );
      setResult(exported);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('Renderowanie zostało anulowane.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Błąd podczas renderowania wideo.');
      }
    } finally {
      setRendering(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleDownload = () => {
    if (!result) return;
    const a = document.createElement('a');
    a.href = result.url;
    a.download = result.filename;
    a.click();
  };

  const handleClose = () => {
    if (rendering) {
      abortRef.current?.abort();
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-xl bg-[#14171D] border border-[#2A303D] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#242A36]">
          <div className="flex items-center gap-2.5">
            <Film className="w-4 h-4 text-[#F97316]" />
            <h2 id="export-modal-title" className="text-sm font-semibold text-white">
              Eksport wideo offline
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Zamknij okno eksportu"
            className="p-1 rounded text-[#8C98AC] hover:text-white hover:bg-[#222732]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Summary strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#222732] font-mono text-xs tabular-nums">
            <span className="text-white">
              {dims.width}×{dims.height} ({cfg.aspectRatio})
            </span>
            <span className="text-[#8C98AC]">{cfg.fps} FPS</span>
            <span className="text-[#8C98AC]">{totalFrames} klatek</span>
            <span className="text-[#8C98AC]">~{estMb} MB</span>
          </div>

          {!rendering && !result && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="text-xs text-[#C7CFDC] block">Proporcje obrazu</span>
                  <select
                    value={cfg.aspectRatio}
                    onChange={(e) => onUpdateExportConfig({ aspectRatio: e.target.value as ExportConfig['aspectRatio'] })}
                    className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#F97316]"
                  >
                    <option value="9:16">9:16 (TikTok / Shorts / Reels)</option>
                    <option value="1:1">1:1 (Kwadrat)</option>
                    <option value="16:9">16:9 (Poziomy YouTube)</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#C7CFDC] block">Rozdzielczość</span>
                  <select
                    value={cfg.resolution}
                    onChange={(e) => onUpdateExportConfig({ resolution: e.target.value as ExportConfig['resolution'] })}
                    className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#F97316]"
                  >
                    <option value="1080p">1080p Full HD</option>
                    <option value="720p">720p HD (szybszy render)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="text-xs text-[#C7CFDC] block">Klatki na sekundę (FPS)</span>
                  <select
                    value={cfg.fps}
                    onChange={(e) => onUpdateExportConfig({ fps: parseInt(e.target.value, 10) as 30 | 60 })}
                    className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#F97316]"
                  >
                    <option value={60}>60 FPS (ultra płynność)</option>
                    <option value={30}>30 FPS (standard)</option>
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs text-[#C7CFDC] block">Jakość</span>
                  <select
                    value={cfg.quality}
                    onChange={(e) => {
                      const q = e.target.value as ExportConfig['quality'];
                      onUpdateExportConfig({ quality: q, bitrateMbps: QUALITY_BITRATES[q] });
                    }}
                    className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#F97316]"
                  >
                    <option value="standard">Standard (8 Mbps)</option>
                    <option value="high">Wysoka (12 Mbps)</option>
                    <option value="ultra">Ultra (20 Mbps)</option>
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-[#C7CFDC] block">Długość filmu</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[10, 15, 30, 45, 60].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateExportConfig({ durationSec: sec })}
                      className={`py-2 rounded text-xs font-mono tabular-nums border transition-colors ${
                        cfg.durationSec === sec
                          ? 'bg-[#F97316] border-[#F97316] text-white font-semibold'
                          : 'bg-[#1B1F27] border-[#2A303D] text-[#C7CFDC] hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <StudioSlider
                label="Bitrate wideo"
                value={cfg.bitrateMbps}
                min={4}
                max={24}
                step={1}
                unit=" Mbps"
                onChange={(v) => onUpdateExportConfig({ bitrateMbps: v })}
              />

              <StudioToggle
                label="Dołącz zsynchronizowane audio (SFX + BGM)"
                checked={cfg.includeAudio}
                onChange={(v) => onUpdateExportConfig({ includeAudio: v })}
              />

              <p className="text-[11px] text-[#8C98AC] leading-relaxed">
                Rendering działa lokalnie i deterministycznie — każda klatka jest obliczana dokładnie przy seed {scene.physics.seed}. Brak znaków wodnych, brak limitów.
              </p>
            </div>
          )}

          {rendering && progress && (
            <div className="py-4 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">{progress.message}</span>
                <span className="font-mono text-[#F97316] tabular-nums">
                  {Math.round(progress.percent)}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#0D0F13] border border-[#242A36] overflow-hidden">
                <div
                  className="h-full bg-[#F97316] transition-all duration-150"
                  style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] text-[#8C98AC] tabular-nums">
                <span>
                  Klatka {progress.currentFrame} / {progress.totalFrames}
                </span>
                <span>
                  Pozostało ok. {Math.ceil(progress.etaSec)}s
                </span>
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Gotowy plik {result.format.toUpperCase()} ({result.frames} klatek, {(result.byteSize / 1024 / 1024).toFixed(2)} MB
                  {result.audioIncluded ? ', z audio' : ', bez audio'}).
                </span>
              </div>
              <div className="bg-[#0D0F13] border border-[#242A36] rounded-md overflow-hidden flex items-center justify-center max-h-64">
                <video
                  src={result.url}
                  controls
                  loop
                  playsInline
                  className="max-h-64 w-auto"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-md bg-red-950/40 border border-red-800/60 text-xs text-red-200">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#242A36] bg-[#11141A]">
          {rendering ? (
            <button
              type="button"
              onClick={handleCancel}
              className="h-9 px-4 rounded-md bg-[#2A303D] hover:bg-[#384052] text-white text-xs font-medium transition-colors"
            >
              Anuluj renderowanie
            </button>
          ) : result ? (
            <>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="h-9 px-4 rounded-md bg-[#1B1F27] hover:bg-[#252B37] text-[#D6DCE6] text-xs font-medium transition-colors"
              >
                Zmień ustawienia
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="h-9 px-4 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Pobierz {result.format.toUpperCase()}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="h-9 px-4 rounded-md bg-[#1B1F27] hover:bg-[#252B37] text-[#D6DCE6] text-xs font-medium transition-colors"
              >
                Zamknij
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="h-9 px-5 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Rozpocznij renderowanie</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
