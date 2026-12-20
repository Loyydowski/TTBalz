import {
  ChevronLeft,
  ChevronRight,
  Film,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ExportConfig } from '../engine/types';

interface TimelineBarProps {
  isPlaying: boolean;
  currentFrame: number;
  exportConfig: ExportConfig;
  audioEnabled: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  onStep: (delta: number) => void;
  onSeekFrame: (frame: number) => void;
  onChangeDuration: (sec: number) => void;
  onToggleAudio: () => void;
  onOpenExport: () => void;
}

const DURATION_OPTIONS = [10, 15, 30, 45, 60];

function formatTimecode(frame: number, fps: number): string {
  const totalSec = frame / Math.max(1, fps);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((totalSec - Math.floor(totalSec)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function TimelineBar({
  isPlaying,
  currentFrame,
  exportConfig,
  audioEnabled,
  onTogglePlay,
  onReset,
  onStep,
  onSeekFrame,
  onChangeDuration,
  onToggleAudio,
  onOpenExport,
}: TimelineBarProps) {
  const totalFrames = exportConfig.durationSec * exportConfig.fps;
  const clampedFrame = Math.min(currentFrame, totalFrames);
  const pct = totalFrames > 0 ? (clampedFrame / totalFrames) * 100 : 0;

  return (
    <footer className="shrink-0 bg-[#14171D] border-t border-[#242A36] px-3 sm:px-4 pt-2 safe-bottom select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-1.5">
        {/* Transport controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onReset}
            aria-label="Resetuj symulację"
            title="Resetuj do klatki 0"
            className="w-9 h-9 lg:w-8 lg:h-8 rounded-md bg-[#1B1F27] hover:bg-[#252B37] text-[#C7CFDC] hover:text-white flex items-center justify-center transition-colors"
          >
            <RotateCcw className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onStep(-1)}
            aria-label="Poprzednia klatka"
            title="Klatka -1"
            className="hidden sm:flex w-9 h-9 lg:w-8 lg:h-8 rounded-md bg-[#1B1F27] hover:bg-[#252B37] text-[#C7CFDC] hover:text-white items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pauza' : 'Odtwórz'}
            className="h-9 lg:h-8 px-3.5 sm:px-4 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {isPlaying ? <Pause className="w-4 h-4 lg:w-3.5 lg:h-3.5" /> : <Play className="w-4 h-4 lg:w-3.5 lg:h-3.5" />}
            <span>{isPlaying ? 'Pauza' : 'Odtwórz'}</span>
          </button>
          <button
            type="button"
            onClick={() => onStep(1)}
            aria-label="Następna klatka"
            title="Klatka +1"
            className="hidden sm:flex w-9 h-9 lg:w-8 lg:h-8 rounded-md bg-[#1B1F27] hover:bg-[#252B37] text-[#C7CFDC] hover:text-white items-center justify-center transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioEnabled ? 'Wycisz dźwięk' : 'Włącz dźwięk'}
            title="Audio"
            className="w-9 h-9 lg:w-8 lg:h-8 rounded-md bg-[#1B1F27] hover:bg-[#252B37] text-[#C7CFDC] hover:text-white flex items-center justify-center transition-colors"
          >
            {audioEnabled ? <Volume2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" /> : <VolumeX className="w-4 h-4 lg:w-3.5 lg:h-3.5 text-[#7D889D]" />}
          </button>
        </div>

        {/* Timecode & frame display */}
        <div className="flex items-center gap-2 sm:gap-3 font-mono text-xs tabular-nums">
          <span className="text-white font-medium" data-testid="timecode">
            {formatTimecode(currentFrame, exportConfig.fps)}
          </span>
          <span className="text-[#566074]">/</span>
          <span className="text-[#8C98AC]">
            {formatTimecode(totalFrames, exportConfig.fps)}
          </span>
          <span className="hidden md:inline text-[#363E4F]" aria-hidden="true">|</span>
          <span className="hidden md:inline text-[11px] text-[#8C98AC]" data-testid="frame-counter">
            Klatka {currentFrame} / {totalFrames}
          </span>
        </div>

        {/* Duration presets & quick render trigger */}
        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-0.5 p-0.5 bg-[#0D0F13] rounded-md">
            {DURATION_OPTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => onChangeDuration(sec)}
                className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded transition-colors ${
                  exportConfig.durationSec === sec
                    ? 'bg-[#222732] text-white'
                    : 'text-[#8C98AC] hover:text-white'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenExport}
            className="h-9 lg:h-8 px-2.5 sm:px-3 rounded-md bg-[#1B1F27] hover:bg-[#252B37] border border-[#2C3343] text-xs font-medium text-[#E6E9EF] flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Film className="w-3.5 h-3.5 text-[#F97316]" />
            <span>{exportConfig.fps} FPS</span>
          </button>
        </div>
      </div>

      {/* Interactive scrubber track */}
      <div className="relative h-6 flex items-center">
        <div className="absolute inset-x-0 h-2 rounded bg-[#0D0F13] border border-[#222732] overflow-hidden pointer-events-none">
          <div
            className="h-full bg-[#F97316]/80 transition-none"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          type="range"
          aria-label="Oś czasu symulacji"
          min={0}
          max={totalFrames}
          step={1}
          value={clampedFrame}
          onChange={(e) => onSeekFrame(parseInt(e.target.value, 10))}
          className="relative w-full h-6 opacity-0 cursor-pointer z-10"
        />
        <div
          className="pointer-events-none absolute top-0.5 bottom-0.5 w-0.5 bg-white shadow"
          style={{ left: `calc(${pct}% - 1px)` }}
        />
      </div>
    </footer>
  );
}
