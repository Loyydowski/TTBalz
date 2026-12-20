import { Grid3X3, MousePointer2, Play, ShieldAlert } from 'lucide-react';
import { PointerEvent as ReactPointerEvent, RefObject, useRef, useState } from 'react';
import { SceneObject, WORLD_HEIGHT, WORLD_WIDTH } from '../engine/types';

interface ViewportCanvasProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  editMode: boolean;
  showSafeGuides: boolean;
  showGrid: boolean;
  objects: SceneObject[];
  selectedObjectId: string | null;
  seed: number;
  activeBalls: number;
  collisions: number;
  onToggleEditMode: (edit: boolean) => void;
  onToggleSafeGuides: () => void;
  onToggleGrid: () => void;
  onSelectObject: (id: string | null) => void;
  onMoveObject: (id: string, x: number, y: number, commit: boolean) => void;
}

function hitTestObject(obj: SceneObject, x: number, y: number): boolean {
  if (obj.enabled === false) return false;
  if (obj.type === 'ring') {
    const r = obj.radius ?? 360;
    const dist = Math.hypot(x - obj.x, y - obj.y);
    return Math.abs(dist - r) < Math.max(38, (obj.thickness ?? 14) + 22);
  }
  if (obj.type === 'portal' || obj.type === 'target') {
    return Math.hypot(x - obj.x, y - obj.y) <= (obj.radius ?? 60) + 16;
  }
  if (obj.type === 'ball_emitter') {
    return Math.hypot(x - obj.x, y - obj.y) <= 44;
  }
  // OBB hit test
  const cos = Math.cos(-obj.angle);
  const sin = Math.sin(-obj.angle);
  const dx = x - obj.x;
  const dy = y - obj.y;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  return Math.abs(lx) <= obj.width * 0.5 + 16 && Math.abs(ly) <= obj.height * 0.5 + 16;
}

export function ViewportCanvas({
  canvasRef,
  editMode,
  showSafeGuides,
  showGrid,
  objects,
  selectedObjectId,
  seed,
  activeBalls,
  collisions,
  onToggleEditMode,
  onToggleSafeGuides,
  onToggleGrid,
  onSelectObject,
  onMoveObject,
}: ViewportCanvasProps) {
  const dragRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);

  const toWorldCoords = (e: ReactPointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * WORLD_WIDTH;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * WORLD_HEIGHT;
    return { x, y };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!editMode) return;
    const pt = toWorldCoords(e);
    // Search top-most first
    for (let i = objects.length - 1; i >= 0; i--) {
      const obj = objects[i];
      if (hitTestObject(obj, pt.x, pt.y)) {
        onSelectObject(obj.id);
        dragRef.current = {
          id: obj.id,
          offsetX: pt.x - obj.x,
          offsetY: pt.y - obj.y,
        };
        setDragging(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    onSelectObject(null);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || !editMode) return;
    const pt = toWorldCoords(e);
    const nx = Math.max(40, Math.min(WORLD_WIDTH - 40, pt.x - dragRef.current.offsetX));
    const ny = Math.max(40, Math.min(WORLD_HEIGHT - 40, pt.y - dragRef.current.offsetY));
    onMoveObject(dragRef.current.id, nx, ny, false);
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const pt = toWorldCoords(e);
    const nx = Math.max(40, Math.min(WORLD_WIDTH - 40, pt.x - dragRef.current.offsetX));
    const ny = Math.max(40, Math.min(WORLD_HEIGHT - 40, pt.y - dragRef.current.offsetY));
    onMoveObject(dragRef.current.id, nx, ny, true);
    dragRef.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0D0F13] relative">
      {/* Compact viewport bar */}
      <div className="h-10 shrink-0 px-3 border-b border-[#1E232E] bg-[#11141A] flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1 p-0.5 bg-[#0D0F13] rounded-md">
          <button
            type="button"
            onClick={() => onToggleEditMode(false)}
            className={`h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              !editMode ? 'bg-[#222732] text-white' : 'text-[#8C98AC] hover:text-[#D1D7E2]'
            }`}
          >
            <Play className="w-3 h-3" />
            <span>Podgląd</span>
          </button>
          <button
            type="button"
            onClick={() => onToggleEditMode(true)}
            className={`h-6 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              editMode ? 'bg-[#F97316] text-white' : 'text-[#8C98AC] hover:text-[#D1D7E2]'
            }`}
          >
            <MousePointer2 className="w-3 h-3" />
            <span>Edycja sceny</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-3 font-mono text-[11px] text-[#8C98AC] tabular-nums">
          <span>9:16 · 1080×1920</span>
          <span aria-hidden="true">·</span>
          <span>Seed {seed}</span>
          <span aria-hidden="true">·</span>
          <span>Kulki {activeBalls}</span>
          <span aria-hidden="true">·</span>
          <span>Odbicia {collisions}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleGrid}
            aria-label="Przełącz siatkę"
            aria-pressed={showGrid}
            title="Siatka"
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
              showGrid ? 'bg-[#222732] text-[#F97316]' : 'text-[#8C98AC] hover:text-white hover:bg-[#1C2029]'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleSafeGuides}
            aria-label="Strefy bezpieczne TikTok"
            aria-pressed={showSafeGuides}
            title="Strefy bezpieczne TikTok"
            className={`w-7 h-7 rounded flex items-center justify-center transition-colors ${
              showSafeGuides ? 'bg-[#222732] text-[#F97316]' : 'text-[#8C98AC] hover:text-white hover:bg-[#1C2029]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Centered 9:16 canvas well */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 overflow-hidden relative">
        <div
          className="h-full max-h-full max-w-full aspect-[9/16] relative rounded-md overflow-hidden shadow-2xl border border-[#262C38] bg-[#07090F]"
          data-selected={selectedObjectId ?? ''}
        >
          <canvas
            ref={canvasRef}
            width={WORLD_WIDTH}
            height={WORLD_HEIGHT}
            data-testid="simulation-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`w-full h-full block touch-none ${
              editMode ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
            }`}
          />
          {editMode && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded bg-[#0D0F13]/85 border border-[#2E3545] text-[10px] font-medium text-[#E6E9EF] whitespace-nowrap">
              Przeciągaj obiekty, aby zmieniać układ
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
