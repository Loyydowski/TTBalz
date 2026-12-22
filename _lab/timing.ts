import { createProjectForMode, GAME_MODES } from '../src/engine/presets';
import { createInitialSimulation, stepSimulation } from '../src/engine/simulation';
import { GameModeId } from '../src/engine/types';

const only = process.argv[2] as GameModeId | undefined;
const seeds = Number(process.argv[3] ?? 12);
for (const def of GAME_MODES) {
  if (only && only !== 'all' as string && def.id !== only) continue;
  const fin: number[] = [];
  const bounces: number[] = [];
  const extra: string[] = [];
  const t0 = performance.now();
  for (let s = 0; s < seeds; s++) {
    const scene = createProjectForMode(def.id, 1000 + s * 7919);
    const sim = createInitialSimulation(scene, { effects: false });
    const frames = scene.exportConfig.durationSec * 60;
    let atFinale = '';
    for (let f = 0; f < frames; f++) {
      const phase = sim.phase;
      const st = { ...sim.stats };
      stepSimulation(sim, scene, 1 / 60);
      if (phase === 'play' && sim.phase === 'finale' && !atFinale) {
        atFinale = `r${st.ringsBroken}/${st.totalRings} t${st.targetsHit}/${st.totalTargets} b${st.activeBalls} f${st.frozenBalls} L${st.linesCount} P${st.paintCoveragePct} S${st.blocksRemaining}/${st.totalBlocks} C${st.ballsCollected}`;
      }
    }
    fin.push(...(sim.finales.length ? sim.finales : [-1]));
    bounces.push(sim.stats.totalCollisions / scene.exportConfig.durationSec);
    extra.push(atFinale);
  }
  const ms = (performance.now() - t0) / seeds;
  const dur = def.defaultDuration;
  console.log(
    def.id.padEnd(13), `${dur}s`, 'finales', fin.map((f) => f.toFixed(1)).join(' '),
    '| b/s', (bounces.reduce((a, b) => a + b, 0) / bounces.length).toFixed(1), '| ms/run', ms.toFixed(0), '\n   ', extra.slice(0, 4).join(' ; ')
  );
}
