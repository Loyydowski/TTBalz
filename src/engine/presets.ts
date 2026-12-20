import {
  AudioConfig,
  ExportConfig,
  GameModeDefinition,
  GameModeId,
  PhysicsConfig,
  ProjectScene,
  RingSegment,
  SceneObject,
  VisualConfig,
  VisualStyleId,
} from './types';

export const VISUAL_PRESETS: Record<
  VisualStyleId,
  { name: string; desc: string; visual: Partial<VisualConfig> }
> = {
  neon: {
    name: 'Neon Studio',
    desc: 'Głęboka czerń z intensywnym blaskiem i smugami',
    visual: {
      style: 'neon',
      backgroundStyle: 'radial',
      backgroundColor: '#07090F',
      backgroundColor2: '#131829',
      ballPalette: ['#38BDF8', '#F472B6', '#FBBF24', '#34D399', '#A78BFA', '#FB923C'],
      obstacleColor: '#E2E8F0',
      accentColor: '#38BDF8',
      borderWidth: 5,
      glowIntensity: 1.25,
      motionBlur: 0.22,
      trailLength: 18,
      particleIntensity: 1.2,
      screenShake: 0.7,
      collisionFlash: 0.85,
    },
  },
  minimal: {
    name: 'Minimal Crisp',
    desc: 'Czysta geometria, ostre krawędzie i kontrast',
    visual: {
      style: 'minimal',
      backgroundStyle: 'solid',
      backgroundColor: '#0F1115',
      backgroundColor2: '#161920',
      ballPalette: ['#FFFFFF', '#F97316', '#38BDF8', '#FACC15'],
      obstacleColor: '#F1F5F9',
      accentColor: '#F97316',
      borderWidth: 4,
      glowIntensity: 0.2,
      motionBlur: 0.04,
      trailLength: 10,
      particleIntensity: 0.75,
      screenShake: 0.35,
      collisionFlash: 0.6,
    },
  },
  glass: {
    name: 'Frosted Glass',
    desc: 'Miękkie gradienty i półprzezroczyste warstwy',
    visual: {
      style: 'glass',
      backgroundStyle: 'gradient',
      backgroundColor: '#0D1321',
      backgroundColor2: '#1D2D44',
      ballPalette: ['#7DD3FC', '#C4B5FD', '#F9A8D4', '#6EE7B7', '#FDE68A'],
      obstacleColor: '#CBD5E1',
      accentColor: '#7DD3FC',
      borderWidth: 6,
      glowIntensity: 0.9,
      motionBlur: 0.28,
      trailLength: 20,
      particleIntensity: 1.0,
      screenShake: 0.5,
      collisionFlash: 0.75,
    },
  },
  retro: {
    name: 'Arcade Synth',
    desc: 'Siatka geometryczna i mocne kolory retro',
    visual: {
      style: 'retro',
      backgroundStyle: 'grid',
      backgroundColor: '#110C1D',
      backgroundColor2: '#231538',
      ballPalette: ['#FF5E7E', '#FFD166', '#06D6A0', '#4CC9F0', '#F72585'],
      obstacleColor: '#FFD166',
      accentColor: '#06D6A0',
      borderWidth: 5,
      glowIntensity: 1.35,
      motionBlur: 0.24,
      trailLength: 18,
      particleIntensity: 1.3,
      screenShake: 0.8,
      collisionFlash: 0.9,
    },
  },
  sunset: {
    name: 'Solar Pulse',
    desc: 'Ciepłe bursztynowo-koralowe tony z pulsem tła',
    visual: {
      style: 'sunset',
      backgroundStyle: 'pulse',
      backgroundColor: '#160D0B',
      backgroundColor2: '#2E1612',
      ballPalette: ['#FB923C', '#F43F5E', '#FACC15', '#FB7185', '#FDE047'],
      obstacleColor: '#FED7AA',
      accentColor: '#F97316',
      borderWidth: 5,
      glowIntensity: 1.15,
      motionBlur: 0.18,
      trailLength: 16,
      particleIntensity: 1.15,
      screenShake: 0.7,
      collisionFlash: 0.85,
    },
  },
};

