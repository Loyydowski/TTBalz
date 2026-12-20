import { ProjectScene } from './types';

const STORAGE_KEY = 'viralballs_studio_projects_v1';

export interface SavedProjectSummary {
  id: string;
  name: string;
  mode: ProjectScene['mode'];
  updatedAt: number;
  scene: ProjectScene;
}

export function listSavedProjects(): SavedProjectSummary[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as SavedProjectSummary[];
  } catch {
    return [];
  }
}

export function saveProjectToStorage(scene: ProjectScene): SavedProjectSummary[] {
  const existing = listSavedProjects().filter((p) => p.id !== scene.id);
  const entry: SavedProjectSummary = {
    id: scene.id,
    name: scene.name,
    mode: scene.mode,
    updatedAt: Date.now(),
    scene: { ...scene, updatedAt: Date.now() },
  };
  const next = [entry, ...existing].slice(0, 20);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage quota exceeded — ignore gracefully
  }
  return next;
}

export function deleteSavedProject(id: string): SavedProjectSummary[] {
  const next = listSavedProjects().filter((p) => p.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function downloadProjectJson(scene: ProjectScene): void {
  const blob = new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${scene.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'viralballs-project'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readProjectJson(file: File): Promise<ProjectScene> {
  const text = await file.text();
  const parsed = JSON.parse(text) as ProjectScene;
  if (!parsed || !parsed.mode || !parsed.physics || !parsed.visual || !Array.isArray(parsed.objects)) {
    throw new Error('Nieprawidłowy format pliku projektu ViralBalls.');
  }
  return {
    ...parsed,
    id: `scene-loaded-${Date.now()}`,
    updatedAt: Date.now(),
  };
}
