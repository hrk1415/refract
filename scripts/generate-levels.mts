/**
 * Level generator for Refract (development tool).
 *
 * Levels are built "in reverse": walls, emitters and mirrors are placed, a
 * random solution orientation is chosen, and crystal targets are then placed
 * on cells that the resulting beams actually cross. The mirror orientations
 * are scrambled and a BFS solver confirms the puzzle is solvable at the
 * desired difficulty.
 *
 * Run with:  npx tsx scripts/generate-levels.mts
 */
import {
  EMITTER_CHARS,
  initialStates,
  parseLevel,
  trace,
  type Direction,
  type MirrorOrientation,
} from "../src/game/engine.ts";
import { solve } from "../src/game/solver.ts";

interface Config {
  key: string;
  rows: number;
  cols: number;
  emitters: 1 | 2;
  mirrors: number;
  targets: number;
  walls: number;
  minPar: number;
  maxPar: number;
  maxWinRatio: number;
  attempts: number;
}

interface Candidate {
  raw: { grid: string[] };
  par: number;
  wins: number;
  totalStates: number;
  activeMirrors: number;
  emittersUsed: number;
  score: number;
  attempts: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function key(r: number, c: number): string {
  return `${r},${c}`;
}

interface RawBeam {
  emitterIndex: number;
  centerCells: Array<{ r: number; c: number }>;
}

function traceRaw(
  rows: number,
  cols: number,
  walls: Set<string>,
  emitters: Array<{ r: number; c: number; dr: number; dc: number }>,
  mirrors: Array<{ r: number; c: number }>,
  orientations: MirrorOrientation[],
): RawBeam[] {
  const mirrorAt = new Map(mirrors.map((m, i) => [key(m.r, m.c), i]));
  const emitterAt = new Set(emitters.map((e) => key(e.r, e.c)));
  const beams: RawBeam[] = [];

  for (let e = 0; e < emitters.length; e++) {
    const em = emitters[e];
    let r = em.r;
    let c = em.c;
    let dr = em.dr;
    let dc = em.dc;
    const centerCells: Array<{ r: number; c: number }> = [];
    const seen = new Set<string>();
    for (let step = 0; step < rows * cols * 6 + 24; step++) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
      const k = key(nr, nc);
      if (walls.has(k) || emitterAt.has(k)) break;
      r = nr;
      c = nc;
      centerCells.push({ r, c });
      const mi = mirrorAt.get(k);
      if (mi !== undefined) {
        const stateKey = `${r},${c},${dr},${dc}`;
        if (seen.has(stateKey)) break;
        seen.add(stateKey);
        if (orientations[mi] === "/") {
          const ndr = -dc;
          const ndc = -dr;
          dr = ndr;
          dc = ndc;
        } else {
          const ndr = dc;
          const ndc = dr;
          dr = ndr;
          dc = ndc;
        }
      }
    }
    beams.push({ emitterIndex: e, centerCells });
  }
  return beams;
}

function chebyshev(a: { r: number; c: number }, b: { r: number; c: number }): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c));
}

