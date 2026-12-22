import { ChevronDown, Layers, Palette, Sliders, Sparkles, Volume2, Box } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import { LeftPanel } from './components/LeftPanel';
import { ProjectsModal } from './components/ProjectsModal';
import { RightPanel } from './components/RightPanel';
import { TimelineBar } from './components/TimelineBar';
import { TopBar } from './components/TopBar';
import { ViewportCanvas } from './components/ViewportCanvas';
import { StudioAudioEngine } from './engine/audio';
import { createHistory, pushHistory, redoHistory, undoHistory } from './engine/history';
import {
  createProjectForMode,
  createTemplateObject,
  normalizeProject,
} from './engine/presets';
import { getLook, LOOKS, lookVisual } from './engine/looks';
import { renderSimulationFrame } from './engine/renderer';
import { createInitialSimulation, stepSimulation } from './engine/simulation';
import {
  deleteSavedProject,
  downloadProjectJson,
  listSavedProjects,
  readProjectJson,
  SavedProjectSummary,
  saveProjectToStorage,
} from './engine/storage';
import {
  AudioCategory,
  AudioConfig,
  ExportConfig,
  GameModeId,
  LookId,
  PhysicsConfig,
  ProjectScene,
  SceneObject,
  SceneObjectType,
  SimulationState,
  VisualConfig,
} from './engine/types';

function cloneScene(scene: ProjectScene): ProjectScene {
  return {
    ...scene,
    physics: { ...scene.physics },
    visual: { ...scene.visual, ballPalette: [...scene.visual.ballPalette] },
    audio: {
      ...scene.audio,
      categories: Object.fromEntries(
        Object.entries(scene.audio.categories).map(([k, v]) => [k, { ...v }])
      ) as AudioConfig['categories'],
    },
    exportConfig: { ...scene.exportConfig },
    objects: scene.objects.map((o) => ({ ...o })),
  };
}

