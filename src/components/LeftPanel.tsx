import {
  CircleDot,
  Crosshair,
  Disc,
  Divide,
  Eye,
  EyeOff,
  Grid,
  Minus,
  Plus,
  RotateCw,
  Square,
  Trash2,
  Triangle,
  Waypoints,
} from 'lucide-react';
import { useState } from 'react';
import { getLook } from '../engine/looks';
import { GAME_MODES } from '../engine/presets';
import { GameModeId, SceneObject, SceneObjectType } from '../engine/types';

interface LeftPanelProps {
  activeMode: GameModeId;
  objects: SceneObject[];
  selectedObjectId: string | null;
  onSelectMode: (mode: GameModeId) => void;
  onAddObject: (type: SceneObjectType) => void;
  onSelectObject: (id: string | null) => void;
  onToggleObjectEnabled: (id: string) => void;
  onDeleteObject: (id: string) => void;
  forcedTab?: 'modes' | 'objects';
  hideTabBar?: boolean;
  embedded?: boolean;
}

const OBJECT_PALETTE: Array<{
  type: SceneObjectType;
  label: string;
  desc: string;
  icon: typeof Square;
}> = [
  { type: 'ball_emitter', label: 'Emiter kulek', desc: 'Punkt startu', icon: CircleDot },
  { type: 'ring', label: 'Pierścień', desc: 'Arena z otworem', icon: Disc },
  { type: 'wall', label: 'Ściana', desc: 'Blokada stała', icon: Square },
  { type: 'platform', label: 'Platforma', desc: 'Skośna belka', icon: Minus },
  { type: 'spinner', label: 'Wirnik', desc: 'Obrotowa belka', icon: RotateCw },
  { type: 'spike', label: 'Kolce', desc: 'Niszczą kulki', icon: Triangle },
  { type: 'target', label: 'Cel', desc: 'Punktacja combo', icon: Crosshair },
  { type: 'portal', label: 'Portal', desc: 'Teleportacja A↔B', icon: Waypoints },
  { type: 'math_gate', label: 'Bramka Math', desc: '+, −, ×, ÷', icon: Divide },
  { type: 'shatter_block', label: 'Blok kruchy', desc: 'Rozpada się', icon: Grid },
];

export function LeftPanel({
  activeMode,
  objects,
  selectedObjectId,
  onSelectMode,
  onAddObject,
  onSelectObject,
  onToggleObjectEnabled,
  onDeleteObject,
  forcedTab,
  hideTabBar = false,
  embedded = false,
}: LeftPanelProps) {
  const [internalTab, setInternalTab] = useState<'modes' | 'objects'>('modes');
  const tab = forcedTab ?? internalTab;

  return (
    <aside
      className={
        embedded
          ? 'w-full flex-1 bg-[#14171D] flex flex-col min-h-0'
          : 'w-[264px] shrink-0 bg-[#14171D] border-r border-[#242A36] flex flex-col min-h-0'
      }
    >
      {/* Segmented panel tabs */}
      {!hideTabBar && (
        <div className="p-2.5 border-b border-[#222732] shrink-0">
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#0D0F13] rounded-md" role="tablist" aria-label="Panel lewy">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'modes'}
              onClick={() => setInternalTab('modes')}
              className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                tab === 'modes'
                  ? 'bg-[#222732] text-white'
                  : 'text-[#8C98AC] hover:text-[#D1D7E2]'
              }`}
            >
              Tryby ({GAME_MODES.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'objects'}
              onClick={() => setInternalTab('objects')}
              className={`py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                tab === 'objects'
                  ? 'bg-[#222732] text-white'
                  : 'text-[#8C98AC] hover:text-[#D1D7E2]'
              }`}
            >
              Obiekty ({objects.length})
            </button>
          </div>
        </div>
      )}

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 overscroll-contain">
        {tab === 'modes' ? (
          <div className="space-y-1">
            {GAME_MODES.map((mode) => {
              const isActive = mode.id === activeMode;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSelectMode(mode.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-md transition-colors border ${
                    isActive
                      ? 'bg-[#1D222D] border-[#F97316]/60 text-white'
                      : 'bg-transparent border-transparent text-[#C7CFDC] hover:bg-[#1A1E26] hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold tracking-tight">{mode.name}</span>
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: getLook(mode.look).visual.ballColor }}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-[11px] text-[#8893A7] mt-0.5 leading-snug">{mode.shortDesc}</p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Add objects palette */}
            <div>
              <h3 className="text-[11px] font-semibold tracking-wide text-[#94A0B4] px-1 mb-2">
                Dodaj do sceny
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {OBJECT_PALETTE.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => onAddObject(item.type)}
                      className="flex flex-col items-start gap-1 p-2 rounded-md bg-[#1A1E26] hover:bg-[#222834] border border-[#242A36] hover:border-[#374054] text-left transition-colors"
                    >
                      <div className="flex items-center justify-between w-full text-[#C7CFDC]">
                        <Icon className="w-3.5 h-3.5" />
                        <Plus className="w-3 h-3 text-[#7D889D]" />
                      </div>
                      <span className="text-[11px] font-medium text-[#E6E9EF] truncate w-full">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scene hierarchy list */}
            <div>
              <h3 className="text-[11px] font-semibold tracking-wide text-[#94A0B4] px-1 mb-2">
                Elementy sceny ({objects.length})
              </h3>
              {objects.length === 0 ? (
                <p className="text-xs text-[#7D889D] px-1 py-4 text-center">
                  Brak obiektów. Dodaj element powyżej.
                </p>
              ) : (
                <ul className="space-y-1">
                  {objects.map((obj) => {
                    const isSelected = obj.id === selectedObjectId;
                    const disabled = obj.enabled === false;
                    return (
                      <li
                        key={obj.id}
                        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border transition-colors ${
                          isSelected
                            ? 'bg-[#1F2532] border-[#F97316]/60'
                            : 'bg-transparent border-transparent hover:bg-[#1A1E26]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectObject(obj.id)}
                          className={`flex-1 flex items-center gap-2 min-w-0 text-left text-xs ${
                            disabled ? 'opacity-40 line-through' : 'text-[#D6DCE6]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: obj.color }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{obj.label}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={disabled ? `Pokaż ${obj.label}` : `Ukryj ${obj.label}`}
                          onClick={() => onToggleObjectEnabled(obj.id)}
                          className="p-1 text-[#7D889D] hover:text-white rounded"
                        >
                          {disabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          aria-label={`Usuń ${obj.label}`}
                          onClick={() => onDeleteObject(obj.id)}
                          className="p-1 text-[#7D889D] hover:text-[#EF4444] rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