function generateCandidate(cfg: Config, rng: () => number, attempt: number): Candidate | null {
  const { rows, cols } = cfg;
  const allCells: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) allCells.push({ r, c });

  // Walls: keep the interior mostly open.
  const walls = new Set<string>();
  const wallPool = shuffle(allCells, rng);
  for (let i = 0; i < cfg.walls && i < wallPool.length; i++) {
    walls.add(key(wallPool[i].r, wallPool[i].c));
  }

  // Emitters on the border, shooting inward, with an open cell in front.
  const edgeCells: Array<{ r: number; c: number; dr: number; dc: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0) edgeCells.push({ r, c, dr: 1, dc: 0 });
      if (r === rows - 1) edgeCells.push({ r, c, dr: -1, dc: 0 });
      if (c === 0) edgeCells.push({ r, c, dr: 0, dc: 1 });
      if (c === cols - 1) edgeCells.push({ r, c, dr: 0, dc: -1 });
    }
  }
  const openEdges = shuffle(edgeCells, rng).filter((e) => {
    const k = key(e.r, e.c);
    if (walls.has(k)) return false;
    const fr = e.r + e.dr;
    const fc = e.c + e.dc;
    return fr >= 0 && fr < rows && fc >= 0 && fc < cols && !walls.has(key(fr, fc));
  });
  const emitters: Array<{ r: number; c: number; dr: number; dc: number }> = [];
  for (const edge of openEdges) {
    if (emitters.length >= cfg.emitters) break;
    if (emitters.some((e) => e.r === edge.r && e.c === edge.c)) continue;
    // Don't place two emitters directly facing or adjacent to each other.
    if (emitters.some((e) => chebyshev(e, edge) <= 1)) continue;
    emitters.push(edge);
  }
  if (emitters.length < cfg.emitters) return null;

  const emitterKeys = new Set(emitters.map((e) => key(e.r, e.c)));
  const mirrorPool = shuffle(
    allCells.filter((cell) => !walls.has(key(cell.r, cell.c)) && !emitterKeys.has(key(cell.r, cell.c))),
    rng,
  );
  const mirrors = mirrorPool.slice(0, cfg.mirrors);
  if (mirrors.length < cfg.mirrors) return null;
  const solutionOrientations: MirrorOrientation[] = mirrors.map(() => (rng() < 0.5 ? "/" : "\\"));
  const mirrorKeys = new Set(mirrors.map((m) => key(m.r, m.c)));

  const beams = traceRaw(rows, cols, walls, emitters, mirrors, solutionOrientations);

  // Cells where light passes, per emitter, excluding components.
  const perEmitter: Array<Array<{ r: number; c: number }>> = beams.map((beam) =>
    beam.centerCells.filter(
      (cell) => !mirrorKeys.has(key(cell.r, cell.c)) && !emitterKeys.has(key(cell.r, cell.c)),
    ),
  );
  const perEmitterSet = perEmitter.map(
    (cells) => new Set(cells.map((cell) => key(cell.r, cell.c))),
  );

  // Choose targets, one "owned" by each emitter first when possible.
  const targets: Array<{ r: number; c: number }> = [];
  const farEnough = (cell: { r: number; c: number }): boolean => {
    for (const e of emitters) {
      if (chebyshev(e, cell) <= 1) return false;
      // Not directly in the beam's initial line of fire.
      if (cell.r === e.r && cell.c === e.c) return false;
    }
    for (const t of targets) {
      if (chebyshev(t, cell) <= 1) return false;
    }
    return true;
  };
  const pickFrom = (pool: Array<{ r: number; c: number }>): { r: number; c: number } | null => {
    for (const cell of shuffle(pool, rng)) {
      if (farEnough(cell)) return cell;
    }
    return null;
  };

  const ownerOrder = shuffle(beams.map((b) => b.emitterIndex), rng);
  for (const emitterIndex of ownerOrder) {
    if (targets.length >= cfg.targets) break;
    const pool = perEmitter[emitterIndex].filter((cell) =>
      mirrorKeys.has(key(cell.r, cell.c)) ? false : true,
    );
    const picked = pickFrom(pool);
    if (picked) targets.push(picked);
  }
  const unionPool = perEmitter.flat();
  while (targets.length < cfg.targets) {
    const picked = pickFrom(unionPool);
    if (!picked) return null;
    targets.push(picked);
  }

  // Scramble orientations: flip a random subset of the solution.
  const minFlips = Math.min(cfg.minPar, mirrors.length);
  const maxFlips = Math.min(cfg.maxPar + 1, mirrors.length);
  const scrambleCount = minFlips + Math.floor(rng() * (maxFlips - minFlips + 1));
  const flipSet = new Set(shuffle(mirrors.map((_, i) => i), rng).slice(0, scrambleCount));
  const initialOrientations = solutionOrientations.map((o, i) =>
    flipSet.has(i) ? (o === "/" ? "\\" : "/") : o,
  ) as MirrorOrientation[];

  // Compose the grid.
  const grid: string[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => "."));
  for (const w of walls) {
    const [r, c] = w.split(",").map(Number);
    grid[r][c] = "#";
  }
  mirrors.forEach((m, i) => {
    grid[m.r][m.c] = initialOrientations[i];
  });
  targets.forEach((t) => {
    grid[t.r][t.c] = "T";
  });
  const emitterChars: Record<string, string> = { "-1,0": "^", "1,0": "v", "0,-1": "<", "0,1": ">" };
  emitters.forEach((e) => {
    grid[e.r][e.c] = emitterChars[`${e.dr},${e.dc}`];
    if (!EMITTER_CHARS[grid[e.r][e.c]]) throw new Error("bad emitter");
  });

  const rowsStr = grid.map((row) => row.join(""));
  let level;
  try {
    level = parseLevel({ id: cfg.key, title: "", hint: "", par: 0, grid: rowsStr });
  } catch {
    return null;
  }

  const solution = solve(level);
  if (!solution) return null;
  const par = solution.moves;
  if (par < cfg.minPar || par > cfg.maxPar) return null;

  // Analyse the winning configuration reached by the optimal line.
  const winTrace = trace(level, solution.finalStates);
  const activeMirrorSet = new Set<number>();
  const emittersWithHits = new Set<number>();
  winTrace.beams.forEach((beam) => {
    for (const p of beam.points) {
      const c = Math.round(p.x - 0.5);
      const r = Math.round(p.y - 0.5);
      if (Math.abs(p.x - (c + 0.5)) > 1e-9 || Math.abs(p.y - (r + 0.5)) > 1e-9) continue;
      if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
      const cell = level.cells[r][c];
      if (cell.kind === "mirror") activeMirrorSet.add(cell.mirrorIndex);
      if (cell.kind === "target") emittersWithHits.add(beam.emitterIndex);
    }
  });
  const activeMirrors = activeMirrorSet.size;
  const emittersUsed = emittersWithHits.size;

  const minActive = Math.min(
    cfg.mirrors,
    Math.max(par + 1, Math.ceil(cfg.mirrors * 0.65)),
  );
  if (activeMirrors < minActive) return null;
  if (cfg.emitters > 1 && emittersUsed < cfg.emitters) return null;

  // Count every winning configuration to make sure the puzzle is tight.
  const totalStates = 1 << level.mirrors.length;
  let wins = 0;
  for (let mask = 0; mask < totalStates; mask++) {
    const states = level.mirrors.map((_, i): MirrorOrientation =>
      (mask >> i) & 1 ? "\\" : "/",
    );
    if (trace(level, states).won) wins++;
  }
  const maxWins = Math.max(1, Math.floor(cfg.maxWinRatio * totalStates));
  if (wins > maxWins) return null;

  // A target should not already be lit in the starting position.
  if (trace(level, initialStates(level)).won) return null;

  const score =
    par * 10 +
    activeMirrors * 2 +
    emittersUsed * 3 -
    wins * 1.5 -
    (par === cfg.maxPar ? 0 : -2);
  void attempt;

  return {
    raw: { grid: rowsStr },
    par,
    wins,
    totalStates,
    activeMirrors,
    emittersUsed,
    score,
    attempts: attempt,
  };
}

