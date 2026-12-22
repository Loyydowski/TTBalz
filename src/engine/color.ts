export type RGB = readonly [number, number, number];

const FALLBACK: RGB = [255, 255, 255];
const parsed = new Map<string, RGB>();

function hslToRgb(h: number, s: number, l: number): RGB {
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [channel(0), channel(8), channel(4)];
}

/** Reads #rgb, #rrggbb, rgb() and hsl(). */
export function parseColor(input: string): RGB {
  const cached = parsed.get(input);
  if (cached) return cached;
  let out: RGB = FALLBACK;
  const value = input.trim();
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex.slice(0, 6);
    const n = Number.parseInt(full, 16);
    if (full.length === 6 && Number.isFinite(n)) out = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  } else {
    const nums = value.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    if (value.startsWith('rgb') && nums.length >= 3) out = [nums[0], nums[1], nums[2]];
    else if (value.startsWith('hsl') && nums.length >= 3) {
      out = hslToRgb(((nums[0] % 360) + 360) % 360, nums[1] / 100, nums[2] / 100);
    }
  }
  parsed.set(input, out);
  return out;
}

export function css(color: RGB, alpha = 1): string {
  const r = Math.round(color[0]);
  const g = Math.round(color[1]);
  const b = Math.round(color[2]);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${Math.max(0, alpha).toFixed(3)})`;
}

export function toHex(color: RGB): string {
  return `#${color.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const toGamma = (v: number) => {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, c * 255));
};

function toOklab(c: RGB): [number, number, number] {
  const r = toLinear(c[0]);
  const g = toLinear(c[1]);
  const b = toLinear(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]: [number, number, number]): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const RAMP_SIZE = 96;
const ramps = new Map<string, RGB[]>();

/** Gradient through the stops, mixed in OKLab so the middle never turns grey. */
export function rampOf(stops: string[], loop = false): RGB[] {
  const list = stops.length > 0 ? stops : ['#ffffff'];
  const key = `${loop ? 'l' : 's'}:${list.join('|')}`;
  const cached = ramps.get(key);
  if (cached) return cached;
  const labs = (loop ? [...list, list[0]] : list).map((c) => toOklab(parseColor(c)));
  const out: RGB[] = [];
  for (let i = 0; i < RAMP_SIZE; i++) {
    if (labs.length === 1) {
      out.push(fromOklab(labs[0]));
      continue;
    }
    const at = (i / (RAMP_SIZE - 1)) * (labs.length - 1);
    const k = Math.min(labs.length - 2, Math.floor(at));
    const f = at - k;
    const a = labs[k];
    const b = labs[k + 1];
    out.push(fromOklab([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]));
  }
  if (ramps.size > 120) ramps.clear();
  ramps.set(key, out);
  return out;
}

/** `at` runs 0..1; values outside wrap around for looped ramps and clamp for open ones. */
export function sampleRamp(ramp: RGB[], at: number, loop = false): RGB {
  const t = loop ? ((at % 1) + 1) % 1 : Math.max(0, Math.min(1, at));
  const x = t * (ramp.length - 1);
  const k = Math.min(ramp.length - 2, Math.floor(x));
  return ramp.length < 2 ? ramp[0] : mix(ramp[k], ramp[k + 1], x - k);
}

export function luminance(color: RGB): number {
  return 0.2126 * toLinear(color[0]) + 0.7152 * toLinear(color[1]) + 0.0722 * toLinear(color[2]);
}

export function contrast(a: RGB, b: RGB): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function isLight(color: string): boolean {
  return luminance(parseColor(color)) > 0.35;
}
