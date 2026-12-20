import { Play, Trash2, Upload, Volume2, VolumeX } from 'lucide-react';
import { ChangeEvent, useEffect, useState } from 'react';
import { AUDIO_CATEGORY_LABELS } from '../engine/audio';
import { VISUAL_PRESETS } from '../engine/presets';
import {
  AudioCategory,
  AudioConfig,
  BackgroundStyleId,
  MathOperation,
  PhysicsConfig,
  ProjectScene,
  SceneObject,
  VisualConfig,
  VisualStyleId,
} from '../engine/types';
import { PanelSection, StudioSlider, StudioToggle } from './ControlPrimitives';

interface RightPanelProps {
  scene: ProjectScene;
  selectedObject: SceneObject | null;
  onUpdatePhysics: (patch: Partial<PhysicsConfig>) => void;
  onUpdateVisual: (patch: Partial<VisualConfig>) => void;
  onUpdateAudio: (patch: Partial<AudioConfig>) => void;
  onUpdateAudioCategory: (category: AudioCategory, patch: { enabled?: boolean; volume?: number }) => void;
  onPreviewAudioCategory: (category: AudioCategory) => void;
  onUploadBgm: (file: File) => void;
  onClearBgm: () => void;
  onApplyVisualPreset: (styleId: VisualStyleId) => void;
  onUpdateObject: (id: string, patch: Partial<SceneObject>) => void;
  onDeleteObject: (id: string) => void;
  onRandomizeSeed: () => void;
  forcedTab?: 'physics' | 'visual' | 'audio' | 'object';
  hideTabBar?: boolean;
  embedded?: boolean;
}