export function createDefaultPhysics(overrides?: Partial<PhysicsConfig>): PhysicsConfig {
  return {
    ballSize: 22,
    ballSpeed: 640,
    ballAcceleration: 0.015,
    gravity: 660,
    bounceForce: 1.0,
    friction: 0.004,
    elasticity: 0.99,
    numberOfBalls: 1,
    ballMass: 1.0,
    collisionSensitivity: 1.0,
    spawnRate: 0,
    objectDensity: 1.0,
    simulationSpeed: 1.0,
    maxBalls: 260,
    seed: 42079,
    growRate: 3.4,
    multiplyFactor: 2,
    maxBallRadius: 360,
    portalBoost: 1.08,
    freezeTimeSec: 3.2,
    deterministic: true,
    ...overrides,
  };
}

export function createDefaultVisual(overrides?: Partial<VisualConfig>): VisualConfig {
  return {
    style: 'neon',
    backgroundStyle: 'radial',
    backgroundColor: '#07090F',
    backgroundColor2: '#131829',
    ballPalette: ['#38BDF8', '#F472B6', '#FBBF24', '#34D399', '#A78BFA', '#FB923C'],
    obstacleColor: '#E2E8F0',
    accentColor: '#38BDF8',
    borderWidth: 5,
    glowIntensity: 1.2,
    motionBlur: 0.16,
    trailLength: 18,
    particleIntensity: 1.2,
    screenShake: 0.65,
    collisionFlash: 0.85,
    colorTransitionSpeed: 0.35,
    showHookText: false,
    hookText: 'Czy kulka ucieknie?',
    showCounterHud: true,
    showGrid: false,
    ...overrides,
  };
}

