import { ProjectScene, SimulationState } from './types';

/** Polish plural: 1 krąg, 2 kręgi, 5 kręgów. */
export function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const last = n % 10;
  const lastTwo = n % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}

export interface Counter {
  value: string;
  label: string;
}

const afterBounces = (n: number) => `po ${n} ${plural(n, 'odbiciu', 'odbiciach', 'odbiciach')}`;

/** What the big number in the clip says. */
export function counterOf(state: SimulationState, scene: ProjectScene): Counter {
  const { stats } = state;
  const over = state.phase === 'finale';
  switch (scene.mode) {
    case 'classic': {
      const left = Math.max(0, stats.totalRings - stats.ringsBroken);
      if (over) return { value: 'Uciekła', label: afterBounces(stats.totalCollisions) };
      return { value: `${left}`, label: plural(left, 'krąg został', 'kręgi zostały', 'kręgów zostało') };
    }
    case 'accumulation': {
      const n = stats.frozenBalls;
      if (over) return { value: 'Uciekła', label: `${n + 1}. kulka` };
      return { value: `${n}`, label: plural(n, 'kulka utknęła', 'kulki utknęły', 'kulek utknęło') };
    }
    case 'multiply': {
      const n = stats.activeBalls;
      return { value: `${n}`, label: plural(n, 'kulka', 'kulki', 'kulek') };
    }
    case 'lines': {
      const n = stats.linesCount;
      return { value: `${n}`, label: plural(n, 'struna', 'struny', 'strun') };
    }
    case 'paint':
      return { value: `${stats.paintCoveragePct}%`, label: 'zamalowane' };
    case 'target':
      return { value: `${stats.targetsHit}/${stats.totalTargets}`, label: 'trafione' };
    case 'grow': {
      const ball = state.balls[0];
      const ring = state.objects.find((o) => o.type === 'ring');
      const room = Math.max(1, (ring?.liveRadius ?? 1) - (ring?.thickness ?? 0) / 2);
      const share = ball ? Math.min(1, (ball.radius / room) ** 2) : over ? 1 : 0;
      return { value: `${Math.round(share * 100)}%`, label: 'kręgu wypełnione' };
    }
    case 'shatter': {
      const left = stats.blocksRemaining;
      if (over) return { value: 'Uciekła', label: afterBounces(stats.totalCollisions) };
      return { value: `${left}`, label: plural(left, 'cegła została', 'cegły zostały', 'cegieł zostało') };
    }
    case 'color': {
      const left = Math.max(0, stats.totalTargets - stats.targetsHit);
      return { value: `${left}`, label: plural(left, 'kolor został', 'kolory zostały', 'kolorów zostało') };
    }
    case 'portal': {
      const n = stats.targetsHit;
      if (over) return { value: 'Uciekła', label: `po ${n} ${plural(n, 'skoku', 'skokach', 'skokach')}` };
      return { value: `${n}`, label: plural(n, 'skok', 'skoki', 'skoków') };
    }
    case 'math': {
      const n = stats.ballsCollected;
      return { value: `${n}`, label: plural(n, 'kulka na mecie', 'kulki na mecie', 'kulek na mecie') };
    }
  }
}
