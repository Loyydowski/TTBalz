import { css, mix } from './color';
import { clamp } from './rings';
import { drawBalls, drawEchoes, drawStrings, drawTrails } from './render/balls';
import { Bloom } from './render/bloom';
import { drawHud } from './render/hud';
import { drawObjects } from './render/objects';
import { drawEditor, drawGrid, drawSafeZones } from './render/overlay';
import { PaintSheet } from './render/paint';
import { Palette, paletteFor } from './render/palette';
import { drawParticles } from './render/particles';
import { drawRings } from './render/rings';
import { Ctx } from './render/surface';
import { ARENA_X, ARENA_Y, ExportConfig, ProjectScene, SimulationState, WORLD_HEIGHT, WORLD_WIDTH } from './types';
import { framingFor, Framing, Rect } from './view';

/** One typeface for the interface and for the clips. */
export const CLIP_FONT = '"Gabarito", "Segoe UI", system-ui, sans-serif';

export interface RenderOptions {
  aspect?: ExportConfig['aspectRatio'];
  /** Editing always happens on the full vertical board, whatever the clip format is. */
  editing?: { selectedId: string | null; hoverId?: string | null } | null;
  safeZones?: boolean;
  /** Texts are left out of thumbnails. */
  texts?: boolean;
  /** Shows a custom part of the world instead of the clip frame. */
  view?: Rect;
}

function drawBackground(ctx: Ctx, view: Rect, state: SimulationState, scene: ProjectScene, palette: Palette): void {
  const { x, y, w, h } = view;
  ctx.fillStyle = css(palette.bg);
  ctx.fillRect(x, y, w, h);
  const style = scene.visual.backgroundStyle;
  const reach = Math.max(w, h) * 0.62;

  if (style === 'gradient') {
    const gradient = ctx.createLinearGradient(0, y, 0, y + h);
    gradient.addColorStop(0, css(palette.bg2));
    gradient.addColorStop(1, css(palette.bg));
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w, h);
  } else if (style === 'radial' || style === 'pulse' || style === 'grid') {
    const beat = style === 'pulse' ? clamp(0.35 + state.stage.pulse * 0.9, 0, 1) : 1;
    const gradient = ctx.createRadialGradient(ARENA_X, ARENA_Y, 0, ARENA_X, ARENA_Y, reach);
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      gradient.addColorStop(t, css(mix(palette.bg, palette.bg2, beat * (1 - t) ** 1.7)));
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, w, h);
  }
  if (style === 'grid') {
    ctx.beginPath();
    const step = 90;
    for (let gx = Math.ceil((x - ARENA_X) / step) * step + ARENA_X; gx < x + w; gx += step) {
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
    }
    for (let gy = Math.ceil((y - ARENA_Y) / step) * step + ARENA_Y; gy < y + h; gy += step) {
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = css(mix(palette.bg2, palette.text, 0.1), 0.55);
    ctx.stroke();
  }

  // The finale lights up the whole stage for a moment.
  if (state.stage.flash > 0.01) {
    const glow = ctx.createRadialGradient(ARENA_X, ARENA_Y, 0, ARENA_X, ARENA_Y, reach);
    const color = palette.ring(0.4, state.timeSec * 0.2);
    glow.addColorStop(0, css(color, 0.3 * state.stage.flash));
    glow.addColorStop(1, css(color, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, w, h);
  }
}

/** Draws clips on one canvas. Keeps its own buffers for glow and paint. */
export class StageRenderer {
  private bloom = new Bloom();
  private paint = new PaintSheet();

  constructor(private readonly ctx: Ctx) {}

  render(state: SimulationState, scene: ProjectScene, options: RenderOptions = {}): void {
    const { ctx } = this;
    const { width, height } = ctx.canvas;
    const editing = options.editing ?? null;
    const framing: Framing = framingFor(scene, editing ? '9:16' : (options.aspect ?? scene.exportConfig.aspectRatio));
    const view = options.view ?? framing.view;
    const scale = Math.min(width / view.w, height / view.h);
    const palette = paletteFor(scene.visual, state.colorTime);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const toView = () =>
      ctx.setTransform(
        scale,
        0,
        0,
        scale,
        (width - view.w * scale) / 2 - view.x * scale,
        (height - view.h * scale) / 2 - view.y * scale
      );
    toView();
    drawBackground(ctx, view, state, scene, palette);
    if (scene.visual.showGrid && editing) drawGrid(ctx, palette);

    const shake = scene.visual.screenShake;
    const focus = editing || options.view ? 1 : state.stage.focus;
    const zoom = focus * (1 + clamp(state.stage.zoom * shake * 0.35, -0.04, 0.09));
    ctx.translate(ARENA_X + state.stage.kickX * shake, ARENA_Y + state.stage.kickY * shake);
    ctx.scale(zoom, zoom);
    ctx.translate(-ARENA_X, -ARENA_Y);

    if (scene.physics.frameWalls && (view.w > WORLD_WIDTH + 1 || view.h > WORLD_HEIGHT + 1)) {
      ctx.strokeStyle = css(palette.text, 0.25);
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
    if (scene.mode === 'paint') {
      const ring = state.objects.find((o) => o.type === 'ring' && !o.broken);
      if (ring) this.paint.draw(ctx, state, palette, ring, scale);
    }
    drawEchoes(ctx, state, scene, palette);
    drawStrings(ctx, state, scene, palette);
    drawTrails(ctx, state, scene, palette);
    drawObjects(ctx, state, scene, palette, CLIP_FONT);
    drawRings(ctx, state, scene, palette, CLIP_FONT);
    drawParticles(ctx, state, scene, palette);
    drawBalls(ctx, state, scene, palette);

    if (!palette.light) {
      // Large bright areas would wash out the picture, so their light stays low.
      let area = scene.mode === 'paint' ? 0.75 : 0;
      for (const ball of state.balls) area = Math.max(area, Math.min(0.9, (ball.radius - 60) / 260));
      this.bloom.apply(ctx, palette.bg, scene.visual.glowIntensity * (1 - area));
    }

    toView();
    if (options.texts !== false) drawHud(ctx, state, scene, framing, palette, CLIP_FONT);
    if (options.safeZones) drawSafeZones(ctx, palette, CLIP_FONT);
    if (editing) drawEditor(ctx, scene, palette, editing.selectedId, editing.hoverId ?? null, 1 / scale);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
}

const renderers = new WeakMap<object, StageRenderer>();

/** Draws the full vertical frame; keeps one renderer per canvas. */
export function renderSimulationFrame(
  ctx: Ctx,
  state: SimulationState,
  scene: ProjectScene,
  options: { selectedObjectId?: string | null; editMode?: boolean; showSafeGuides?: boolean } = {}
): void {
  let renderer = renderers.get(ctx);
  if (!renderer) {
    renderer = new StageRenderer(ctx);
    renderers.set(ctx, renderer);
  }
  renderer.render(state, scene, {
    aspect: '9:16',
    editing: options.editMode ? { selectedId: options.selectedObjectId ?? null } : null,
    safeZones: options.showSafeGuides,
  });
}
