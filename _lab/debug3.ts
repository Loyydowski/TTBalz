import { createProjectForMode } from '../src/engine/presets';
import { createInitialSimulation, stepSimulation } from '../src/engine/simulation';
import { trace } from '../src/engine/director';
import { GameModeId } from '../src/engine/types';
const mode = process.argv[2] as GameModeId;
const scene = createProjectForMode(mode, Number(process.argv[3]));
const from = Number(process.argv[4] ?? 0);
const to = Number(process.argv[5] ?? 5);
const sim = createInitialSimulation(scene, { effects: false });
let key = '';
for (let f = 0; f < 240 * to; f++) {
  stepSimulation(sim, scene, 1 / 240);
  const b = sim.balls.find((x) => !x.frozen);
  if (!b) continue;
  const k = `${b.id}:${b.bounces}:${b.escaped}`;
  if (k !== key && sim.timeSec >= from) {
    key = k;
    const rings = sim.objects.filter((o) => o.type === 'ring' && !o.broken);
    const t = trace(sim, scene, { x: b.x, y: b.y, vx: b.vx, vy: b.vy, radius: b.radius, delay: 0 }, rings, mode !== 'shatter');
    const R = Math.hypot(b.x - 540, b.y - 960);
    console.log(sim.timeSec.toFixed(3), 'id', b.id, 'b', b.bounces, 'pos', b.x.toFixed(0), b.y.toFixed(0), 'R', R.toFixed(0), 'v', Math.hypot(b.vx, b.vy).toFixed(0), t.kind, t.edge ? 'edge' : '', 'ring', t.ring?.id, 'passed', t.passed.map((r) => r.id).join(','), 'broken', sim.stats.ringsBroken, b.escaped ? 'ESC' : '', sim.phase);
  }
}
