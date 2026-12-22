import { ARENA_X, ARENA_Y, ExportConfig, ProjectScene, WORLD_HEIGHT, WORLD_WIDTH } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextSlot {
  x: number;
  /** Baseline of the last line for `bottom`, middle of the block for `middle`, top edge for `top`. */
  y: number;
  anchor: 'top' | 'middle' | 'bottom';
  align: 'left' | 'center' | 'right';
  maxWidth: number;
}

/** The part of the world a clip shows and where its texts go. */
export interface Framing {
  view: Rect;
  hook: TextSlot;
  counter: TextSlot;
}

/** Box around everything that belongs to the scene. */
function contentBox(scene: ProjectScene): { x0: number; y0: number; x1: number; y1: number } {
  if (scene.physics.frameWalls) return { x0: 0, y0: 0, x1: WORLD_WIDTH, y1: WORLD_HEIGHT };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const o of scene.objects) {
    if (o.enabled === false || o.type === 'ball_emitter') continue;
    const round = o.type === 'ring' || o.type === 'target' || o.type === 'portal';
    const r = (o.radius ?? 0) + (o.type === 'ring' ? (o.thickness ?? 12) / 2 : 0);
    const cos = Math.abs(Math.cos(o.angle));
    const sin = Math.abs(Math.sin(o.angle));
    const hw = round ? r : (o.width * cos + o.height * sin) / 2;
    const hh = round ? r : (o.width * sin + o.height * cos) / 2;
    x0 = Math.min(x0, o.x - hw);
    x1 = Math.max(x1, o.x + hw);
    y0 = Math.min(y0, o.y - hh);
    y1 = Math.max(y1, o.y + hh);
  }
  if (!Number.isFinite(x0)) return { x0: ARENA_X - 430, x1: ARENA_X + 430, y0: ARENA_Y - 430, y1: ARENA_Y + 430 };
  return { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(WORLD_WIDTH, x1), y1: Math.min(WORLD_HEIGHT, y1) };
}

export function framingFor(scene: ProjectScene, aspect: ExportConfig['aspectRatio']): Framing {
  const box = contentBox(scene);
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const cx = (box.x0 + box.x1) / 2;

  if (aspect === '1:1') {
    // Hook and counter share one row above the arena.
    const row = 176;
    const side = Math.max(h + row + 64, w + 128);
    const y = box.y1 + 64 - side + Math.max(0, side - h - row - 64) / 2;
    const x = cx - side / 2;
    return {
      view: { x, y, w: side, h: side },
      hook: { x: x + 60, y: y + 56, anchor: 'top', align: 'left', maxWidth: side * 0.56 },
      counter: { x: x + side - 60, y: y + 44, anchor: 'top', align: 'right', maxWidth: side * 0.3 },
    };
  }

  if (aspect === '16:9') {
    // Texts sit left and right of the arena.
    const height = Math.max(h + 128, ((w + 2 * 330) * 9) / 16);
    const width = (height * 16) / 9;
    const x = cx - width / 2;
    const y = (box.y0 + box.y1) / 2 - height / 2;
    const room = (width - w) / 2 - 120;
    const middle = y + height / 2;
    return {
      view: { x, y, w: width, h: height },
      hook: { x: x + 72, y: middle, anchor: 'middle', align: 'left', maxWidth: room },
      counter: { x: x + width - 72, y: middle, anchor: 'middle', align: 'right', maxWidth: room },
    };
  }

  // Vertical clips keep the texts below the buttons that apps draw over the top edge.
  const bottom = Math.min(490, Math.max(420, box.y0 - 46));
  return {
    view: { x: 0, y: 0, w: WORLD_WIDTH, h: WORLD_HEIGHT },
    hook: { x: WORLD_WIDTH / 2, y: bottom - 214, anchor: 'bottom', align: 'center', maxWidth: 840 },
    counter: { x: WORLD_WIDTH / 2, y: bottom, anchor: 'bottom', align: 'center', maxWidth: 840 },
  };
}
