import { getLook, lookVisual } from './looks';
import {
  ARENA_X,
  ARENA_Y,
  ArenaConfig,
  AudioCategory,
  AudioConfig,
  AUTO_COLOR,
  ExportConfig,
  GameModeDefinition,
  GameModeId,
  LookId,
  PhysicsConfig,
  ProjectScene,
  RingSegment,
  SceneObject,
  VisualConfig,
} from './types';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

export function createDefaultPhysics(overrides?: Partial<PhysicsConfig>): PhysicsConfig {
  return {
    ballSize: 18,
    ballSpeed: 860,
    ballAcceleration: 0,
    gravity: 1100,
    friction: 0,
    elasticity: 1,
    numberOfBalls: 1,
    spawnRate: 0,
    simulationSpeed: 1,
    maxBalls: 200,
    seed: 42079,
    growRate: 6,
    multiplyFactor: 3,
    maxBallRadius: 420,
    portalBoost: 1.15,
    freezeTimeSec: 2,
    directed: true,
    rounds: 0,
    frameWalls: false,
    ballCollisions: true,
    ...overrides,
  };
}

export function createDefaultArena(overrides?: Partial<ArenaConfig>): ArenaConfig {
  return {
    ringCount: 1,
    innerRadius: 150,
    outerRadius: 430,
    gapDeg: 0,
    spinDeg: 0,
    alternate: true,
    collapse: false,
    segments: 12,
    brickHp: 1,
    portalPairs: 3,
    portalUses: 2,
    ...overrides,
  };
}

export function createDefaultVisual(look: LookId = 'ember', overrides?: Partial<VisualConfig>): VisualConfig {
  return {
    ...lookVisual(look),
    lineWidth: 1,
    motionBlur: 0.35,
    trailLength: 26,
    particleIntensity: 1,
    screenShake: 0.8,
    collisionFlash: 0.8,
    colorTransitionSpeed: 0.3,
    breakEffect: 'shards',
    showHookText: true,
    hookText: '',
    showCounterHud: true,
    showGrid: false,
    ...overrides,
  };
}

const AUDIO_CATEGORIES: AudioCategory[] = [
  'ballCollision',
  'wallBounce',
  'spikeCollision',
  'ballDestruction',
  'ballMultiplication',
  'portalTeleportation',
  'targetHit',
  'levelCompletion',
  'combo',
];

export function createDefaultAudio(overrides?: Partial<AudioConfig>): AudioConfig {
  return {
    enabled: true,
    masterVolume: 0.8,
    scale: 'pentatonic',
    instrument: 'marimba',
    reverb: 0.3,
    categories: {
      ballCollision: { enabled: true, volume: 0.4 },
      wallBounce: { enabled: true, volume: 0.85 },
      spikeCollision: { enabled: true, volume: 0.7 },
      ballDestruction: { enabled: true, volume: 0.85 },
      ballMultiplication: { enabled: true, volume: 0.7 },
      portalTeleportation: { enabled: true, volume: 0.8 },
      targetHit: { enabled: true, volume: 0.9 },
      levelCompletion: { enabled: true, volume: 0.95 },
      combo: { enabled: true, volume: 0.6 },
    },
    bgmName: null,
    bgmVolume: 0.35,
    bgmEnabled: true,
    ...overrides,
  };
}

export function createDefaultExportConfig(overrides?: Partial<ExportConfig>): ExportConfig {
  return {
    aspectRatio: '9:16',
    resolution: '1080p',
    fps: 60,
    durationSec: 15,
    bitrateMbps: 12,
    includeAudio: true,
    quality: 'high',
    ...overrides,
  };
}

function makeObj(
  partial: Partial<SceneObject> & Pick<SceneObject, 'id' | 'type' | 'label' | 'x' | 'y'>
): SceneObject {
  return {
    width: 180,
    height: 22,
    angle: 0,
    color: AUTO_COLOR,
    elasticity: 1,
    enabled: true,
    ...partial,
  };
}

function arenaRing(partial: Partial<SceneObject> & { id: string; label: string }): SceneObject {
  return makeObj({
    type: 'ring',
    role: 'arena',
    x: ARENA_X,
    y: ARENA_Y,
    thickness: 12,
    gapAngle: 0,
    gapCenter: 0,
    rotationSpeed: 0,
    ...partial,
  });
}

