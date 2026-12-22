import { css, mix } from '../color';
import { TAU } from '../rings';
import { LiveObject, PaintStroke, SimulationState } from '../types';
import { Palette } from './palette';
import { Ctx, fitSurface, Surface } from './surface';

const EDGE = 4;

/** Paint stays on its own sheet, so a frame only has to add the newest strokes. */
export class PaintSheet {
  private surface: Surface | null = null;
  private run: SimulationState | null = null;
  private epoch = -1;
  private drawn = 0;
  private look = '';

  draw(ctx: Ctx, state: SimulationState, palette: Palette, ring: LiveObject, density: number): void {
    const R = ring.radius ?? ring.liveRadius;
    const scale = Math.min(1.5, Math.max(0.2, density));
    const size = R * 2 * scale;
    const surface = fitSurface(this.surface, size, size);
    const look = `${css(palette.gradient(0))}${css(palette.gradient(0.4))}${css(palette.bg)}${ring.x}:${ring.y}`;
    if (
      surface !== this.surface ||
      this.run !== state ||
      this.epoch !== state.paintEpoch ||
      this.look !== look ||
      this.drawn > state.paintStrokes.length
    ) {
      surface.ctx.setTransform(1, 0, 0, 1, 0, 0);
      surface.ctx.clearRect(0, 0, surface.canvas.width, surface.canvas.height);
      this.surface = surface;
      this.run = state;
      this.epoch = state.paintEpoch;
      this.look = look;
      this.drawn = 0;
    }
    const strokes = state.paintStrokes;
    if (this.drawn < strokes.length) {
      this.add(surface.ctx, strokes, this.drawn, ring, R, scale, palette);
      this.drawn = strokes.length;
    }
    ctx.drawImage(surface.canvas, ring.x - R, ring.y - R, R * 2, R * 2);
  }

  private add(
    c: Ctx,
    strokes: PaintStroke[],
    from: number,
    ring: LiveObject,
    R: number,
    scale: number,
    palette: Palette
  ): void {
    c.save();
    c.setTransform(scale, 0, 0, scale, -(ring.x - R) * scale, -(ring.y - R) * scale);
    c.beginPath();
    c.arc(ring.x, ring.y, Math.max(1, R - (ring.thickness ?? 10) / 2 + 1), 0, TAU);
    c.clip();
    c.lineCap = 'round';

    // Strokes of one colour are laid down together: first the darker rim, then the body over it.
    let start = from;
    while (start < strokes.length) {
      let end = start + 1;
      while (end < strokes.length && strokes[end].hue === strokes[start].hue && !strokes[end].splat) end++;
      const color = palette.gradient(strokes[start].hue);
      const line = (s: PaintStroke, width: number) => {
        c.beginPath();
        c.moveTo(s.x1, s.y1);
        c.lineTo(s.x2 + 0.01, s.y2);
        c.lineWidth = width;
        c.stroke();
      };
      c.strokeStyle = css(mix(color, palette.light ? palette.text : [0, 0, 0], 0.26));
      for (let i = start; i < end; i++) line(strokes[i], strokes[i].r * 2);
      // The body also covers the end of the previous batch, where the new rim would cut into it.
      let back = start;
      let length = 0;
      while (back > 0 && strokes[back - 1].hue === strokes[start].hue && length < strokes[start].r * 2.4) {
        back--;
        length += Math.hypot(strokes[back].x2 - strokes[back].x1, strokes[back].y2 - strokes[back].y1);
      }
      c.strokeStyle = css(color);
      for (let i = back; i < end; i++) line(strokes[i], Math.max(1, strokes[i].r * 2 - EDGE * 2));
      start = end;
    }
    c.restore();
  }
}
