import {
  Copy,
  Download,
  FolderOpen,
  Redo2,
  Save,
  Shuffle,
  Undo2,
} from 'lucide-react';

interface TopBarProps {
  projectName: string;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRandomize: () => void;
  onDuplicate: () => void;
  onSave: () => void;
  onLoad: () => void;
  onOpenExport: () => void;
  onRename: (name: string) => void;
}

export function TopBar({
  projectName,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRandomize,
  onDuplicate,
  onSave,
  onLoad,
  onOpenExport,
  onRename,
}: TopBarProps) {
  return (
    <header className="h-[52px] shrink-0 bg-[#14171D] border-b border-[#242A36] px-4 flex items-center justify-between gap-4 select-none">
      {/* Zone 1: Brand wordmark + editable project title */}
      <div className="flex items-center gap-4 min-w-0 shrink-0">
        <span className="text-[15px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          ViralBalls
        </span>
        <span className="text-[#363E4F] hidden sm:inline" aria-hidden="true">/</span>
        <input
          type="text"
          aria-label="Nazwa projektu"
          value={projectName}
          onChange={(e) => onRename(e.target.value)}
          className="hidden sm:block bg-transparent text-xs font-medium text-[#C7CFDC] hover:text-white focus:text-white focus:bg-[#1B1F27] px-2 py-1 rounded border border-transparent focus:border-[#343C4E] focus:outline-none w-44 truncate transition-colors"
        />
      </div>

      {/* Zone 2: Studio actions */}
      <nav aria-label="Narzędzia projektu" className="hidden md:flex items-center gap-1">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Cofnij (Ctrl+Z)"
          aria-label="Cofnij"
          className="h-8 px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] disabled:opacity-35 disabled:hover:bg-transparent flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Cofnij</span>
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Ponów (Ctrl+Shift+Z)"
          aria-label="Ponów"
          className="h-8 px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] disabled:opacity-35 disabled:hover:bg-transparent flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Redo2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Ponów</span>
        </button>
        <div className="w-px h-4 bg-[#262C38] mx-1.5" aria-hidden="true" />
        <button
          type="button"
          onClick={onRandomize}
          aria-label="Losuj seed i paletę"
          className="h-8 px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Shuffle className="w-3.5 h-3.5" />
          <span>Losuj</span>
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          aria-label="Duplikuj scenę"
          className="h-8 px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Duplikuj</span>
        </button>
        <button
          type="button"
          onClick={onSave}
          aria-label="Zapisz projekt"
          className="h-8 px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Zapisz</span>
        </button>
        <button
          type="button"
          onClick={onLoad}
          aria-label="Wczytaj projekt"
          className="h-8 px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Wczytaj</span>
        </button>
      </nav>

      {/* Zone 3: Single primary CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          className="h-8 px-4 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]/60"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Eksportuj MP4</span>
        </button>
      </div>
    </header>
  );
}