function arenaEmitter(partial: Partial<SceneObject> = {}): SceneObject {
  return makeObj({
    id: 'emitter',
    type: 'ball_emitter',
    role: 'arena',
    label: 'Start kulki',
    x: ARENA_X,
    y: ARENA_Y,
    emitterCount: 1,
    emitterSpread: TAU,
    ...partial,
  });
}

function evenSegments(
  ringId: string,
  count: number,
  pad: number,
  extra: (index: number) => Partial<RingSegment>
): RingSegment[] {
  const step = TAU / count;
  return Array.from({ length: count }, (_, i) => ({
    id: `${ringId}-${i + 1}`,
    startAngle: i * step + pad,
    endAngle: (i + 1) * step - pad,
    color: AUTO_COLOR,
    hp: 1,
    maxHp: 1,
    broken: false,
    flash: 0,
    ...extra(i),
  }));
}

const clampInt = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(v)));

function gapRings(arena: ArenaConfig, breakable: boolean): SceneObject[] {
  const count = clampInt(arena.ringCount, 1, 24);
  const inner = count === 1 ? arena.outerRadius : arena.innerRadius;
  const step = count === 1 ? 0 : (arena.outerRadius - arena.innerRadius) / (count - 1);
  const pace = [1, 0.84, 1.12, 0.92];
  return Array.from({ length: count }, (_, i) => {
    const direction = arena.alternate && i % 2 === 1 ? -1 : 1;
    return arenaRing({
      id: `ring-${i + 1}`,
      label: count === 1 ? 'Krąg' : `Krąg ${i + 1}`,
      radius: inner + step * i,
      gapAngle: arena.gapDeg * RAD,
      gapCenter: -Math.PI / 2 + i * 0.42,
      rotationSpeed: direction * arena.spinDeg * RAD * pace[i % pace.length],
      breakable,
    });
  });
}

function brickRings(arena: ArenaConfig): SceneObject[] {
  const count = clampInt(arena.ringCount, 1, 12);
  const step = count === 1 ? 0 : (arena.outerRadius - arena.innerRadius) / (count - 1);
  const thickness = Math.max(10, Math.min(24, count === 1 ? 24 : step * 0.44));
  return Array.from({ length: count }, (_, i) => {
    const radius = count === 1 ? arena.outerRadius : arena.innerRadius + step * i;
    // Same brick length everywhere, so the wall reads as masonry.
    const bricks = Math.max(6, Math.round((arena.segments * radius) / arena.outerRadius));
    const id = `ring-${i + 1}`;
    return arenaRing({
      id,
      label: `Mur ${i + 1}`,
      radius,
      thickness,
      rotationSpeed: (arena.alternate && i % 2 === 1 ? -1 : 1) * arena.spinDeg * RAD,
      segments: evenSegments(id, bricks, 3.5 / radius, () => ({ hp: arena.brickHp, maxHp: arena.brickHp })),
    });
  });
}

function portalRing(arena: ArenaConfig): SceneObject[] {
  const pairs = clampInt(arena.portalPairs, 1, 5);
  const colors = [5, 2, 7, 3, 6]; // far apart in every palette
  const slots = pairs * 4;
  const uses = clampInt(arena.portalUses, 1, 9);
  return [
    arenaRing({
      id: 'ring-1',
      label: 'Krąg z portalami',
      radius: arena.outerRadius,
      thickness: 18,
      rotationSpeed: arena.spinDeg * RAD,
      segments: evenSegments('ring-1', slots, 0.02, (i) => {
        if (i % 2 === 1) return { hp: 999, maxHp: 999 };
        const portal = i / 2;
        const pair = portal % pairs;
        return {
          isPortal: true,
          portalPairId: `p${pair + 1}`,
          portalRole: portal < pairs ? 'a' : 'b',
          colorIndex: colors[pair],
          usesLeft: uses,
          maxUses: uses,
        };
      }),
    }),
  ];
}

