import { contrast, luminance, mix, parseColor, rampOf, RGB, sampleRamp } from '../color';
import { AUTO_COLOR, SceneObject, Tint, VisualConfig } from '../types';

export interface Palette {
  light: boolean;
  bg: RGB;
  bg2: RGB;
  text: RGB;
  ball: RGB;
  frozen: RGB;
  danger: RGB;
  good: RGB;
  /** Colour of a flash: white on dark looks, the text colour on light ones. */
  spark: RGB;
  /** Colour of a ring by its depth (0 centre, 1 outside) and by the position along it (0..1). */
  ring: (depth: number, turn?: number) => RGB;
  gradient: (at: number) => RGB;
  crowd: (index: number) => RGB;
  of: (tint: Tint) => RGB;
  object: (obj: SceneObject, depth?: number) => RGB;
  /** Readable text on top of a colour. */
  inkOn: (color: RGB) => RGB;
}

const WHITE: RGB = [255, 255, 255];
const INK: RGB = [16, 16, 20];

/** `flow` moves the colours along the gradient over time. */
export function paletteFor(visual: VisualConfig, flow: number): Palette {
  const bg = parseColor(visual.backgroundColor);
  const light = luminance(bg) > 0.35;
  const ball = parseColor(visual.ballColor);
  const text = parseColor(visual.textColor);
  const around = visual.ringColorMode === 'angle';
  const open = rampOf(visual.ringColors);
  const loop = rampOf(visual.ringColors, true);
  const crowd = visual.ballPalette.length > 0 ? visual.ballPalette : [visual.ballColor];

  const ring = (depth: number, turn = 0): RGB => {
    if (around) return sampleRamp(loop, turn - flow * 0.12, true);
    if (flow === 0) return sampleRamp(open, depth);
    // An open gradient flows back and forth, so it never jumps from the last colour to the first.
    const x = (((depth * 0.5 + flow * 0.06) % 1) + 1) % 1;
    return sampleRamp(open, x < 0.5 ? x * 2 : 2 - x * 2);
  };
  const frozen = mix(sampleRamp(open, 0.62), bg, light ? 0.25 : 0.42);
  const palette: Palette = {
    light,
    bg,
    bg2: parseColor(visual.backgroundColor2),
    text,
    ball,
    frozen,
    danger: light ? [214, 48, 56] : [255, 84, 88],
    good: light ? [24, 138, 92] : [76, 214, 148],
    spark: light ? text : WHITE,
    ring,
    gradient: (at) => sampleRamp(loop, at, true),
    crowd: (index) => parseColor(crowd[((index % crowd.length) + crowd.length) % crowd.length]),
    of: (tint) => {
      switch (tint.from) {
        case 'ball':
          return ball;
        case 'ring':
          return ring(tint.depth, tint.turn);
        case 'palette':
          return palette.crowd(tint.index);
        case 'gradient':
          return palette.gradient(tint.at);
        case 'frozen':
          return frozen;
        case 'danger':
          return palette.danger;
        case 'fixed':
          return parseColor(tint.color);
      }
    },
    object: (obj, depth = 0.3) => (obj.color === AUTO_COLOR ? ring(depth) : parseColor(obj.color)),
    inkOn: (color) => (contrast(color, INK) >= contrast(color, WHITE) ? INK : WHITE),
  };
  return palette;
}