function search(cfg: Config, options: { seed: number; keep?: number }): Candidate[] {
  const rng = mulberry32(options.seed);
  const found: Candidate[] = [];
  for (let attempt = 1; attempt <= cfg.attempts; attempt++) {
    const candidate = generateCandidate(cfg, rng, attempt);
    if (!candidate) continue;
    found.push(candidate);
    if (found.length >= 60) break;
  }
  found.sort((a, b) => b.score - a.score || a.wins - b.wins);
  return found.slice(0, options.keep ?? 3);
}

const configs: Config[] = [
  { key: "L02", rows: 5, cols: 5, emitters: 1, mirrors: 2, targets: 1, walls: 3, minPar: 2, maxPar: 2, maxWinRatio: 0.12, attempts: 30000 },
  { key: "L03", rows: 5, cols: 5, emitters: 1, mirrors: 3, targets: 2, walls: 3, minPar: 2, maxPar: 3, maxWinRatio: 0.08, attempts: 40000 },
  { key: "L04", rows: 5, cols: 6, emitters: 1, mirrors: 4, targets: 2, walls: 4, minPar: 3, maxPar: 3, maxWinRatio: 0.06, attempts: 50000 },
  { key: "L05", rows: 6, cols: 6, emitters: 1, mirrors: 5, targets: 2, walls: 5, minPar: 3, maxPar: 4, maxWinRatio: 0.04, attempts: 60000 },
  { key: "L06", rows: 6, cols: 6, emitters: 2, mirrors: 5, targets: 2, walls: 4, minPar: 3, maxPar: 4, maxWinRatio: 0.04, attempts: 60000 },
  { key: "L07", rows: 6, cols: 7, emitters: 1, mirrors: 6, targets: 2, walls: 6, minPar: 4, maxPar: 4, maxWinRatio: 0.03, attempts: 80000 },
  { key: "L08", rows: 6, cols: 6, emitters: 2, mirrors: 6, targets: 2, walls: 4, minPar: 4, maxPar: 5, maxWinRatio: 0.025, attempts: 80000 },
  { key: "L09", rows: 7, cols: 7, emitters: 1, mirrors: 7, targets: 3, walls: 6, minPar: 4, maxPar: 5, maxWinRatio: 0.02, attempts: 150000 },
  { key: "L10", rows: 7, cols: 7, emitters: 2, mirrors: 7, targets: 3, walls: 5, minPar: 4, maxPar: 5, maxWinRatio: 0.02, attempts: 100000 },
  { key: "L11", rows: 7, cols: 7, emitters: 1, mirrors: 8, targets: 3, walls: 6, minPar: 5, maxPar: 6, maxWinRatio: 0.012, attempts: 160000 },
  { key: "L12", rows: 8, cols: 7, emitters: 2, mirrors: 8, targets: 3, walls: 7, minPar: 5, maxPar: 6, maxWinRatio: 0.012, attempts: 120000 },
];

const onlyArg = process.argv.find((a) => a.startsWith("--only="));
const only = onlyArg ? new Set(onlyArg.slice("--only=".length).split(",")) : null;

for (const cfg of configs) {
  if (only && !only.has(cfg.key)) continue;
  const started = Date.now();
  const seed = 1000 + configs.indexOf(cfg) * 97;
  const results = search(cfg, { seed, keep: 3 });
  console.log(`\n=== ${cfg.key} (${cfg.rows}x${cfg.cols}, ${cfg.emitters} emitter(s), ${cfg.mirrors} mirrors, ${cfg.targets} targets) — ${Date.now() - started}ms, ${results.length} found ===`);
  for (const r of results) {
    console.log(`par=${r.par} wins=${r.wins}/${r.totalStates} active=${r.activeMirrors} emitters=${r.emittersUsed} score=${r.score.toFixed(1)}`);
    for (const row of r.raw.grid) console.log(`  ${row}`);
  }
}