function mathTrack(): SceneObject[] {
  const gate = (
    id: string,
    label: string,
    x: number,
    y: number,
    mathOp: SceneObject['mathOp'],
    mathValue: number
  ) =>
    makeObj({ id, type: 'math_gate', role: 'arena', label, x, y, width: 330, height: 84, mathOp, mathValue });
  const pegs: SceneObject[] = [];
  const rows: Array<[number, number, number]> = [
    [760, 6, 0],
    [840, 5, 1],
    [1080, 6, 0],
    [1160, 5, 1],
    [1400, 6, 0],
    [1480, 5, 1],
  ];
  rows.forEach(([y, count, shift], row) => {
    for (let i = 0; i < count; i++) {
      pegs.push(
        makeObj({
          id: `peg-${row + 1}-${i + 1}`,
          type: 'target',
          role: 'arena',
          label: `Kołek ${row + 1}.${i + 1}`,
          x: 190 + (i + shift * 0.5) * 140,
          y,
          radius: 13,
          points: 0,
        })
      );
    }
  });
  const rail = (id: string, label: string, x: number) =>
    makeObj({ id, type: 'wall', role: 'arena', label, x, y: 1080, width: 10, height: 1060, elasticity: 0.8 });
  return [
    arenaEmitter({ id: 'emitter', label: 'Wlot', y: 560, emitterSpread: 1.5, emitterSpeed: 260 }),
    rail('rail-left', 'Ściana lewa', 105),
    rail('rail-right', 'Ściana prawa', 975),
    gate('gate-1', 'Bramka ×2', 330, 660, 'mul', 2),
    gate('gate-2', 'Bramka +3', 750, 660, 'add', 3),
    gate('gate-3', 'Bramka ÷2', 330, 980, 'div', 2),
    gate('gate-4', 'Bramka ×3', 750, 980, 'mul', 3),
    gate('gate-5', 'Bramka +4', 330, 1300, 'add', 4),
    gate('gate-6', 'Bramka ÷2', 750, 1300, 'div', 2),
    ...pegs,
    makeObj({
      id: 'finish',
      type: 'wall',
      role: 'arena',
      label: 'Meta',
      x: ARENA_X,
      y: 1610,
      width: 880,
      height: 12,
      collects: true,
    }),
  ];
}

/** Builds the objects that belong to the mode from its rules. */
export function buildArena(mode: GameModeId, arena: ArenaConfig): SceneObject[] {
  switch (mode) {
    case 'classic':
      return [...gapRings(arena, true), arenaEmitter()];
    case 'accumulation':
    case 'multiply':
      return [...gapRings(arena, false), arenaEmitter({ y: ARENA_Y - 60 })];
    case 'lines':
    case 'paint':
    case 'grow':
      return [
        arenaRing({
          id: 'ring-1',
          label: 'Krąg',
          radius: arena.outerRadius,
          thickness: 10,
          rotationSpeed: arena.spinDeg * RAD,
        }),
        arenaEmitter({ x: ARENA_X - 90, y: ARENA_Y - 120 }),
      ];
    case 'target':
      return [
        arenaRing({
          id: 'ring-1',
          label: 'Krąg z celami',
          radius: arena.outerRadius,
          thickness: 58,
          rail: true,
          rotationSpeed: arena.spinDeg * RAD,
          segments: evenSegments('ring-1', clampInt(arena.segments, 3, 24), 0.016, (i) => ({ orderNumber: i + 1 })),
        }),
        arenaEmitter(),
      ];
    case 'shatter':
      return [...brickRings(arena), arenaEmitter()];
    case 'color':
      return [
        arenaRing({
          id: 'ring-1',
          label: 'Krąg kolorów',
          radius: arena.outerRadius,
          thickness: 26,
          rail: true,
          rotationSpeed: arena.spinDeg * RAD,
          segments: evenSegments('ring-1', clampInt(arena.segments, 2, 10), 0.016, (i) => ({ colorIndex: i })),
        }),
        arenaEmitter(),
      ];
    case 'portal':
      return [...portalRing(arena), arenaEmitter()];
    case 'math':
      return mathTrack();
  }
}