export function RightPanel({
  scene,
  selectedObject,
  onUpdatePhysics,
  onUpdateVisual,
  onUpdateAudio,
  onUpdateAudioCategory,
  onPreviewAudioCategory,
  onUploadBgm,
  onClearBgm,
  onApplyVisualPreset,
  onUpdateObject,
  onDeleteObject,
  onRandomizeSeed,
  forcedTab,
  hideTabBar = false,
  embedded = false,
}: RightPanelProps) {
  const [internalTab, setInternalTab] = useState<'physics' | 'visual' | 'audio' | 'object'>('physics');
  const tab = forcedTab ?? internalTab;

  // Auto-switch to Object inspector when an object is selected on canvas
  useEffect(() => {
    if (selectedObject && !forcedTab) setInternalTab('object');
  }, [selectedObject?.id, forcedTab]);

  const handleBgmChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadBgm(file);
    e.target.value = '';
  };

  return (
    <aside
      className={
        embedded
          ? 'w-full flex-1 bg-[#14171D] flex flex-col min-h-0'
          : 'w-[296px] shrink-0 bg-[#14171D] border-l border-[#242A36] flex flex-col min-h-0'
      }
    >
      {/* Tabs */}
      {!hideTabBar && (
        <div className="p-2.5 border-b border-[#222732] shrink-0">
          <div className="grid grid-cols-4 gap-0.5 p-0.5 bg-[#0D0F13] rounded-md" role="tablist" aria-label="Inspektor">
            {(
              [
                ['physics', 'Fizyka'],
                ['visual', 'Wygląd'],
                ['audio', 'Audio'],
                ['object', 'Obiekt'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setInternalTab(id)}
                className={`py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  tab === id ? 'bg-[#222732] text-white' : 'text-[#8C98AC] hover:text-[#D1D7E2]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-3.5 py-1 overscroll-contain">
        {tab === 'physics' && (
          <>
            <PanelSection
              title="Determinizm i ziarno (Seed)"
              action={
                <button
                  type="button"
                  onClick={onRandomizeSeed}
                  className="text-[11px] text-[#F97316] hover:text-[#FB923C] font-medium"
                >
                  Nowy seed
                </button>
              }
            >
              <div className="flex items-center gap-2">
                <label htmlFor="seed-input" className="text-xs text-[#C7CFDC] shrink-0">
                  Seed
                </label>
                <input
                  id="seed-input"
                  type="number"
                  value={scene.physics.seed}
                  onChange={(e) => onUpdatePhysics({ seed: Math.max(1, parseInt(e.target.value || '1', 10)) })}
                  className="flex-1 bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-1 font-mono text-xs text-white tabular-nums focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <StudioToggle
                label="Tryb deterministyczny"
                checked={scene.physics.deterministic}
                onChange={(v) => onUpdatePhysics({ deterministic: v })}
              />
            </PanelSection>

            <PanelSection title="Parametry kulek">
              <StudioSlider
                label="Rozmiar kulki"
                value={scene.physics.ballSize}
                min={8}
                max={64}
                step={1}
                unit=" px"
                onChange={(v) => onUpdatePhysics({ ballSize: v })}
              />
              <StudioSlider
                label="Prędkość początkowa"
                value={scene.physics.ballSpeed}
                min={100}
                max={1500}
                step={10}
                unit=" px/s"
                onChange={(v) => onUpdatePhysics({ ballSpeed: v })}
              />
              <StudioSlider
                label="Liczba kulek"
                value={scene.physics.numberOfBalls}
                min={1}
                max={80}
                step={1}
                onChange={(v) => onUpdatePhysics({ numberOfBalls: v })}
              />
              <StudioSlider
                label="Masa kulki"
                value={scene.physics.ballMass}
                min={0.2}
                max={5}
                step={0.1}
                onChange={(v) => onUpdatePhysics({ ballMass: v })}
              />
              <StudioSlider
                label="Przyspieszenie"
                value={scene.physics.ballAcceleration}
                min={0}
                max={0.35}
                step={0.01}
                onChange={(v) => onUpdatePhysics({ ballAcceleration: v })}
              />
              <StudioSlider
                label="Częstotliwość spawnu"
                value={scene.physics.spawnRate}
                min={0}
                max={14}
                step={0.5}
                unit=" /s"
                onChange={(v) => onUpdatePhysics({ spawnRate: v })}
              />
              <StudioSlider
                label="Limit kulek"
                value={scene.physics.maxBalls}
                min={20}
                max={600}
                step={10}
                onChange={(v) => onUpdatePhysics({ maxBalls: v })}
              />
            </PanelSection>

            <PanelSection title="Środowisko i kolizje">
              <StudioSlider
                label="Grawitacja"
                value={scene.physics.gravity}
                min={-1200}
                max={2000}
                step={20}
                unit=" px/s²"
                onChange={(v) => onUpdatePhysics({ gravity: v })}
              />
              <StudioSlider
                label="Siła odbicia"
                value={scene.physics.bounceForce}
                min={0.5}
                max={1.3}
                step={0.01}
                onChange={(v) => onUpdatePhysics({ bounceForce: v })}
              />
              <StudioSlider
                label="Elastyczność"
                value={scene.physics.elasticity}
                min={0.3}
                max={1.15}
                step={0.01}
                onChange={(v) => onUpdatePhysics({ elasticity: v })}
              />
              <StudioSlider
                label="Tarcie"
                value={scene.physics.friction}
                min={0}
                max={0.25}
                step={0.005}
                onChange={(v) => onUpdatePhysics({ friction: v })}
              />
              <StudioSlider
                label="Czułość kolizji"
                value={scene.physics.collisionSensitivity}
                min={0.7}
                max={1.3}
                step={0.02}
                onChange={(v) => onUpdatePhysics({ collisionSensitivity: v })}
              />
              <StudioSlider
                label="Gęstość obiektów"
                value={scene.physics.objectDensity}
                min={0.5}
                max={2}
                step={0.05}
                onChange={(v) => onUpdatePhysics({ objectDensity: v })}
              />
              <StudioSlider
                label="Prędkość symulacji"
                value={scene.physics.simulationSpeed}
                min={0.25}
                max={2.2}
                step={0.05}
                unit="×"
                onChange={(v) => onUpdatePhysics({ simulationSpeed: v })}
              />
            </PanelSection>

            {(scene.mode === 'grow' ||
              scene.mode === 'multiply' ||
              scene.mode === 'portal' ||
              scene.mode === 'accumulation') && (
              <PanelSection title="Ustawienia trybu">
                {scene.mode === 'accumulation' && (
                  <StudioSlider
                    label="Czas do zamrożenia"
                    value={scene.physics.freezeTimeSec}
                    min={1}
                    max={8}
                    step={0.2}
                    unit=" s"
                    onChange={(v) => onUpdatePhysics({ freezeTimeSec: v })}
                  />
                )}
                {scene.mode === 'grow' && (
                  <>
                    <StudioSlider
                      label="Przyrost na odbicie"
                      value={scene.physics.growRate}
                      min={0.5}
                      max={10}
                      step={0.2}
                      unit=" px"
                      onChange={(v) => onUpdatePhysics({ growRate: v })}
                    />
                    <StudioSlider
                      label="Maks. promień"
                      value={scene.physics.maxBallRadius}
                      min={60}
                      max={340}
                      step={5}
                      unit=" px"
                      onChange={(v) => onUpdatePhysics({ maxBallRadius: v })}
                    />
                  </>
                )}
                {scene.mode === 'multiply' && (
                  <StudioSlider
                    label="Mnożnik podziału"
                    value={scene.physics.multiplyFactor}
                    min={2}
                    max={5}
                    step={1}
                    unit="×"
                    onChange={(v) => onUpdatePhysics({ multiplyFactor: v })}
                  />
                )}
                {scene.mode === 'portal' && (
                  <StudioSlider
                    label="Przyspieszenie w portalu"
                    value={scene.physics.portalBoost}
                    min={0.8}
                    max={1.5}
                    step={0.02}
                    unit="×"
                    onChange={(v) => onUpdatePhysics({ portalBoost: v })}
                  />
                )}
              </PanelSection>
            )}
          </>
        )}

        {tab === 'visual' && (
          <>
            <PanelSection title="Presety graficzne">
              <div className="grid grid-cols-1 gap-1.5">
                {(Object.keys(VISUAL_PRESETS) as VisualStyleId[]).map((id) => {
                  const preset = VISUAL_PRESETS[id];
                  const active = scene.visual.style === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onApplyVisualPreset(id)}
                      className={`flex items-center justify-between px-2.5 py-2 rounded-md border text-left transition-colors ${
                        active
                          ? 'bg-[#1F2532] border-[#F97316]/60 text-white'
                          : 'bg-[#1A1E26] border-[#262C38] text-[#C7CFDC] hover:border-[#394256]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium">{preset.name}</div>
                        <div className="text-[10px] text-[#8490A4] truncate">{preset.desc}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 ml-2">
                        {(preset.visual.ballPalette ?? []).slice(0, 3).map((hex) => (
                          <span
                            key={hex}
                            className="w-2.5 h-2.5 rounded-xs"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </PanelSection>

            <PanelSection title="Efekty wizualne">
              <StudioSlider
                label="Glow / Bloom"
                value={scene.visual.glowIntensity}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => onUpdateVisual({ glowIntensity: v })}
              />
              <StudioSlider
                label="Motion Blur"
                value={scene.visual.motionBlur}
                min={0}
                max={0.8}
                step={0.02}
                onChange={(v) => onUpdateVisual({ motionBlur: v })}
              />
              <StudioSlider
                label="Długość smug"
                value={scene.visual.trailLength}
                min={0}
                max={36}
                step={1}
                onChange={(v) => onUpdateVisual({ trailLength: v })}
              />
              <StudioSlider
                label="Cząsteczki"
                value={scene.visual.particleIntensity}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => onUpdateVisual({ particleIntensity: v })}
              />
              <StudioSlider
                label="Drganie ekranu"
                value={scene.visual.screenShake}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => onUpdateVisual({ screenShake: v })}
              />
              <StudioSlider
                label="Błysk kolizji"
                value={scene.visual.collisionFlash}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) => onUpdateVisual({ collisionFlash: v })}
              />
              <StudioSlider
                label="Grubość obramowania"
                value={scene.visual.borderWidth}
                min={0}
                max={14}
                step={1}
                unit=" px"
                onChange={(v) => onUpdateVisual({ borderWidth: v })}
              />
              <StudioSlider
                label="Przejścia kolorów"
                value={scene.visual.colorTransitionSpeed}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => onUpdateVisual({ colorTransitionSpeed: v })}
              />
            </PanelSection>

            <PanelSection title="Tło i paleta">
              <div className="space-y-1.5">
                <label htmlFor="bg-style" className="text-xs text-[#C7CFDC]">
                  Styl tła
                </label>
                <select
                  id="bg-style"
                  value={scene.visual.backgroundStyle}
                  onChange={(e) => onUpdateVisual({ backgroundStyle: e.target.value as BackgroundStyleId })}
                  className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#F97316]"
                >
                  <option value="solid">Jednolite</option>
                  <option value="gradient">Gradient liniowy</option>
                  <option value="radial">Gradient radialny</option>
                  <option value="grid">Dynamiczna siatka</option>
                  <option value="pulse">Puls reaktywny</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[#8D99AD] block">Tło 1</span>
                  <input
                    type="color"
                    value={scene.visual.backgroundColor}
                    onChange={(e) => onUpdateVisual({ backgroundColor: e.target.value })}
                    className="w-full h-7 rounded bg-transparent border border-[#2A303D] cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#8D99AD] block">Tło 2</span>
                  <input
                    type="color"
                    value={scene.visual.backgroundColor2}
                    onChange={(e) => onUpdateVisual({ backgroundColor2: e.target.value })}
                    className="w-full h-7 rounded bg-transparent border border-[#2A303D] cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[#8D99AD] block">Akcent</span>
                  <input
                    type="color"
                    value={scene.visual.accentColor}
                    onChange={(e) => onUpdateVisual({ accentColor: e.target.value })}
                    className="w-full h-7 rounded bg-transparent border border-[#2A303D] cursor-pointer"
                  />
                </label>
              </div>
              <div>
                <span className="text-[10px] text-[#8D99AD] block mb-1.5">Kolory kulek</span>
                <div className="flex flex-wrap gap-1.5">
                  {scene.visual.ballPalette.map((hex, i) => (
                    <input
                      key={i}
                      type="color"
                      aria-label={`Kolor kulki ${i + 1}`}
                      value={hex}
                      onChange={(e) => {
                        const next = [...scene.visual.ballPalette];
                        next[i] = e.target.value;
                        onUpdateVisual({ ballPalette: next });
                      }}
                      className="w-7 h-7 rounded bg-transparent border border-[#2A303D] cursor-pointer"
                    />
                  ))}
                </div>
              </div>
            </PanelSection>

            <PanelSection title="Nakładki na filmie">
              <StudioToggle
                label="Napis hook (TikTok)"
                checked={scene.visual.showHookText}
                onChange={(v) => onUpdateVisual({ showHookText: v })}
              />
              {scene.visual.showHookText && (
                <input
                  type="text"
                  aria-label="Treść napisu hook"
                  value={scene.visual.hookText}
                  onChange={(e) => onUpdateVisual({ hookText: e.target.value })}
                  placeholder="Np. Która kulka ucieknie?"
                  className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#F97316]"
                />
              )}
              <StudioToggle
                label="Licznik kulek / celów"
                checked={scene.visual.showCounterHud}
                onChange={(v) => onUpdateVisual({ showCounterHud: v })}
              />
              <StudioToggle
                label="Siatka pomocnicza"
                checked={scene.visual.showGrid}
                onChange={(v) => onUpdateVisual({ showGrid: v })}
              />
            </PanelSection>
          </>
        )}

        {tab === 'audio' && (
          <>
            <PanelSection title="Główne ustawienia dźwięku">
              <StudioToggle
                label="Dźwięki aktywne"
                checked={scene.audio.enabled}
                onChange={(v) => onUpdateAudio({ enabled: v })}
              />
              <StudioSlider
                label="Głośność główna"
                value={scene.audio.masterVolume}
                min={0}
                max={1}
                step={0.02}
                formatValue={(v) => `${Math.round(v * 100)}%`}
                onChange={(v) => onUpdateAudio({ masterVolume: v })}
              />
              <div className="space-y-1.5">
                <label htmlFor="audio-scale" className="text-xs text-[#C7CFDC]">
                  Skala dźwiękowa
                </label>
                <select
                  id="audio-scale"
                  value={scene.audio.scale}
                  onChange={(e) => onUpdateAudio({ scale: e.target.value as AudioConfig['scale'] })}
                  className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#F97316]"
                >
                  <option value="pentatonic">Pentatonika (viral ASMR)</option>
                  <option value="marimba">Marimba ciepła</option>
                  <option value="major">Durowa pogodna</option>
                  <option value="minor">Molowa napięciowa</option>
                  <option value="chromatic">Chromatyczna</option>
                </select>
              </div>
            </PanelSection>

            <PanelSection title="Muzyka w tle (BGM)">
              {scene.audio.bgmName ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded bg-[#1B1F27] border border-[#2A303D]">
                    <span className="text-xs text-[#E6E9EF] truncate">{scene.audio.bgmName}</span>
                    <button
                      type="button"
                      onClick={onClearBgm}
                      aria-label="Usuń muzykę w tle"
                      className="text-[#8D99AD] hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <StudioToggle
                    label="Odtwarzaj muzykę"
                    checked={scene.audio.bgmEnabled}
                    onChange={(v) => onUpdateAudio({ bgmEnabled: v })}
                  />
                  <StudioSlider
                    label="Głośność muzyki"
                    value={scene.audio.bgmVolume}
                    min={0}
                    max={1}
                    step={0.02}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => onUpdateAudio({ bgmVolume: v })}
                  />
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-md bg-[#1B1F27] hover:bg-[#222834] border border-dashed border-[#343C4E] text-xs text-[#C7CFDC] cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Dodaj plik MP3 / WAV / OGG</span>
                  <input type="file" accept="audio/*" onChange={handleBgmChange} className="hidden" />
                </label>
              )}
            </PanelSection>

            <PanelSection title="Kategorie efektów (SFX)">
              <div className="space-y-3">
                {(Object.keys(AUDIO_CATEGORY_LABELS) as AudioCategory[]).map((cat) => {
                  const cfg = scene.audio.categories[cat];
                  return (
                    <div key={cat} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#C7CFDC] truncate">
                          {AUDIO_CATEGORY_LABELS[cat]}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Testuj dźwięk ${AUDIO_CATEGORY_LABELS[cat]}`}
                            onClick={() => onPreviewAudioCategory(cat)}
                            className="p-1 text-[#8893A7] hover:text-[#F97316] rounded"
                          >
                            <Play className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={cfg.enabled ? `Wycisz ${AUDIO_CATEGORY_LABELS[cat]}` : `Włącz ${AUDIO_CATEGORY_LABELS[cat]}`}
                            onClick={() => onUpdateAudioCategory(cat, { enabled: !cfg.enabled })}
                            className={`p-1 rounded ${
                              cfg.enabled ? 'text-[#E6E9EF]' : 'text-[#5A6478]'
                            }`}
                          >
                            {cfg.enabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        aria-label={`Głośność ${AUDIO_CATEGORY_LABELS[cat]}`}
                        className="studio-slider"
                        min={0}
                        max={1}
                        step={0.05}
                        value={cfg.volume}
                        onChange={(e) => onUpdateAudioCategory(cat, { volume: parseFloat(e.target.value) })}
                      />
                    </div>
                  );
                })}
              </div>
            </PanelSection>
          </>
        )}

        {tab === 'object' && (
          <>
            {!selectedObject ? (
              <div className="py-12 px-4 text-center space-y-2">
                <p className="text-xs font-medium text-[#C7CFDC]">Nie wybrano obiektu</p>
                <p className="text-[11px] text-[#7D889D] leading-relaxed">
                  Przełącz podgląd na tryb Edycja i kliknij dowolny element na scenie albo wybierz go z listy w zakładce Obiekty.
                </p>
              </div>
            ) : (
              <>
                <PanelSection
                  title="Właściwości obiektu"
                  action={
                    <button
                      type="button"
                      onClick={() => onDeleteObject(selectedObject.id)}
                      className="text-[11px] text-[#EF4444] hover:text-[#F87171] font-medium flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Usuń
                    </button>
                  }
                >
                  <div className="space-y-1.5">
                    <label htmlFor="obj-label" className="text-xs text-[#C7CFDC]">
                      Nazwa
                    </label>
                    <input
                      id="obj-label"
                      type="text"
                      value={selectedObject.label}
                      onChange={(e) => onUpdateObject(selectedObject.id, { label: e.target.value })}
                      className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#F97316]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#8D99AD]">Pozycja X</span>
                      <input
                        type="number"
                        value={Math.round(selectedObject.x)}
                        onChange={(e) => onUpdateObject(selectedObject.id, { x: parseFloat(e.target.value || '0') })}
                        className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2 py-1 font-mono text-xs text-white tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[#8D99AD]">Pozycja Y</span>
                      <input
                        type="number"
                        value={Math.round(selectedObject.y)}
                        onChange={(e) => onUpdateObject(selectedObject.id, { y: parseFloat(e.target.value || '0') })}
                        className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2 py-1 font-mono text-xs text-white tabular-nums"
                      />
                    </label>
                  </div>
                  <label className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#C7CFDC]">Kolor</span>
                    <input
                      type="color"
                      value={selectedObject.color}
                      onChange={(e) => onUpdateObject(selectedObject.id, { color: e.target.value })}
                      className="w-10 h-7 rounded bg-transparent border border-[#2A303D] cursor-pointer"
                    />
                  </label>
                </PanelSection>

                <PanelSection title="Geometria i fizyka">
                  {selectedObject.type === 'ring' ||
                  selectedObject.type === 'portal' ||
                  selectedObject.type === 'target' ? (
                    <StudioSlider
                      label="Promień"
                      value={selectedObject.radius ?? 60}
                      min={24}
                      max={490}
                      step={2}
                      unit=" px"
                      onChange={(v) => onUpdateObject(selectedObject.id, { radius: v })}
                    />
                  ) : selectedObject.type !== 'ball_emitter' ? (
                    <>
                      <StudioSlider
                        label="Szerokość"
                        value={selectedObject.width}
                        min={30}
                        max={920}
                        step={4}
                        unit=" px"
                        onChange={(v) => onUpdateObject(selectedObject.id, { width: v })}
                      />
                      <StudioSlider
                        label="Wysokość"
                        value={selectedObject.height}
                        min={10}
                        max={750}
                        step={2}
                        unit=" px"
                        onChange={(v) => onUpdateObject(selectedObject.id, { height: v })}
                      />
                    </>
                  ) : null}

                  {selectedObject.type === 'ring' && (
                    <>
                      <StudioSlider
                        label="Szerokość otworu"
                        value={Math.round(((selectedObject.gapAngle ?? 0) * 180) / Math.PI)}
                        min={0}
                        max={160}
                        step={2}
                        unit="°"
                        onChange={(v) => onUpdateObject(selectedObject.id, { gapAngle: (v * Math.PI) / 180 })}
                      />
                      <StudioSlider
                        label="Grubość pierścienia"
                        value={selectedObject.thickness ?? 14}
                        min={6}
                        max={36}
                        step={1}
                        unit=" px"
                        onChange={(v) => onUpdateObject(selectedObject.id, { thickness: v })}
                      />
                    </>
                  )}

                  {selectedObject.type !== 'ball_emitter' && (
                    <StudioSlider
                      label="Obrót"
                      value={Math.round((selectedObject.angle * 180) / Math.PI)}
                      min={-180}
                      max={180}
                      step={1}
                      unit="°"
                      onChange={(v) => onUpdateObject(selectedObject.id, { angle: (v * Math.PI) / 180 })}
                    />
                  )}

                  {(selectedObject.type === 'spinner' || selectedObject.type === 'ring' || selectedObject.type === 'platform') && (
                    <StudioSlider
                      label="Prędkość obrotu"
                      value={selectedObject.rotationSpeed ?? 0}
                      min={-4}
                      max={4}
                      step={0.05}
                      unit=" rad/s"
                      onChange={(v) => onUpdateObject(selectedObject.id, { rotationSpeed: v })}
                    />
                  )}

                  <StudioSlider
                    label="Sprężystość"
                    value={selectedObject.elasticity}
                    min={0.2}
                    max={1.4}
                    step={0.02}
                    onChange={(v) => onUpdateObject(selectedObject.id, { elasticity: v })}
                  />
                </PanelSection>

                {selectedObject.type === 'math_gate' && (
                  <PanelSection title="Operacja matematyczna">
                    <select
                      aria-label="Operacja matematyczna"
                      value={selectedObject.mathOp ?? 'add'}
                      onChange={(e) => onUpdateObject(selectedObject.id, { mathOp: e.target.value as MathOperation })}
                      className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="add">Dodawanie (+)</option>
                      <option value="sub">Odejmowanie (−)</option>
                      <option value="mul">Mnożenie (×)</option>
                      <option value="div">Dzielenie (÷)</option>
                    </select>
                    <StudioSlider
                      label="Wartość"
                      value={selectedObject.mathValue ?? 2}
                      min={1}
                      max={12}
                      step={1}
                      onChange={(v) => onUpdateObject(selectedObject.id, { mathValue: v })}
                    />
                  </PanelSection>
                )}

                {selectedObject.type === 'shatter_block' && (
                  <PanelSection title="Wytrzymałość bloku">
                    <StudioSlider
                      label="Punkty życia (HP)"
                      value={selectedObject.maxHp ?? selectedObject.hp ?? 3}
                      min={1}
                      max={12}
                      step={1}
                      onChange={(v) => onUpdateObject(selectedObject.id, { hp: v, maxHp: v })}
                    />
                  </PanelSection>
                )}

                {selectedObject.type === 'portal' && (
                  <PanelSection title="Para portali">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] text-[#8D99AD]">ID pary</span>
                        <input
                          type="text"
                          value={selectedObject.portalPairId ?? 'pair-1'}
                          onChange={(e) => onUpdateObject(selectedObject.id, { portalPairId: e.target.value })}
                          className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2 py-1 text-xs text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-[#8D99AD]">Rola</span>
                        <select
                          value={selectedObject.portalRole ?? 'a'}
                          onChange={(e) => onUpdateObject(selectedObject.id, { portalRole: e.target.value as 'a' | 'b' })}
                          className="w-full bg-[#1B1F27] border border-[#2A303D] rounded px-2 py-1 text-xs text-white"
                        >
                          <option value="a">A</option>
                          <option value="b">B</option>
                        </select>
                      </label>
                    </div>
                  </PanelSection>
                )}
              </>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
