import { Download, FolderOpen, Trash2, Upload, X } from 'lucide-react';
import { ChangeEvent } from 'react';
import { SavedProjectSummary } from '../engine/storage';

interface ProjectsModalProps {
  open: boolean;
  projects: SavedProjectSummary[];
  onClose: () => void;
  onLoadProject: (summary: SavedProjectSummary) => void;
  onDeleteProject: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
}

export function ProjectsModal({
  open,
  projects,
  onClose,
  onLoadProject,
  onDeleteProject,
  onExportJson,
  onImportJson,
}: ProjectsModalProps) {
  if (!open) return null;

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onImportJson(file);
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-lg bg-[#14171D] border border-[#2A303D] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#242A36]">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#F97316]" />
            <h2 id="projects-modal-title" className="text-sm font-semibold text-white">
              Zapisane projekty
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="p-1 rounded text-[#8C98AC] hover:text-white hover:bg-[#222732]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportJson}
              className="flex-1 h-9 px-3 rounded-md bg-[#1B1F27] hover:bg-[#252B37] border border-[#2A303D] text-xs font-medium text-[#E6E9EF] flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Eksportuj JSON</span>
            </button>
            <label className="flex-1 h-9 px-3 rounded-md bg-[#1B1F27] hover:bg-[#252B37] border border-[#2A303D] text-xs font-medium text-[#E6E9EF] flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              <span>Importuj JSON</span>
              <input type="file" accept="application/json" onChange={handleFile} className="hidden" />
            </label>
          </div>

          {projects.length === 0 ? (
            <p className="text-xs text-[#8C98AC] text-center py-8">
              Brak zapisanych projektów lokalnie. Użyj przycisku „Zapisz” na górnym pasku.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {projects.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-md bg-[#1B1F27] border border-[#262C38]"
                >
                  <button
                    type="button"
                    onClick={() => onLoadProject(p)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="text-xs font-medium text-white truncate">{p.name}</div>
                    <div className="text-[11px] text-[#8C98AC] font-mono tabular-nums mt-0.5">
                      {p.mode} · {new Date(p.updatedAt).toLocaleString('pl-PL')}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteProject(p.id)}
                    aria-label={`Usuń projekt ${p.name}`}
                    className="p-1.5 text-[#8C98AC] hover:text-[#EF4444] rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