export const GAME_MODES: GameModeDefinition[] = [
  {
    id: 'classic',
    name: 'Classic',
    shortDesc: 'Kulka ucieka przez przerwy w obracających się kręgach. Każdy przebity krąg pęka.',
    look: 'ember',
    hookText: 'Czy przebije wszystkie kręgi?',
    defaultDuration: 15,
    roundSec: 16,
    arena: { ringCount: 10, innerRadius: 150, outerRadius: 420, gapDeg: 54, spinDeg: 62, collapse: true },
    physics: { ballSize: 17, ballSpeed: 980, gravity: 1200 },
  },
  {
    id: 'accumulation',
    name: 'Accumulation',
    shortDesc: 'Kulka ma chwilę na ucieczkę. Jeśli nie zdąży, zastyga i zostaje przeszkodą.',
    look: 'ice',
    hookText: 'Która kulka ucieknie?',
    defaultDuration: 20,
    roundSec: 20,
    arena: { gapDeg: 32, spinDeg: 44 },
    physics: { ballSize: 35, ballSpeed: 1450, gravity: 1100, maxBalls: 40, freezeTimeSec: 1.8 },
  },
  {
    id: 'multiply',
    name: 'Multiply',
    shortDesc: 'Za każdą kulkę, która ucieknie, w środku pojawiają się następne.',
    look: 'lagoon',
    hookText: 'Jedna ucieka, trzy wracają',
    defaultDuration: 15,
    roundSec: 15,
    arena: { gapDeg: 38, spinDeg: 52 },
    physics: {
      ballSize: 14,
      ballSpeed: 1250,
      gravity: 1000,
      multiplyFactor: 3,
      maxBalls: 160,
      ballCollisions: false,
    },
    visual: { trailLength: 14 },
  },
  {
    id: 'lines',
    name: 'Lines',
    shortDesc: 'Każde odbicie przywiązuje do kulki nową strunę.',
    look: 'court',
    hookText: 'Każde odbicie to nowa struna',
    defaultDuration: 15,
    roundSec: 18,
    arena: { spinDeg: 9 },
    physics: { ballSize: 26, ballSpeed: 1850, gravity: 1000 },
    visual: { trailLength: 0 },
  },
  {
    id: 'paint',
    name: 'Paint',
    shortDesc: 'Kulka maluje koło pasami, aż nie zostanie puste miejsce.',
    look: 'rainbow',
    hookText: 'Czy zamaluje całe koło?',
    defaultDuration: 20,
    roundSec: 20,
    arena: {},
    physics: { ballSize: 46, ballSpeed: 1350, gravity: 0 },
    visual: { trailLength: 0 },
  },
  {
    id: 'target',
    name: 'Target',
    shortDesc: 'Kulka musi trafić w ponumerowane pola po kolei.',
    look: 'arcade',
    hookText: 'Czy trafi wszystkie po kolei?',
    defaultDuration: 20,
    roundSec: 20,
    arena: { segments: 12, spinDeg: 12 },
    physics: { ballSize: 24, ballSpeed: 1600, gravity: 800 },
  },
  {
    id: 'grow',
    name: 'Grow',
    shortDesc: 'Po każdym odbiciu kulka jest większa, aż wypełni krąg.',
    look: 'ember',
    hookText: 'Czy wypełni cały krąg?',
    defaultDuration: 15,
    roundSec: 14,
    arena: {},
    physics: { ballSize: 18, ballSpeed: 1250, gravity: 900, growRate: 7 },
    visual: { trailLength: 12 },
  },
  {
    id: 'shatter',
    name: 'Shatter',
    shortDesc: 'Kulka rozbija mury cegła po cegle i szuka wyjścia.',
    look: 'rainbow',
    hookText: 'Ile cegieł do wyjścia?',
    defaultDuration: 15,
    roundSec: 16,
    arena: { ringCount: 7, innerRadius: 168, outerRadius: 426, segments: 30, spinDeg: 9 },
    physics: { ballSize: 15, ballSpeed: 1450, gravity: 700 },
  },
  {
    id: 'color',
    name: 'Color Match',
    shortDesc: 'Kulka niszczy tylko pole w swoim kolorze, a potem zmienia kolor.',
    look: 'arcade',
    hookText: 'Trafi w swój kolor?',
    defaultDuration: 15,
    roundSec: 18,
    arena: { segments: 9, spinDeg: 14 },
    physics: { ballSize: 26, ballSpeed: 1600, gravity: 800 },
  },
  {
    id: 'portal',
    name: 'Portal',
    shortDesc: 'Portale przerzucają kulkę na drugą stronę. Zużyta para zostawia dziury w ścianie.',
    look: 'lagoon',
    hookText: 'Którędy wyjdzie?',
    defaultDuration: 15,
    roundSec: 16,
    arena: { portalPairs: 3, portalUses: 2, spinDeg: 16 },
    physics: { ballSize: 22, ballSpeed: 1450, gravity: 800, portalBoost: 1.15 },
  },
  {
    id: 'math',
    name: 'Math',
    shortDesc: 'Bramki mnożą i dzielą spadające kulki. Na dole liczy się wynik.',
    look: 'paper',
    hookText: 'Ile kulek dotrze na dół?',
    defaultDuration: 15,
    roundSec: 30,
    arena: {},
    physics: {
      ballSize: 12,
      ballSpeed: 420,
      gravity: 1300,
      elasticity: 0.62,
      numberOfBalls: 1,
      spawnRate: 1.6,
      maxBalls: 240,
    },
    visual: { trailLength: 8 },
  },
];