export function createDefaultAudio(overrides?: Partial<AudioConfig>): AudioConfig {
  return {
    enabled: true,
    masterVolume: 0.72,
    scale: 'pentatonic',
    categories: {
      ballCollision: { enabled: true, volume: 0.45 },
      wallBounce: { enabled: true, volume: 0.82 },
      spikeCollision: { enabled: true, volume: 0.75 },
      ballDestruction: { enabled: true, volume: 0.85 },
      ballMultiplication: { enabled: true, volume: 0.75 },
      portalTeleportation: { enabled: true, volume: 0.82 },
      targetHit: { enabled: true, volume: 0.9 },
      levelCompletion: { enabled: true, volume: 0.95 },
      combo: { enabled: true, volume: 0.65 },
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

function makeObj(partial: Partial<SceneObject> & Pick<SceneObject, 'id' | 'type' | 'label' | 'x' | 'y'>): SceneObject {
  return {
    width: 180,
    height: 22,
    angle: 0,
    color: '#E2E8F0',
    elasticity: 1.0,
    enabled: true,
    ...partial,
  };
}

function buildTargetSegments(count: number, colors: string[]): RingSegment[] {
  const segs: RingSegment[] = [];
  const step = (Math.PI * 2) / count;
  const pad = 0.035;
  for (let i = 0; i < count; i++) {
    segs.push({
      id: `tgt-seg-${i + 1}`,
      startAngle: i * step + pad,
      endAngle: (i + 1) * step - pad,
      color: colors[i % colors.length],
      hp: 1,
      maxHp: 1,
      orderNumber: i + 1,
      broken: false,
      flash: 0,
    });
  }
  return segs;
}

function buildShatterSegments(ringId: string, count: number, hp: number, color: string): RingSegment[] {
  const segs: RingSegment[] = [];
  const step = (Math.PI * 2) / count;
  const pad = 0.04;
  for (let i = 0; i < count; i++) {
    segs.push({
      id: `${ringId}-seg-${i + 1}`,
      startAngle: i * step + pad,
      endAngle: (i + 1) * step - pad,
      color,
      hp,
      maxHp: hp,
      broken: false,
      flash: 0,
    });
  }
  return segs;
}

function buildColorMatchSegments(colors: string[]): RingSegment[] {
  const segs: RingSegment[] = [];
  const step = (Math.PI * 2) / colors.length;
  const pad = 0.028;
  for (let i = 0; i < colors.length; i++) {
    segs.push({
      id: `clr-seg-${i + 1}`,
      startAngle: i * step + pad,
      endAngle: (i + 1) * step - pad,
      color: colors[i],
      hp: 1,
      maxHp: 1,
      broken: false,
      flash: 0,
    });
  }
  return segs;
}

function buildPortalWallSegments(): RingSegment[] {
  // 8 slots around the circle: 4 solid wall arcs alternating with 2 colour-matched portal pairs (4 portal arcs)
  const segs: RingSegment[] = [];
  const total = 8;
  const step = (Math.PI * 2) / total;
  const pad = 0.03;

  const slots: Array<{
    isPortal?: boolean;
    pairId?: string;
    role?: 'a' | 'b';
    color: string;
    maxUses?: number;
  }> = [
    { isPortal: true, pairId: 'p1', role: 'a', color: '#38BDF8', maxUses: 3 },
    { color: '#64748B' },
    { isPortal: true, pairId: 'p2', role: 'a', color: '#F472B6', maxUses: 3 },
    { color: '#64748B' },
    { isPortal: true, pairId: 'p1', role: 'b', color: '#38BDF8', maxUses: 3 },
    { color: '#64748B' },
    { isPortal: true, pairId: 'p2', role: 'b', color: '#F472B6', maxUses: 3 },
    { color: '#64748B' },
  ];

  slots.forEach((slot, i) => {
    segs.push({
      id: `portal-seg-${i + 1}`,
      startAngle: i * step + pad,
      endAngle: (i + 1) * step - pad,
      color: slot.color,
      hp: slot.isPortal ? slot.maxUses ?? 3 : 999,
      maxHp: slot.isPortal ? slot.maxUses ?? 3 : 999,
      broken: false,
      flash: 0,
      isPortal: slot.isPortal,
      portalPairId: slot.pairId,
      portalRole: slot.role,
      usesLeft: slot.maxUses,
      maxUses: slot.maxUses,
    });
  });

  return segs;
}

export const GAME_MODES: GameModeDefinition[] = [
  {
    id: 'classic',
    name: 'Classic',
    shortDesc: 'Koncentryczne kręgi z przerwami, pękają przy ucieczce',
    accent: '#38BDF8',
    defaultDuration: 15,
    createScene: () => {
      const ringColors = ['#38BDF8', '#A78BFA', '#F472B6', '#FB923C', '#FACC15'];
      const rings: SceneObject[] = ringColors.map((color, idx) =>
        makeObj({
          id: `classic-ring-${idx + 1}`,
          type: 'ring',
          label: `Krąg ${idx + 1}`,
          x: 540,
          y: 960,
          radius: 170 + idx * 72,
          thickness: 14,
          gapAngle: 0.68 - idx * 0.04,
          gapCenter: idx * 1.18,
          rotationSpeed: (idx % 2 === 0 ? 1 : -1) * (0.95 + idx * 0.14),
          color,
          elasticity: 1.03,
          breakable: true,
        })
      );
      return {
        physics: {
          ballSize: 20,
          ballSpeed: 640,
          gravity: 700,
          bounceForce: 1.02,
          elasticity: 1.0,
          numberOfBalls: 1,
          spawnRate: 0,
          ballAcceleration: 0.015,
        },
        visual: {
          ...VISUAL_PRESETS.neon.visual,
          ballPalette: ['#FFFFFF', '#38BDF8'],
          accentColor: '#38BDF8',
          trailLength: 20,
          hookText: 'Czy kulka przebije wszystkie kręgi?',
          showCounterHud: true,
        },
        objects: [
          ...rings,
          makeObj({
            id: 'emitter-classic',
            type: 'ball_emitter',
            label: 'Start kulki',
            x: 540,
            y: 920,
            emitterCount: 1,
            emitterSpeed: 640,
            emitterSpread: Math.PI * 2,
            color: '#FFFFFF',
          }),
        ],
      };
    },
  },
  {
    id: 'accumulation',
    name: 'Accumulation',
    shortDesc: 'Czas na ucieczkę zanim kulka zamarznie jako przeszkoda',
    accent: '#34D399',
    defaultDuration: 20,
    createScene: () => ({
      physics: {
        ballSize: 24,
        ballSpeed: 640,
        gravity: 720,
        bounceForce: 1.01,
        elasticity: 0.96,
        friction: 0.006,
        numberOfBalls: 1,
        spawnRate: 0,
        maxBalls: 40,
        freezeTimeSec: 3.2,
      },
      visual: {
        ...VISUAL_PRESETS.glass.visual,
        backgroundColor: '#071217',
        backgroundColor2: '#0F252F',
        ballPalette: ['#34D399', '#38BDF8', '#FBBF24', '#F472B6', '#A78BFA'],
        accentColor: '#34D399',
        trailLength: 16,
        motionBlur: 0.14,
        hookText: 'Czy ostatnia kulka ucieknie?',
        showCounterHud: true,
      },
      objects: [
        makeObj({
          id: 'acc-ring-1',
          type: 'ring',
          label: 'Krąg wewnętrzny',
          x: 540,
          y: 960,
          radius: 260,
          thickness: 14,
          gapAngle: 0.62,
          gapCenter: 0.2,
          rotationSpeed: 0.85,
          color: '#34D399',
          elasticity: 1.02,
          breakable: false,
        }),
        makeObj({
          id: 'acc-ring-2',
          type: 'ring',
          label: 'Krąg główny',
          x: 540,
          y: 960,
          radius: 420,
          thickness: 16,
          gapAngle: 0.56,
          gapCenter: Math.PI,
          rotationSpeed: -0.65,
          color: '#38BDF8',
          elasticity: 1.02,
          breakable: false,
        }),
        makeObj({
          id: 'emitter-acc',
          type: 'ball_emitter',
          label: 'Emiter kulek',
          x: 540,
          y: 900,
          emitterCount: 1,
          emitterSpeed: 640,
          emitterSpread: Math.PI * 2,
          color: '#34D399',
        }),
      ],
    }),
  },
  {
    id: 'multiply',
    name: 'Multiply',
    shortDesc: 'Ucieczka przez lukę mnoży kolejne kulki w chaosie',
    accent: '#F472B6',
    defaultDuration: 15,
    createScene: () => {
      const colors = ['#F472B6', '#C084FC', '#38BDF8', '#FACC15'];
      const rings = colors.map((color, idx) =>
        makeObj({
          id: `mul-ring-${idx + 1}`,
          type: 'ring',
          label: `Krąg mnożenia ${idx + 1}`,
          x: 540,
          y: 960,
          radius: 185 + idx * 82,
          thickness: 13,
          gapAngle: 0.68,
          gapCenter: idx * 1.45,
          rotationSpeed: (idx % 2 === 0 ? 1 : -1) * (1.05 + idx * 0.16),
          color,
          elasticity: 1.02,
          breakable: false,
        })
      );
      return {
        physics: {
          ballSize: 17,
          ballSpeed: 680,
          gravity: 720,
          bounceForce: 1.03,
          elasticity: 0.99,
          numberOfBalls: 1,
          multiplyFactor: 3,
          maxBalls: 220,
          spawnRate: 0,
        },
        visual: {
          ...VISUAL_PRESETS.neon.visual,
          ballPalette: ['#F472B6', '#FB7185', '#C084FC', '#38BDF8', '#FACC15'],
          accentColor: '#F472B6',
          trailLength: 14,
          glowIntensity: 1.35,
          hookText: 'Ucieczka = więcej kulek',
        },
        objects: [
          ...rings,
          makeObj({
            id: 'emitter-mul',
            type: 'ball_emitter',
            label: 'Startowa kulka',
            x: 540,
            y: 920,
            emitterCount: 1,
            emitterSpeed: 680,
            emitterSpread: Math.PI * 2,
            color: '#F472B6',
          }),
        ],
      };
    },
  },
  {
    id: 'lines',
    name: 'Lines',
    shortDesc: 'Każdy punkt odbicia łączy się linią w geometryczną sieć',
    accent: '#FBBF24',
    defaultDuration: 15,
    createScene: () => ({
      physics: {
        ballSize: 22,
        ballSpeed: 880,
        gravity: 360,
        bounceForce: 1.01,
        elasticity: 1.01,
        numberOfBalls: 1,
        spawnRate: 0,
        ballAcceleration: 0.01,
      },
      visual: {
        ...VISUAL_PRESETS.neon.visual,
        backgroundStyle: 'solid',
        backgroundColor: '#07090F',
        backgroundColor2: '#0E121C',
        ballPalette: ['#FBBF24', '#38BDF8', '#F472B6', '#34D399'],
        accentColor: '#FBBF24',
        trailLength: 22,
        motionBlur: 0.04,
        glowIntensity: 1.15,
        hookText: 'Geometria rysowana odbiciami',
      },
      objects: [
        makeObj({
          id: 'ring-lines',
          type: 'ring',
          label: 'Okrąg geometryczny',
          x: 540,
          y: 960,
          radius: 440,
          thickness: 12,
          gapAngle: 0,
          rotationSpeed: 0,
          color: '#E2E8F0',
          elasticity: 1.01,
        }),
        makeObj({
          id: 'emitter-lines',
          type: 'ball_emitter',
          label: 'Start kulki',
          x: 410,
          y: 780,
          emitterCount: 1,
          emitterSpeed: 880,
          emitterSpread: Math.PI * 2,
          color: '#FBBF24',
        }),
      ],
    }),
  },
  {
    id: 'paint',
    name: 'Paint',
    shortDesc: 'Tęczowy ślad maluje koło z licznikiem pokrycia w %',
    accent: '#A78BFA',
    defaultDuration: 20,
    createScene: () => ({
      physics: {
        ballSize: 42,
        ballSpeed: 940,
        gravity: 340,
        bounceForce: 1.01,
        elasticity: 1.01,
        numberOfBalls: 1,
        spawnRate: 0,
        ballAcceleration: 0.01,
      },
      visual: {
        ...VISUAL_PRESETS.neon.visual,
        backgroundStyle: 'solid',
        backgroundColor: '#0A0B10',
        ballPalette: ['#FF4D6D', '#FFBE0B', '#06D6A0', '#38BDF8', '#A78BFA', '#FB923C'],
        accentColor: '#A78BFA',
        trailLength: 26,
        motionBlur: 0,
        glowIntensity: 0.9,
        hookText: 'Czy zamaluje 100% koła?',
        showCounterHud: true,
      },
      objects: [
        makeObj({
          id: 'ring-paint',
          type: 'ring',
          label: 'Okrągłe płótno',
          x: 540,
          y: 960,
          radius: 440,
          thickness: 14,
          gapAngle: 0,
          rotationSpeed: 0,
          color: '#E2E8F0',
          elasticity: 1.01,
        }),
        makeObj({
          id: 'emitter-paint',
          type: 'ball_emitter',
          label: 'Pędzel',
          x: 540,
          y: 900,
          emitterCount: 1,
          emitterSpeed: 940,
          emitterSpread: Math.PI * 2,
          color: '#A78BFA',
        }),
      ],
    }),
  },
  {
    id: 'target',
    name: 'Target',
    shortDesc: 'Trafiaj ponumerowane segmenty ściany w kolejności',
    accent: '#FB7185',
    defaultDuration: 20,
    createScene: () => ({
      physics: {
        ballSize: 24,
        ballSpeed: 760,
        gravity: 480,
        bounceForce: 1.01,
        elasticity: 1.01,
        numberOfBalls: 1,
        spawnRate: 0,
        ballAcceleration: 0.01,
      },
      visual: {
        ...VISUAL_PRESETS.neon.visual,
        backgroundColor: '#090C14',
        backgroundColor2: '#171329',
        ballPalette: ['#FFFFFF', '#FB7185'],
        accentColor: '#FB7185',
        trailLength: 22,
        hookText: 'Traf wszystkie po kolei!',
        showCounterHud: true,
      },
      objects: [
        makeObj({
          id: 'ring-target',
          type: 'ring',
          label: 'Pierścień celów 1-10',
          x: 540,
          y: 960,
          radius: 425,
          thickness: 26,
          gapAngle: 0,
          rotationSpeed: 0.35,
          color: '#FB7185',
          elasticity: 1.02,
          segments: buildTargetSegments(10, [
            '#FB7185',
            '#FB923C',
            '#FACC15',
            '#4ADE80',
            '#2DD4BF',
            '#38BDF8',
            '#818CF8',
            '#C084FC',
            '#F472B6',
            '#F87171',
          ]),
        }),
        makeObj({
          id: 'emitter-tgt',
          type: 'ball_emitter',
          label: 'Start kulki',
          x: 540,
          y: 960,
          emitterCount: 1,
          emitterSpeed: 760,
          emitterSpread: Math.PI * 2,
          color: '#FFFFFF',
        }),
      ],
    }),
  },
  {
    id: 'grow',
    name: 'Grow',
    shortDesc: 'Kulka rośnie z każdym odbiciem aż wypełni krąg',
    accent: '#FB923C',
    defaultDuration: 15,
    createScene: () => ({
      physics: {
        ballSize: 16,
        ballSpeed: 720,
        gravity: 560,
        bounceForce: 1.01,
        elasticity: 1.01,
        numberOfBalls: 1,
        growRate: 4.5,
        maxBallRadius: 418,
      },
      visual: {
        ...VISUAL_PRESETS.sunset.visual,
        ballPalette: ['#FB923C', '#FACC15', '#F43F5E'],
        accentColor: '#FB923C',
        glowIntensity: 1.35,
        trailLength: 20,
        hookText: 'Czy wypełni cały krąg?',
      },
      objects: [
        makeObj({
          id: 'ring-grow',
          type: 'ring',
          label: 'Arena zamknięta',
          x: 540,
          y: 960,
          radius: 430,
          thickness: 16,
          gapAngle: 0,
          rotationSpeed: 0,
          color: '#FED7AA',
          elasticity: 1.02,
        }),
        makeObj({
          id: 'emitter-grow',
          type: 'ball_emitter',
          label: 'Kulka rosnąca',
          x: 540,
          y: 880,
          emitterCount: 1,
          emitterSpeed: 720,
          emitterSpread: Math.PI * 2,
          color: '#FB923C',
        }),
      ],
    }),
  },
  {
    id: 'shatter',
    name: 'Shatter',
    shortDesc: 'Ściany z segmentów z HP pękają i rozpadają się',
    accent: '#22D3EE',
    defaultDuration: 20,
    createScene: () => ({
      physics: {
        ballSize: 22,
        ballSpeed: 840,
        gravity: 480,
        bounceForce: 1.02,
        elasticity: 1.02,
        numberOfBalls: 1,
        spawnRate: 0,
      },
      visual: {
        ...VISUAL_PRESETS.glass.visual,
        backgroundColor: '#070D18',
        backgroundColor2: '#111C33',
        ballPalette: ['#FFFFFF', '#22D3EE'],
        accentColor: '#22D3EE',
        screenShake: 1.1,
        particleIntensity: 1.5,
        hookText: 'Przebij wszystkie segmenty!',
      },
      objects: [
        makeObj({
          id: 'shat-ring-1',
          type: 'ring',
          label: 'Mur wewnętrzny',
          x: 540,
          y: 960,
          radius: 215,
          thickness: 22,
          gapAngle: 0,
          rotationSpeed: 0.45,
          color: '#22D3EE',
          elasticity: 1.03,
          segments: buildShatterSegments('sr1', 8, 2, '#22D3EE'),
        }),
        makeObj({
          id: 'shat-ring-2',
          type: 'ring',
          label: 'Mur środkowy',
          x: 540,
          y: 960,
          radius: 320,
          thickness: 22,
          gapAngle: 0,
          rotationSpeed: -0.35,
          color: '#818CF8',
          elasticity: 1.03,
          segments: buildShatterSegments('sr2', 10, 3, '#818CF8'),
        }),
        makeObj({
          id: 'shat-ring-3',
          type: 'ring',
          label: 'Mur zewnętrzny',
          x: 540,
          y: 960,
          radius: 425,
          thickness: 24,
          gapAngle: 0,
          rotationSpeed: 0.25,
          color: '#F472B6',
          elasticity: 1.03,
          segments: buildShatterSegments('sr3', 12, 4, '#F472B6'),
        }),
        makeObj({
          id: 'emitter-shatter',
          type: 'ball_emitter',
          label: 'Kulka burząca',
          x: 540,
          y: 960,
          emitterCount: 1,
          emitterSpeed: 840,
          emitterSpread: Math.PI * 2,
          color: '#FFFFFF',
        }),
      ],
    }),
  },
  {
    id: 'color',
    name: 'Color Match',
    shortDesc: 'Kulka zmienia kolor i niszczy pasujący segment ściany',
    accent: '#C084FC',
    defaultDuration: 20,
    createScene: () => {
      const colors = [
        '#F43F5E',
        '#FB923C',
        '#FACC15',
        '#4ADE80',
        '#22D3EE',
        '#60A5FA',
        '#C084FC',
        '#F472B6',
      ];
      return {
        physics: {
          ballSize: 26,
          ballSpeed: 760,
          gravity: 500,
          bounceForce: 1.02,
          elasticity: 1.02,
          numberOfBalls: 1,
        },
        visual: {
          ...VISUAL_PRESETS.neon.visual,
          backgroundStyle: 'pulse',
          backgroundColor: '#0A0714',
          backgroundColor2: '#1A1130',
          ballPalette: colors,
          accentColor: '#C084FC',
          glowIntensity: 1.4,
          trailLength: 22,
          hookText: 'Dopasuj kolor i ucieknij!',
        },
        objects: [
          makeObj({
            id: 'ring-color-match',
            type: 'ring',
            label: 'Pierścień kolorów',
            x: 540,
            y: 960,
            radius: 425,
            thickness: 26,
            gapAngle: 0,
            rotationSpeed: 0.4,
            color: '#C084FC',
            elasticity: 1.02,
            segments: buildColorMatchSegments(colors),
          }),
          makeObj({
            id: 'emitter-color',
            type: 'ball_emitter',
            label: 'Start kulki',
            x: 540,
            y: 940,
            emitterCount: 1,
            emitterSpeed: 760,
            emitterSpread: Math.PI * 2,
            color: '#F43F5E',
          }),
        ],
      };
    },
  },
  {
    id: 'portal',
    name: 'Portal',
    shortDesc: 'Pary portali na ścianie teleportują i pękają po użyciu',
    accent: '#60A5FA',
    defaultDuration: 15,
    createScene: () => ({
      physics: {
        ballSize: 24,
        ballSpeed: 760,
        gravity: 520,
        bounceForce: 1.01,
        elasticity: 1.01,
        numberOfBalls: 1,
        portalBoost: 1.08,
        spawnRate: 0,
        maxBalls: 20,
      },
      visual: {
        ...VISUAL_PRESETS.neon.visual,
        backgroundColor: '#070A12',
        backgroundColor2: '#11162B',
        ballPalette: ['#FFFFFF', '#38BDF8', '#F472B6'],
        accentColor: '#60A5FA',
        trailLength: 24,
        glowIntensity: 1.35,
        hookText: 'Rozbij portale, by uciec!',
      },
      objects: [
        makeObj({
          id: 'ring-portal-wall',
          type: 'ring',
          label: 'Pierścień z portalami',
          x: 540,
          y: 960,
          radius: 425,
          thickness: 24,
          gapAngle: 0,
          rotationSpeed: 0.3,
          color: '#64748B',
          elasticity: 1.02,
          segments: buildPortalWallSegments(),
        }),
        makeObj({
          id: 'emitter-portal',
          type: 'ball_emitter',
          label: 'Emiter',
          x: 540,
          y: 920,
          emitterCount: 1,
          emitterSpeed: 760,
          emitterSpread: Math.PI * 2,
          color: '#FFFFFF',
        }),
      ],
    }),
  },
  {
    id: 'math',
    name: 'Math',
    shortDesc: 'Bramki x2, +4, /2 i +6 mnożą spadające kulki',
    accent: '#4ADE80',
    defaultDuration: 15,
    createScene: () => ({
      physics: {
        ballSize: 16,
        ballSpeed: 320,
        gravity: 820,
        bounceForce: 0.92,
        elasticity: 0.9,
        numberOfBalls: 6,
        maxBalls: 320,
        spawnRate: 0.5,
      },
      visual: {
        ...VISUAL_PRESETS.minimal.visual,
        backgroundStyle: 'gradient',
        backgroundColor: '#0A1016',
        backgroundColor2: '#131C26',
        ballPalette: ['#4ADE80', '#38BDF8', '#FACC15', '#FB923C'],
        accentColor: '#4ADE80',
        trailLength: 14,
        hookText: 'Ile kulek dotrze na dół?',
      },
      objects: [
        makeObj({
          id: 'emitter-math-l',
          type: 'ball_emitter',
          label: 'Wejście lewe',
          x: 340,
          y: 280,
          emitterCount: 3,
          emitterSpeed: 220,
          emitterSpread: 0.9,
          color: '#38BDF8',
        }),
        makeObj({
          id: 'emitter-math-r',
          type: 'ball_emitter',
          label: 'Wejście prawe',
          x: 740,
          y: 280,
          emitterCount: 3,
          emitterSpeed: 220,
          emitterSpread: 0.9,
          color: '#4ADE80',
        }),
        makeObj({
          id: 'gate-mul2',
          type: 'math_gate',
          label: 'Bramka x2',
          x: 340,
          y: 610,
          width: 280,
          height: 76,
          mathOp: 'mul',
          mathValue: 2,
          color: '#38BDF8',
        }),
        makeObj({
          id: 'gate-add4',
          type: 'math_gate',
          label: 'Bramka +4',
          x: 740,
          y: 610,
          width: 280,
          height: 76,
          mathOp: 'add',
          mathValue: 4,
          color: '#4ADE80',
        }),
        makeObj({
          id: 'div-wall',
          type: 'wall',
          label: 'Rozdzielacz',
          x: 540,
          y: 860,
          width: 24,
          height: 170,
          color: '#CBD5E1',
          elasticity: 0.95,
        }),
        makeObj({
          id: 'gate-div2',
          type: 'math_gate',
          label: 'Bramka /2',
          x: 320,
          y: 1120,
          width: 280,
          height: 76,
          mathOp: 'div',
          mathValue: 2,
          color: '#F87171',
        }),
        makeObj({
          id: 'gate-add6',
          type: 'math_gate',
          label: 'Bramka +6',
          x: 760,
          y: 1120,
          width: 280,
          height: 76,
          mathOp: 'add',
          mathValue: 6,
          color: '#A78BFA',
        }),
        makeObj({
          id: 'floor-math',
          type: 'wall',
          label: 'Meta',
          x: 540,
          y: 1620,
          width: 820,
          height: 24,
          color: '#E2E8F0',
          elasticity: 0.72,
        }),
      ],
    }),
  },
];

export function getModeDefinition(modeId: GameModeId): GameModeDefinition {
  return GAME_MODES.find((m) => m.id === modeId) ?? GAME_MODES[0];
}

export function createProjectForMode(modeId: GameModeId, seed?: number): ProjectScene {
  const def = getModeDefinition(modeId);
  const preset = def.createScene();
  return {
    id: `scene-${modeId}-${Date.now()}`,
    name: `ViralBalls - ${def.name}`,
    mode: modeId,
    physics: createDefaultPhysics({
      ...preset.physics,
      ...(seed !== undefined ? { seed } : {}),
    }),
    visual: createDefaultVisual(preset.visual),
    audio: createDefaultAudio(),
    exportConfig: createDefaultExportConfig({ durationSec: def.defaultDuration }),
    objects: preset.objects.map((o) => ({
      ...o,
      ...(o.segments ? { segments: o.segments.map((s) => ({ ...s })) } : {}),
    })),
    updatedAt: Date.now(),
  };
}

export function createTemplateObject(type: SceneObject['type'], existingCount: number): SceneObject {
  const id = `${type}-${Date.now()}-${existingCount}`;
  const cx = 540 + ((existingCount % 3) - 1) * 90;
  const cy = 960 + ((existingCount % 4) - 1.5) * 80;
  switch (type) {
    case 'ball_emitter':
      return makeObj({
        id,
        type,
        label: `Emiter ${existingCount + 1}`,
        x: cx,
        y: 360,
        emitterCount: 3,
        emitterSpeed: 520,
        emitterSpread: 1.8,
        color: '#38BDF8',
      });
    case 'wall':
      return makeObj({
        id,
        type,
        label: `Ściana ${existingCount + 1}`,
        x: cx,
        y: cy,
        width: 260,
        height: 24,
        color: '#CBD5E1',
        elasticity: 0.96,
      });
    case 'platform':
      return makeObj({
        id,
        type,
        label: `Platforma ${existingCount + 1}`,
        x: cx,
        y: cy,
        width: 300,
        height: 18,
        angle: 0.2,
        color: '#FBBF24',
        elasticity: 1.05,
      });
    case 'spinner':
      return makeObj({
        id,
        type,
        label: `Wirnik ${existingCount + 1}`,
        x: cx,
        y: cy,
        width: 220,
        height: 18,
        rotationSpeed: 1.4,
        color: '#F97316',
        elasticity: 1.04,
      });
    case 'spike':
      return makeObj({
        id,
        type,
        label: `Kolce ${existingCount + 1}`,
        x: cx,
        y: cy,
        width: 120,
        height: 36,
        color: '#EF4444',
        elasticity: 0.9,
      });
    case 'target':
      return makeObj({
        id,
        type,
        label: `Cel ${existingCount + 1}`,
        x: cx,
        y: cy,
        radius: 50,
        points: 100,
        color: '#FB7185',
      });
    case 'portal':
      return makeObj({
        id,
        type,
        label: `Portal ${existingCount + 1}`,
        x: cx,
        y: cy,
        radius: 68,
        portalPairId: 'pair-1',
        portalRole: existingCount % 2 === 0 ? 'a' : 'b',
        color: existingCount % 2 === 0 ? '#38BDF8' : '#FB923C',
      });
    case 'math_gate':
      return makeObj({
        id,
        type,
        label: `Bramka +3`,
        x: cx,
        y: cy,
        width: 250,
        height: 70,
        mathOp: 'add',
        mathValue: 3,
        color: '#4ADE80',
      });
    case 'shatter_block':
      return makeObj({
        id,
        type,
        label: `Blok ${existingCount + 1}`,
        x: cx,
        y: cy,
        width: 140,
        height: 56,
        hp: 3,
        maxHp: 3,
        color: '#22D3EE',
        elasticity: 1.02,
      });
    case 'ring':
      return makeObj({
        id,
        type,
        label: `Pierścień ${existingCount + 1}`,
        x: 540,
        y: 960,
        radius: 340,
        thickness: 14,
        gapAngle: 0.65,
        gapCenter: 0,
        rotationSpeed: 0.85,
        color: '#38BDF8',
        elasticity: 1.02,
        breakable: true,
      });
  }
}
