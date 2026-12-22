import { css, mix } from '../color';
import { counterOf } from '../counter';
import { ProjectScene, SimulationState } from '../types';
import { Framing, TextSlot } from '../view';
import { Palette } from './palette';
import { Ctx } from './surface';

/** Breaks a text into lines of similar length. */
function wrap(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const fits = (width: number): string[] | null => {
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  const natural = fits(maxWidth) ?? [];
  if (natural.length < 2) return natural;
  // The narrowest width that still gives the same number of lines.
  let low = maxWidth * 0.4;
  let high = maxWidth;
  for (let i = 0; i < 8; i++) {
    const middle = (low + high) / 2;
    const lines = fits(middle) ?? [];
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length <= natural.length && widest <= maxWidth) high = middle;
    else low = middle;
  }
  return fits(high) ?? natural;
}

function drawHook(ctx: Ctx, text: string, slot: TextSlot, palette: Palette, font: string): void {
  let size = 64;
  let lines: string[] = [];
  for (; size >= 40; size -= 4) {
    ctx.font = `600 ${size}px ${font}`;
    lines = wrap(ctx, text, slot.maxWidth);
    const widest = Math.max(0, ...lines.map((l) => ctx.measureText(l).width));
    if (lines.length <= (slot.anchor === 'middle' ? 5 : 2) && widest <= slot.maxWidth) break;
  }
  const leading = size * 1.1;
  const block = leading * (lines.length - 1);
  const first =
    slot.anchor === 'bottom' ? slot.y - block : slot.anchor === 'middle' ? slot.y - block / 2 + size * 0.34 : slot.y + size * 0.76;
  ctx.textAlign = slot.align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = css(palette.text);
  lines.forEach((line, i) => ctx.fillText(line, slot.x, first + i * leading));
}

function drawCounter(ctx: Ctx, state: SimulationState, scene: ProjectScene, slot: TextSlot, palette: Palette, font: string): void {
  const { value, label } = counterOf(state, scene);
  const word = /^\D+$/.test(value);
  const small = slot.anchor !== 'bottom';
  let size = word ? (small ? 84 : 112) : small ? 112 : 148;
  ctx.font = `700 ${size}px ${font}`;
  const wide = ctx.measureText(value).width;
  if (wide > slot.maxWidth) size *= slot.maxWidth / wide;
  const labelSize = small ? 38 : 42;
  const gap = labelSize * 1.24;
  const base =
    slot.anchor === 'bottom' ? slot.y - gap : slot.anchor === 'middle' ? slot.y + size * 0.36 - gap / 2 : slot.y + size * 0.74;

  ctx.textAlign = slot.align;
  ctx.textBaseline = 'alphabetic';
  ctx.save();
  const punch = 1 + state.stage.counterPunch * 0.16;
  ctx.translate(slot.x, base - size * 0.34);
  ctx.scale(punch, punch);
  ctx.font = `700 ${size}px ${font}`;
  ctx.fillStyle = css(mix(palette.text, palette.ball, Math.min(1, state.stage.counterPunch * 0.9)));
  ctx.fillText(value, 0, size * 0.34);
  ctx.restore();

  ctx.font = `500 ${labelSize}px ${font}`;
  ctx.fillStyle = css(palette.text, 0.72);
  ctx.fillText(label, slot.x, base + gap);
}

export function drawHud(
  ctx: Ctx,
  state: SimulationState,
  scene: ProjectScene,
  framing: Framing,
  palette: Palette,
  font: string
): void {
  const text = scene.visual.hookText.trim();
  if (scene.visual.showHookText && text) {
    // Without a counter the text moves into its place.
    const slot =
      !scene.visual.showCounterHud && framing.hook.anchor === 'bottom'
        ? { ...framing.hook, y: framing.counter.y - 40 }
        : framing.hook;
    drawHook(ctx, text, slot, palette, font);
  }
  if (scene.visual.showCounterHud) drawCounter(ctx, state, scene, framing.counter, palette, font);
}