export function getModeDefinition(modeId: GameModeId): GameModeDefinition {
  return GAME_MODES.find((m) => m.id === modeId) ?? GAME_MODES[0];
}

export function createProjectForMode(modeId: GameModeId, seed?: number, look?: LookId): ProjectScene {
  const def = getModeDefinition(modeId);
  const arena = createDefaultArena(def.arena);
  return {
    id: `scene-${def.id}-${Date.now()}`,
    name: def.name,
    mode: def.id,
    arena,
    physics: createDefaultPhysics({ ...def.physics, ...(seed !== undefined ? { seed } : {}) }),
    visual: createDefaultVisual(look ?? def.look, { hookText: def.hookText, ...def.visual }),
    audio: createDefaultAudio(),
    exportConfig: createDefaultExportConfig({ durationSec: def.defaultDuration }),
    objects: buildArena(def.id, arena),
    updatedAt: Date.now(),
  };
}

/** Rebuilds the mode's own objects after a rule change; positions, colours and added objects stay. */
export function rebuildArena(scene: ProjectScene): SceneObject[] {
  const before = new Map(scene.objects.filter((o) => o.role === 'arena').map((o) => [o.id, o]));
  const fresh = buildArena(scene.mode, scene.arena).map((o) => {
    const old = before.get(o.id);
    if (!old) return o;
    return { ...o, x: old.x, y: old.y, color: old.color, enabled: old.enabled, elasticity: old.elasticity };
  });
  return [...fresh, ...scene.objects.filter((o) => o.role !== 'arena')];
}

export function createTemplateObject(type: SceneObject['type'], existing: SceneObject[]): SceneObject {
  const same = existing.filter((o) => o.type === type).length;
  const count = existing.length;
  const id = `${type}-${Date.now()}-${count}`;
  const n = same + 1;
  const x = ARENA_X + ((n % 3) - 1) * 110;
  const y = ARENA_Y + ((n % 4) - 1.5) * 90;
  switch (type) {
    case 'ball_emitter':
      return makeObj({ id, type, label: `Emiter ${n}`, x, y: 620, emitterCount: 3, emitterSpeed: 520, emitterSpread: 1.8 });
    case 'wall':
      return makeObj({ id, type, label: `Ściana ${n}`, x, y, width: 260, height: 20 });
    case 'platform':
      return makeObj({ id, type, label: `Platforma ${n}`, x, y, width: 280, height: 16, angle: 0.2, elasticity: 1.05 });
    case 'spinner':
      return makeObj({ id, type, label: `Wirnik ${n}`, x, y, width: 220, height: 16, rotationSpeed: 1.4 });
    case 'spike':
      return makeObj({ id, type, label: `Kolce ${n}`, x, y, width: 120, height: 34, elasticity: 0.9 });
    case 'target':
      return makeObj({ id, type, label: `Cel ${n}`, x, y, radius: 44, points: 100 });
    case 'portal': {
      const pair = Math.floor(same / 2) + 1;
      return makeObj({
        id,
        type,
        label: `Portal ${pair}${same % 2 === 0 ? 'A' : 'B'}`,
        x,
        y,
        radius: 58,
        portalPairId: `pair-${pair}`,
        portalRole: same % 2 === 0 ? 'a' : 'b',
      });
    }
    case 'math_gate':
      return makeObj({ id, type, label: 'Bramka +3', x, y, width: 260, height: 74, mathOp: 'add', mathValue: 3 });
    case 'shatter_block':
      return makeObj({ id, type, label: `Blok ${n}`, x, y, width: 130, height: 48, hp: 3, maxHp: 3 });
    case 'ring':
      return makeObj({
        id,
        type,
        label: `Pierścień ${n}`,
        x: ARENA_X,
        y: ARENA_Y,
        radius: 300,
        thickness: 12,
        gapAngle: 0.8,
        gapCenter: 0,
        rotationSpeed: 0.9,
        breakable: true,
      });
  }
}

