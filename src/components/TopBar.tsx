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
    <header className="min-h-[52px] shrink-0 bg-[#14171D] border-b border-[#242A36] px-3 sm:px-4 safe-top flex items-center justify-between gap-2 sm:gap-4 select-none">
      {/* Zone 1: Brand wordmark + editable project title */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <span className="text-[15px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          ViralBalls
        </span>
        <span className="text-[#363E4F] hidden sm:inline" aria-hidden="true">/</span>
        <input
          type="text"
          aria-label="Nazwa projektu"
          value={projectName}
          onChange={(e) => onRename(e.target.value)}
          className="hidden sm:block bg-transparent text-xs font-medium text-[#C7CFDC] hover:text-white focus:text-white focus:bg-[#1B1F27] px-2 py-1 rounded border border-transparent focus:border-[#343C4E] focus:outline-none w-36 md:w-44 truncate transition-colors"
        />
      </div>

      {/* Zone 2: Studio actions (icons on tablet/mobile, full labels on desktop) */}
      <nav aria-label="Narzędzia projektu" className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Cofnij (Ctrl+Z)"
          aria-label="Cofnij"
          className="h-9 w-9 lg:w-auto lg:px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] disabled:opacity-35 disabled:hover:bg-transparent flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Undo2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          <span className="hidden xl:inline">Cofnij</span>
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Ponów (Ctrl+Shift+Z)"
          aria-label="Ponów"
          className="h-9 w-9 lg:w-auto lg:px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] disabled:opacity-35 disabled:hover:bg-transparent flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Redo2 className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          <span className="hidden xl:inline">Ponów</span>
        </button>
        <div className="hidden md:block w-px h-4 bg-[#262C38] mx-1" aria-hidden="true" />
        <button
          type="button"
          onClick={onRandomize}
          aria-label="Losuj seed i paletę"
          className="h-9 w-9 md:w-auto md:px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Shuffle className="w-4 h-4 md:w-3.5 md:h-3.5" />
          <span className="hidden md:inline">Losuj</span>
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          aria-label="Duplikuj scenę"
          className="hidden sm:flex h-9 w-9 lg:w-auto lg:px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Copy className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
          <span className="hidden lg:inline">Duplikuj</span>
        </button>
        <button
          type="button"
          onClick={onSave}
          aria-label="Zapisz projekt"
          className="h-9 w-9 md:w-auto md:px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Save className="w-4 h-4 md:w-3.5 md:h-3.5" />
          <span className="hidden md:inline">Zapisz</span>
        </button>
        <button
          type="button"
          onClick={onLoad}
          aria-label="Wczytaj projekt"
          className="h-9 w-9 md:w-auto md:px-2.5 rounded-md text-xs text-[#C7CFDC] hover:text-white hover:bg-[#1F242F] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <FolderOpen className="w-4 h-4 md:w-3.5 md:h-3.5" />
          <span className="hidden md:inline">Wczytaj</span>
        </button>
      </nav>

      {/* Zone 3: Single primary CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          className="h-9 px-3 sm:px-4 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]/60"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Eksportuj MP4</span>
          <span className="sm:hidden">MP4</span>
        </button>
      </div>
    </header>
  );
}