export default function App() {
  const [history, setHistory] = useState(() => createHistory(createProjectForMode('classic', 42079)));
  const scene = history.present;

  const [isPlaying, setIsPlaying] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [showSafeGuides, setShowSafeGuides] = useState(false);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<
    null | 'modes' | 'objects' | 'physics' | 'visual' | 'audio' | 'object'
  >(null);
  const [savedProjects, setSavedProjects] = useState<SavedProjectSummary[]>(() => listSavedProjects());
  const [toast, setToast] = useState<string | null>(null);

  // Throttled HUD metrics (updated ~10Hz instead of 60Hz to keep React ultra-fast)
  const [hud, setHud] = useState({ frame: 0, activeBalls: 1, collisions: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<StudioAudioEngine | null>(null);
  if (!audioRef.current) audioRef.current = new StudioAudioEngine();

  const simRef = useRef<SimulationState>(createInitialSimulation(scene));
  const sceneRef = useRef<ProjectScene>(scene);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const editModeRef = useRef<boolean>(editMode);
  const selectedIdRef = useRef<string | null>(selectedObjectId);
  const safeGuidesRef = useRef<boolean>(showSafeGuides);
  const exportOpenRef = useRef<boolean>(exportOpen);

  sceneRef.current = scene;
  isPlayingRef.current = isPlaying;
  editModeRef.current = editMode;
  selectedIdRef.current = selectedObjectId;
  safeGuidesRef.current = showSafeGuides;
  exportOpenRef.current = exportOpen;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const drawCurrent = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderSimulationFrame(ctx, simRef.current, sceneRef.current, {
      selectedObjectId: selectedIdRef.current,
      editMode: editModeRef.current,
      showSafeGuides: safeGuidesRef.current,
    });
  }, []);

  const resetSimulation = useCallback(
    (nextScene?: ProjectScene) => {
      const target = nextScene ?? sceneRef.current;
      simRef.current = createInitialSimulation(target);
      setHud({
        frame: 0,
        activeBalls: simRef.current.stats.activeBalls,
        collisions: 0,
      });
      drawCurrent();
    },
    [drawCurrent]
  );

  // Main fixed-timestep simulation loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    let hudTimer = 0;

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const curScene = sceneRef.current;
      const fixedDt = 1 / curScene.exportConfig.fps;
      const maxFrames = curScene.exportConfig.durationSec * curScene.exportConfig.fps;

      if (isPlayingRef.current && !editModeRef.current && !exportOpenRef.current) {
        accumulator += rawDt;
        let stepped = false;
        let steps = 0;
        while (accumulator >= fixedDt && steps < 4) {
          if (simRef.current.frame >= maxFrames) {
            // Loop seamlessly during live preview
            simRef.current = createInitialSimulation(curScene);
          } else {
            stepSimulation(simRef.current, curScene, fixedDt);
            if (curScene.audio.enabled && simRef.current.pendingEvents.length > 0) {
              audioRef.current?.playEvents(simRef.current.pendingEvents, curScene.audio);
            }
          }
          accumulator -= fixedDt;
          stepped = true;
          steps++;
        }
        if (stepped) drawCurrent();
      }

      hudTimer += rawDt;
      if (hudTimer >= 0.08 && isPlayingRef.current && !editModeRef.current && !exportOpenRef.current) {
        hudTimer = 0;
        const s = simRef.current;
        setHud((prev) =>
          prev.frame === s.frame &&
          prev.activeBalls === s.stats.activeBalls &&
          prev.collisions === s.stats.totalCollisions
            ? prev
            : {
                frame: s.frame,
                activeBalls: s.stats.activeBalls,
                collisions: s.stats.totalCollisions,
              }
        );
      }

      rafId = requestAnimationFrame(tick);
    };

    drawCurrent();
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [drawCurrent]);

  // Rules, objects and clip length decide the whole run, so a change starts it again.
  const runKey = JSON.stringify([scene.mode, scene.physics, scene.arena, scene.objects, scene.exportConfig.durationSec]);
  const lastRunKey = useRef(runKey);
  useLayoutEffect(() => {
    if (lastRunKey.current === runKey) return;
    lastRunKey.current = runKey;
    resetSimulation(sceneRef.current);
  }, [runKey, resetSimulation]);

  // Redraw immediately when paused and scene, edit mode, selection, or safe guides change
  useEffect(() => {
    drawCurrent();
  }, [scene, editMode, selectedObjectId, showSafeGuides, drawCurrent]);

  // Browsers keep sound off until the first click or key press.
  useEffect(() => {
    const unlock = () => {
      const { instrument, scale } = sceneRef.current.audio;
      audioRef.current?.ensureContext();
      audioRef.current?.warmUp(instrument, scale);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Keyboard shortcuts (Space = Play/Pause, Ctrl+Z/Shift+Z = Undo/Redo, Delete = remove selected object)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isTyping) return;

      if (e.code === 'Space') {
        e.preventDefault();
        audioRef.current?.ensureContext();
        setIsPlaying((p) => !p);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          setHistory((h) => redoHistory(h));
        } else {
          setHistory((h) => undoHistory(h));
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIdRef.current && editModeRef.current) {
        e.preventDefault();
        const id = selectedIdRef.current;
        setHistory((h) => {
          const next = cloneScene(h.present);
          next.objects = next.objects.filter((o) => o.id !== id);
          return pushHistory(h, next);
        });
        setSelectedObjectId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Re-sync live sim when switching mode or undo/redo
  const commitScene = useCallback(
    (updater: (draft: ProjectScene) => void, resetSim = false) => {
      setHistory((h) => {
        const next = cloneScene(h.present);
        updater(next);
        next.updatedAt = Date.now();
        if (resetSim) simRef.current = createInitialSimulation(next);
        return pushHistory(h, next);
      });
    },
    []
  );

  const handleSelectMode = (modeId: GameModeId) => {
    const next = createProjectForMode(modeId, scene.physics.seed);
    setHistory((h) => pushHistory(h, next));
    setSelectedObjectId(null);
    setEditMode(false);
    resetSimulation(next);
    if (window.innerWidth < 1024) {
      setMobilePanel(null);
    }
    showToast(`Tryb: ${next.name.replace('ViralBalls - ', '')}`);
  };

  const handleUpdatePhysics = (patch: Partial<PhysicsConfig>) => {
    const needsReset =
      patch.seed !== undefined ||
      patch.numberOfBalls !== undefined ||
      patch.ballSize !== undefined ||
      patch.ballSpeed !== undefined;
    commitScene((draft) => {
      Object.assign(draft.physics, patch);
    }, needsReset);
  };

  const handleUpdateVisual = (patch: Partial<VisualConfig>) => {
    commitScene((draft) => {
      Object.assign(draft.visual, patch);
    }, false);
  };

  const handleApplyVisualPreset = (styleId: LookId) => {
    commitScene((draft) => {
      draft.visual = { ...draft.visual, ...lookVisual(styleId) };
    }, false);
    showToast(`Styl: ${getLook(styleId).name}`);
  };

  const handleUpdateAudio = (patch: Partial<AudioConfig>) => {
    setHistory((h) => {
      const next = cloneScene(h.present);
      next.audio = { ...next.audio, ...patch };
      audioRef.current?.applyConfig(next.audio);
      if (patch.enabled === false || patch.bgmEnabled === false) {
        audioRef.current?.stopBgm();
      } else if (isPlayingRef.current && next.audio.enabled && next.audio.bgmEnabled) {
        audioRef.current?.startBgm(next.audio);
      }
      return { ...h, present: next };
    });
  };

  const handleUpdateAudioCategory = (
    category: AudioCategory,
    patch: { enabled?: boolean; volume?: number }
  ) => {
    setHistory((h) => {
      const next = cloneScene(h.present);
      next.audio.categories[category] = {
        ...next.audio.categories[category],
        ...patch,
      };
      return { ...h, present: next };
    });
  };

  const handleUploadBgm = async (file: File) => {
    try {
      const name = await audioRef.current!.loadBgm(file);
      handleUpdateAudio({ bgmName: name, bgmEnabled: true });
      if (isPlaying) audioRef.current?.startBgm({ ...scene.audio, bgmName: name, bgmEnabled: true });
      showToast(`Dodano muzykę: ${name}`);
    } catch {
      showToast('Nie udało się wczytać pliku audio.');
    }
  };

  const handleAddObject = (type: SceneObjectType) => {
    const newObj = createTemplateObject(type, scene.objects);
    commitScene((draft) => {
      draft.objects.push(newObj);
    }, false);
    setSelectedObjectId(newObj.id);
    setEditMode(true);
    setIsPlaying(false);
    showToast(`Dodano: ${newObj.label}`);
  };

  const handleUpdateObject = (id: string, patch: Partial<SceneObject>) => {
    commitScene((draft) => {
      const obj = draft.objects.find((o) => o.id === id);
      if (obj) Object.assign(obj, patch);
    }, false);
  };

  const handleMoveObject = (id: string, x: number, y: number, commit: boolean) => {
    if (!commit) {
      const so = simRef.current.objects.find((o) => o.id === id);
      if (so) {
        so.x = x;
        so.y = y;
      }
      drawCurrent();
      return;
    }
    commitScene((draft) => {
      const obj = draft.objects.find((o) => o.id === id);
      if (obj) {
        obj.x = Math.round(x);
        obj.y = Math.round(y);
      }
    }, false);
  };

  const handleDeleteObject = (id: string) => {
    commitScene((draft) => {
      draft.objects = draft.objects.filter((o) => o.id !== id);
    }, false);
    if (selectedObjectId === id) setSelectedObjectId(null);
  };

  const handleToggleObjectEnabled = (id: string) => {
    commitScene((draft) => {
      const obj = draft.objects.find((o) => o.id === id);
      if (obj) obj.enabled = obj.enabled === false ? true : false;
    }, false);
  };

  const handleRandomize = () => {
    const newSeed = Math.floor(Math.random() * 900000) + 1000;
    const styleId = LOOKS[newSeed % LOOKS.length].id;
    commitScene((draft) => {
      draft.physics.seed = newSeed;
      draft.visual = { ...draft.visual, ...lookVisual(styleId) };
    }, true);
    showToast(`Nowy seed: ${newSeed}`);
  };

  const handleDuplicate = () => {
    const copy = cloneScene(scene);
    copy.id = `scene-${copy.mode}-${Date.now()}`;
    copy.name = `${scene.name} (kopia)`;
    const nextList = saveProjectToStorage(copy);
    setSavedProjects(nextList);
    setHistory((h) => pushHistory(h, copy));
    showToast('Zduplikowano scenę i zapisano kopię.');
  };

  const handleSave = () => {
    const nextList = saveProjectToStorage(scene);
    setSavedProjects(nextList);
    showToast('Zapisano projekt lokalnie.');
  };

  const handleLoadSaved = (summary: SavedProjectSummary) => {
    const loaded = normalizeProject(summary.scene);
    setHistory((h) => pushHistory(h, loaded));
    setSelectedObjectId(null);
    resetSimulation(loaded);
    setProjectsOpen(false);
    showToast(`Wczytano: ${loaded.name}`);
  };

  const handleImportJson = async (file: File) => {
    try {
      const loaded = normalizeProject(await readProjectJson(file));
      setHistory((h) => pushHistory(h, loaded));
      setSelectedObjectId(null);
      resetSimulation(loaded);
      setProjectsOpen(false);
      showToast(`Zaimportowano: ${loaded.name}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Błąd importu JSON.');
    }
  };

  const handleTogglePlay = () => {
    audioRef.current?.ensureContext();
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        setEditMode(false);
        if (scene.audio.enabled && scene.audio.bgmEnabled) {
          audioRef.current?.startBgm(scene.audio);
        }
      } else {
        audioRef.current?.stopBgm();
      }
      return next;
    });
  };

  const handleSeekFrame = (targetFrame: number) => {
    const clamped = Math.max(0, Math.min(scene.exportConfig.durationSec * scene.exportConfig.fps, targetFrame));
    const fixedDt = 1 / scene.exportConfig.fps;
    if (clamped < simRef.current.frame) {
      simRef.current = createInitialSimulation(scene);
    }
    const maxJump = 3600;
    let steps = 0;
    while (simRef.current.frame < clamped && steps < maxJump) {
      stepSimulation(simRef.current, scene, fixedDt);
      steps++;
    }
    setHud({
      frame: simRef.current.frame,
      activeBalls: simRef.current.stats.activeBalls,
      collisions: simRef.current.stats.totalCollisions,
    });
    drawCurrent();
  };

  const handleStep = (delta: number) => {
    setIsPlaying(false);
    audioRef.current?.stopBgm();
    handleSeekFrame(simRef.current.frame + delta);
  };

  const handleOpenExport = () => {
    setIsPlaying(false);
    audioRef.current?.stopBgm();
    setExportOpen(true);
  };

  const selectedObject = scene.objects.find((o) => o.id === selectedObjectId) ?? null;

  const mobileTabs = [
    { id: 'modes', label: 'Tryby', icon: Sparkles },
    { id: 'objects', label: 'Obiekty', icon: Layers },
    { id: 'physics', label: 'Fizyka', icon: Sliders },
    { id: 'visual', label: 'Wygląd', icon: Palette },
    { id: 'audio', label: 'Audio', icon: Volume2 },
    { id: 'object', label: 'Obiekt', icon: Box },
  ] as const;

  const activeMobileLabel = mobileTabs.find((t) => t.id === mobilePanel)?.label ?? '';

  return (
    <div
      className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#0D0F13] text-[#E6E9EF]"
      data-mode={scene.mode}
      data-playing={isPlaying ? 'true' : 'false'}
    >
      <TopBar
        projectName={scene.name}
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={() => {
          setHistory((h) => {
            const next = undoHistory(h);
            resetSimulation(next.present);
            return next;
          });
        }}
        onRedo={() => {
          setHistory((h) => {
            const next = redoHistory(h);
            resetSimulation(next.present);
            return next;
          });
        }}
        onRandomize={handleRandomize}
        onDuplicate={handleDuplicate}
        onSave={handleSave}
        onLoad={() => {
          setSavedProjects(listSavedProjects());
          setProjectsOpen(true);
        }}
        onOpenExport={handleOpenExport}
        onRename={(name) => {
          setHistory((h) => ({ ...h, present: { ...h.present, name } }));
        }}
      />

      {/* Main 3-column workstation body (desktop) / canvas + collapsible drawer (tablet & mobile) */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div className="hidden lg:flex min-h-0 shrink-0">
          <LeftPanel
            activeMode={scene.mode}
            objects={scene.objects}
            selectedObjectId={selectedObjectId}
            onSelectMode={handleSelectMode}
            onAddObject={handleAddObject}
            onSelectObject={(id) => {
              setSelectedObjectId(id);
              if (id) setEditMode(true);
            }}
            onToggleObjectEnabled={handleToggleObjectEnabled}
            onDeleteObject={handleDeleteObject}
          />
        </div>

        <ViewportCanvas
          canvasRef={canvasRef}
          editMode={editMode}
          showSafeGuides={showSafeGuides}
          showGrid={scene.visual.showGrid}
          objects={scene.objects}
          selectedObjectId={selectedObjectId}
          seed={scene.physics.seed}
          activeBalls={hud.activeBalls}
          collisions={hud.collisions}
          onToggleEditMode={(edit) => {
            setEditMode(edit);
            if (edit) setIsPlaying(false);
          }}
          onToggleSafeGuides={() => setShowSafeGuides((v) => !v)}
          onToggleGrid={() => handleUpdateVisual({ showGrid: !scene.visual.showGrid })}
          onSelectObject={setSelectedObjectId}
          onMoveObject={handleMoveObject}
        />

        <div className="hidden lg:flex min-h-0 shrink-0">
          <RightPanel
            scene={scene}
            selectedObject={selectedObject}
            onUpdatePhysics={handleUpdatePhysics}
            onUpdateVisual={handleUpdateVisual}
            onUpdateAudio={handleUpdateAudio}
            onUpdateAudioCategory={handleUpdateAudioCategory}
            onPreviewAudioCategory={(cat) => audioRef.current?.previewCategory(cat, scene.audio)}
            onUploadBgm={handleUploadBgm}
            onClearBgm={() => {
              audioRef.current?.clearBgm();
              handleUpdateAudio({ bgmName: null, bgmEnabled: false });
            }}
            onApplyVisualPreset={handleApplyVisualPreset}
            onUpdateObject={handleUpdateObject}
            onDeleteObject={handleDeleteObject}
            onRandomizeSeed={() => handleUpdatePhysics({ seed: Math.floor(Math.random() * 900000) + 1000 })}
          />
        </div>
      </div>

      {/* Collapsible bottom drawer for tablet & mobile */}
      {mobilePanel !== null && (
        <section
          aria-label={activeMobileLabel}
          className="lg:hidden shrink-0 h-[38dvh] max-h-[380px] min-h-[200px] border-t border-[#2A3140] bg-[#14171D] flex flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#222732] bg-[#101318] shrink-0">
            <span className="text-xs font-semibold text-white">{activeMobileLabel}</span>
            <button
              type="button"
              onClick={() => setMobilePanel(null)}
              aria-label="Zwiń panel"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#9BA6B8] hover:text-white hover:bg-[#1C212B]"
            >
              <span>Zwiń</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
          {mobilePanel === 'modes' || mobilePanel === 'objects' ? (
            <LeftPanel
              embedded
              hideTabBar
              forcedTab={mobilePanel}
              activeMode={scene.mode}
              objects={scene.objects}
              selectedObjectId={selectedObjectId}
              onSelectMode={handleSelectMode}
              onAddObject={handleAddObject}
              onSelectObject={(id) => {
                setSelectedObjectId(id);
                if (id) {
                  setEditMode(true);
                  setMobilePanel('object');
                }
              }}
              onToggleObjectEnabled={handleToggleObjectEnabled}
              onDeleteObject={handleDeleteObject}
            />
          ) : (
            <RightPanel
              embedded
              hideTabBar
              forcedTab={mobilePanel}
              scene={scene}
              selectedObject={selectedObject}
              onUpdatePhysics={handleUpdatePhysics}
              onUpdateVisual={handleUpdateVisual}
              onUpdateAudio={handleUpdateAudio}
              onUpdateAudioCategory={handleUpdateAudioCategory}
              onPreviewAudioCategory={(cat) => audioRef.current?.previewCategory(cat, scene.audio)}
              onUploadBgm={handleUploadBgm}
              onClearBgm={() => {
                audioRef.current?.clearBgm();
                handleUpdateAudio({ bgmName: null, bgmEnabled: false });
              }}
              onApplyVisualPreset={handleApplyVisualPreset}
              onUpdateObject={handleUpdateObject}
              onDeleteObject={handleDeleteObject}
              onRandomizeSeed={() => handleUpdatePhysics({ seed: Math.floor(Math.random() * 900000) + 1000 })}
            />
          )}
        </section>
      )}

      {/* Tablet & mobile touch tab dock right above TimelineBar */}
      <nav
        aria-label="Panele narzędzi"
        className="lg:hidden shrink-0 grid grid-cols-6 gap-1 px-1.5 py-1 bg-[#101318] border-t border-[#242A36]"
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = mobilePanel === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => setMobilePanel((cur) => (cur === item.id ? null : item.id))}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-md transition-colors ${
                active
                  ? 'bg-[#222836] text-[#F97316]'
                  : 'text-[#8C98AC] hover:text-white active:bg-[#191D26]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      <TimelineBar
        isPlaying={isPlaying}
        currentFrame={hud.frame}
        exportConfig={scene.exportConfig}
        audioEnabled={scene.audio.enabled}
        onTogglePlay={handleTogglePlay}
        onReset={() => resetSimulation()}
        onStep={handleStep}
        onSeekFrame={handleSeekFrame}
        onChangeDuration={(sec) => {
          commitScene((draft) => {
            draft.exportConfig.durationSec = sec;
          }, false);
        }}
        onToggleAudio={() => handleUpdateAudio({ enabled: !scene.audio.enabled })}
        onOpenExport={handleOpenExport}
      />

      <ExportModal
        open={exportOpen}
        scene={scene}
        audioEngine={audioRef.current}
        onUpdateExportConfig={(patch: Partial<ExportConfig>) => {
          setHistory((h) => ({
            ...h,
            present: { ...h.present, exportConfig: { ...h.present.exportConfig, ...patch } },
          }));
        }}
        onClose={() => setExportOpen(false)}
      />

      <ProjectsModal
        open={projectsOpen}
        projects={savedProjects}
        onClose={() => setProjectsOpen(false)}
        onLoadProject={handleLoadSaved}
        onDeleteProject={(id) => setSavedProjects(deleteSavedProject(id))}
        onExportJson={() => downloadProjectJson(scene)}
        onImportJson={handleImportJson}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-28 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-md bg-[#1F2532] border border-[#323A4D] text-xs font-medium text-white shadow-xl pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