/* ---------- Loading projects, also those saved by earlier versions ---------- */

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keeps the known keys whose type matches the defaults. */
function pick<T extends object>(defaults: T, raw: unknown): T {
  if (!isObject(raw)) return defaults;
  const out = { ...defaults } as Loose;
  for (const [key, value] of Object.entries(defaults)) {
    const next = raw[key];
    if (next === undefined || next === null) continue;
    if (Array.isArray(value) ? Array.isArray(next) : typeof next === typeof value) {
      if (typeof next === 'number' && !Number.isFinite(next)) continue;
      out[key] = next;
    }
  }
  return out as T;
}

const LEGACY_LOOKS: Record<string, LookId> = {
  neon: 'rainbow',
  minimal: 'contrast',
  glass: 'ice',
  retro: 'arcade',
  sunset: 'ember',
};

function normalizeObjects(raw: unknown[], mode: GameModeId, legacy: boolean): SceneObject[] {
  const objects: SceneObject[] = [];
  for (const item of raw) {
    if (!isObject(item) || typeof item.type !== 'string' || typeof item.id !== 'string') continue;
    const o = item as unknown as SceneObject;
    const arenaPart = legacy && (o.type === 'ring' || o.type === 'ball_emitter');
    objects.push({
      ...makeObj({ id: o.id, type: o.type, label: o.label ?? o.id, x: Number(o.x) || ARENA_X, y: Number(o.y) || ARENA_Y }),
      ...o,
      ...(arenaPart ? { role: 'arena' as const } : {}),
      ...(legacy && o.type === 'ring' && (mode === 'target' || mode === 'color') ? { rail: true } : {}),
      ...(o.segments
        ? {
            segments: o.segments.map((s, i) => ({
              ...s,
              ...(mode === 'color' && s.colorIndex === undefined ? { colorIndex: i } : {}),
            })),
          }
        : {}),
    });
  }
  return objects;
}

/** Turns any stored or imported project into a complete scene. */
export function normalizeProject(raw: unknown): ProjectScene {
  const source = isObject(raw) ? raw : {};
  const mode = GAME_MODES.some((m) => m.id === source.mode) ? (source.mode as GameModeId) : 'classic';
  const base = createProjectForMode(mode);
  const legacy = !isObject(source.arena);

  const physics = pick(base.physics, source.physics);
  const rawPhysics = isObject(source.physics) ? source.physics : {};
  if (legacy) {
    const force = typeof rawPhysics.bounceForce === 'number' ? rawPhysics.bounceForce : 1;
    physics.elasticity = Math.max(0.3, Math.min(1.05, physics.elasticity * force));
    physics.frameWalls = true;
  }

  const rawVisual = isObject(source.visual) ? source.visual : {};
  const styleKey = String(rawVisual.style ?? base.visual.style);
  const style = LEGACY_LOOKS[styleKey] ?? getLook(styleKey as LookId).id;
  const visual = { ...pick(createDefaultVisual(style, { hookText: base.visual.hookText }), rawVisual), style };

  const rawAudio = isObject(source.audio) ? source.audio : {};
  const audio = pick(base.audio, rawAudio);
  if ((audio.scale as string) === 'marimba') audio.scale = 'pentatonic';
  audio.bgmName = typeof rawAudio.bgmName === 'string' ? rawAudio.bgmName : null;
  const rawCategories = isObject(rawAudio.categories) ? rawAudio.categories : {};
  audio.categories = Object.fromEntries(
    AUDIO_CATEGORIES.map((key) => [key, pick(base.audio.categories[key], rawCategories[key])])
  ) as AudioConfig['categories'];

  return {
    id: typeof source.id === 'string' ? source.id : base.id,
    name: typeof source.name === 'string' && source.name.trim() ? source.name : base.name,
    mode,
    arena: pick(base.arena, source.arena),
    physics,
    visual,
    audio,
    exportConfig: pick(base.exportConfig, source.exportConfig),
    objects: Array.isArray(source.objects) ? normalizeObjects(source.objects, mode, legacy) : base.objects,
    updatedAt: typeof source.updatedAt === 'number' ? source.updatedAt : Date.now(),
  };
}
