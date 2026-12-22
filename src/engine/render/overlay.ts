import { css, RGB } from '../color';
import { TAU } from '../rings';
import { ProjectScene, SceneObject, WORLD_HEIGHT, WORLD_WIDTH } from '../types';
import { Palette } from './palette';
import { Ctx } from './surface';

/** Areas that TikTok, Reels and Shorts cover with their own buttons and texts. */
export function drawSafeZones(ctx: Ctx, palette: Palette, font: string): void {
  const color: RGB = palette.light ? [20, 20, 24] : [255, 255, 255];
  const zones: Array<[string, number, number, number, number]> = [
    ['Górny pasek', 0, 0, WORLD_WIDTH, 150],
    ['Przyciski', WORLD_WIDTH - 140, 860, 140, 690],
    ['Opis i nawigacja', 0, 1550, WORLD_WIDTH, 370],
  ];
  ctx.save();
  ctx.lineWidth = 2;
  for (const [label, x, y, w, h] of zones) {
    ctx.fillStyle = css(color, 0.07);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = css(color, 0.35);
    ctx.setLineDash([12, 10]);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.fillStyle = css(color, 0.6);
    ctx.font = `500 26px ${font}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.save();
    if (w < 200) {
      ctx.translate(x + w - 24, y + 20);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(label, 0, 0);
    } else {
      ctx.fillText(label, x + 24, y + 20);
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawGrid(ctx: Ctx, palette: Palette): void {
  ctx.save();
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= WORLD_WIDTH; x += 90) {
    ctx.strokeStyle = css(palette.text, x === WORLD_WIDTH / 2 ? 0.28 : 0.09);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD_HEIGHT);
    ctx.stroke();
  }
  for (let y = 60; y <= WORLD_HEIGHT; y += 90) {
    ctx.strokeStyle = css(palette.text, y === WORLD_HEIGHT / 2 ? 0.28 : 0.09);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_WIDTH, y);
    ctx.stroke();
  }
  ctx.restore();
}

function outline(ctx: Ctx, obj: SceneObject, pad: number): void {
  ctx.beginPath();
  if (obj.type === 'ring') {
    ctx.arc(obj.x, obj.y, (obj.radius ?? 200) + (obj.thickness ?? 12) / 2 + pad, 0, TAU);
  } else if (obj.type === 'target' || obj.type === 'portal') {
    ctx.arc(obj.x, obj.y, (obj.radius ?? 44) + pad, 0, TAU);
  } else if (obj.type === 'ball_emitter') {
    ctx.arc(obj.x, obj.y, 34 + pad, 0, TAU);
  } else {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    ctx.rotate(obj.angle);
    ctx.roundRect(-obj.width / 2 - pad, -obj.height / 2 - pad, obj.width + pad * 2, obj.height + pad * 2, 12);
    ctx.restore();
  }
}

/** Marks that only exist while the scene is being edited. */
export function drawEditor(
  ctx: Ctx,
  scene: ProjectScene,
  palette: Palette,
  selectedId: string | null,
  hoverId: string | null,
  pixel: number
): void {
  ctx.save();
  for (const obj of scene.objects) {
    if (obj.enabled === false) continue;
    if (obj.type === 'ball_emitter') {
      ctx.strokeStyle = css(palette.text, 0.8);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, 34, 0, TAU);
      ctx.moveTo(obj.x - 12, obj.y);
      ctx.lineTo(obj.x + 12, obj.y);
      ctx.moveTo(obj.x, obj.y - 12);
      ctx.lineTo(obj.x, obj.y + 12);
      ctx.stroke();
    }
    const selected = obj.id === selectedId;
    if (!selected && obj.id !== hoverId) continue;
    outline(ctx, obj, 10);
    ctx.strokeStyle = css(palette.text, selected ? 1 : 0.45);
    ctx.lineWidth = (selected ? 2 : 1.5) * pixel;
    ctx.stroke();
    if (selected) {
      ctx.fillStyle = css(palette.text);
      ctx.beginPath();
      ctx.arc(obj.x, obj.y, 4 * pixel, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}
