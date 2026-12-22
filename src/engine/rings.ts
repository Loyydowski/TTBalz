import { RingSegment, SceneObject } from './types';

export const TAU = Math.PI * 2;

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Angle in (-PI, PI]. */
export function wrapAngle(a: number): number {
  let out = a % TAU;
  if (out <= -Math.PI) out += TAU;
  else if (out > Math.PI) out -= TAU;
  return out;
}

export interface RingProbe {
  solid: boolean;
  segment: RingSegment | null;
  /** Ends of the opening the angle falls into (relative to the ring); null when there are none. */
  edges: [number, number] | null;
}

const SOLID: RingProbe = { solid: true, segment: null, edges: null };
const OPEN: RingProbe = { solid: false, segment: null, edges: null };

/** What a ring looks like at an angle relative to its own rotation. */
export function probeRing(ring: SceneObject, relative: number): RingProbe {
  const segments = ring.segments;
  if (segments && segments.length > 0) {
    const n = segments.length;
    const turn = ((relative % TAU) + TAU) % TAU;
    const index = Math.min(n - 1, Math.floor((turn / TAU) * n));
    const segment = segments[index];
    if (ring.rail || !segment.broken) return { solid: true, segment, edges: null };
    let before = 1;
    while (before < n && segments[(index - before + n) % n].broken) before++;
    if (before >= n) return OPEN;
    let after = 1;
    while (after < n && segments[(index + after) % n].broken) after++;
    return {
      solid: false,
      segment: null,
      edges: [segments[(index - before + n) % n].endAngle, segments[(index + after) % n].startAngle],
    };
  }
  const gap = ring.gapAngle ?? 0;
  if (gap <= 0.001) return SOLID;
  const center = ring.gapCenter ?? 0;
  if (Math.abs(wrapAngle(relative - center)) >= gap * 0.5) return SOLID;
  return { solid: false, segment: null, edges: [center - gap * 0.5, center + gap * 0.5] };
}
