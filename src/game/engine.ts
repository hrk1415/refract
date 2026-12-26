/**
 * Refract's beam engine.
 *
 * The board is a rectangular grid of single-character cells:
 *
 *   .        empty space
 *   #        wall (blocks light)
 *   > < ^ v  emitter, shooting light in that direction
 *   T        crystal target (light passes through and wakes it)
 *   / \      rotatable mirror
 *
 * All geometry is expressed in "cell units": cell (r, c) has its centre at
 * (c + 0.5, r + 0.5), which keeps rendering and collision logic aligned.
 */

export type MirrorOrientation = "/" | "\\";

export type CellKind = "empty" | "wall" | "emitter" | "target" | "mirror";

export interface Direction {
  dr: number;
  dc: number;
}

export interface Cell {
  r: number;
  c: number;
  kind: CellKind;
  /** Index into `level.mirrors`, or -1. */
  mirrorIndex: number;
  /** Index into `level.targets`, or -1. */
  targetIndex: number;
  /** Index into `level.emitters`, or -1. */
  emitterIndex: number;
  /** Present for emitters. */
  dir?: Direction;
  /** Present for mirrors. */
  initialMirror?: MirrorOrientation;
}

export interface MirrorSpec {
  r: number;
  c: number;
  initial: MirrorOrientation;
}

export interface EmitterSpec {
  r: number;
  c: number;
  dr: number;
  dc: number;
}

export interface TargetSpec {
  r: number;
  c: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Beam {
  emitterIndex: number;
  points: Point[];
}

export interface TraceResult {
  beams: Beam[];
  litTargets: boolean[];
  litCount: number;
  targetCount: number;
  won: boolean;
}

export class LevelParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LevelParseError";
  }
}

export interface RawLevel {
  id: string;
  title: string;
  hint: string;
  par: number;
  grid: string[];
}

export interface Level {
  id: string;
  title: string;
  hint: string;
  par: number;
  grid: string[];
  rows: number;
  cols: number;
  cells: Cell[][];
  mirrors: MirrorSpec[];
  emitters: EmitterSpec[];
  targets: TargetSpec[];
}

export const EMITTER_CHARS: Record<string, Direction> = {
  "^": { dr: -1, dc: 0 },
  v: { dr: 1, dc: 0 },
  "<": { dr: 0, dc: -1 },
  ">": { dr: 0, dc: 1 },
};

const ALLOWED = new Set([".", "#", "T", "/", "\\", "^", "v", "<", ">"]);

/** Parse and validate a level definition. Throws LevelParseError on bad input. */
export function parseLevel(raw: RawLevel): Level {
  if (!raw.grid.length) throw new LevelParseError(`Level "${raw.id}" has an empty grid.`);
  const cols = raw.grid[0].length;
  if (cols === 0) throw new LevelParseError(`Level "${raw.id}" has an empty first row.`);

  const cells: Cell[][] = [];
  const mirrors: MirrorSpec[] = [];
  const emitters: EmitterSpec[] = [];
  const targets: TargetSpec[] = [];

  for (let r = 0; r < raw.grid.length; r++) {
    const row = raw.grid[r];
    if (row.length !== cols) {
      throw new LevelParseError(
        `Level "${raw.id}" row ${r} has ${row.length} cells, expected ${cols}.`,
      );
    }
    const cellRow: Cell[] = [];
    for (let c = 0; c < cols; c++) {
      const ch = row[c];
      if (!ALLOWED.has(ch)) {
        throw new LevelParseError(`Level "${raw.id}" has unknown symbol "${ch}" at row ${r}, col ${c}.`);
      }
      const cell: Cell = {
        r,
        c,
        kind: "empty",
        mirrorIndex: -1,
        targetIndex: -1,
        emitterIndex: -1,
      };
      if (ch === "#") {
        cell.kind = "wall";
      } else if (ch === "T") {
        cell.kind = "target";
        cell.targetIndex = targets.length;
        targets.push({ r, c });
      } else if (ch === "/" || ch === "\\") {
        cell.kind = "mirror";
        cell.mirrorIndex = mirrors.length;
        cell.initialMirror = ch;
        mirrors.push({ r, c, initial: ch });
      } else if (ch in EMITTER_CHARS) {
        const dir = EMITTER_CHARS[ch];
        cell.kind = "emitter";
        cell.emitterIndex = emitters.length;
        cell.dir = dir;
        emitters.push({ r, c, dr: dir.dr, dc: dir.dc });
      }
      cellRow.push(cell);
    }
    cells.push(cellRow);
  }

  if (emitters.length === 0) {
    throw new LevelParseError(`Level "${raw.id}" needs at least one emitter.`);
  }
  if (targets.length === 0) {
    throw new LevelParseError(`Level "${raw.id}" needs at least one crystal target.`);
  }
  if (!Number.isInteger(raw.par) || raw.par < 0) {
    throw new LevelParseError(`Level "${raw.id}" needs a non-negative integer par.`);
  }

  return {
    id: raw.id,
    title: raw.title,
    hint: raw.hint,
    par: raw.par,
    grid: [...raw.grid],
    rows: raw.grid.length,
    cols,
    cells,
    mirrors,
    emitters,
    targets,
  };
}

/** Starting orientations of every mirror, in mirror-index order. */
export function initialStates(level: Level): MirrorOrientation[] {
  return level.mirrors.map((m) => m.initial);
}

export function toggleOrientation(o: MirrorOrientation): MirrorOrientation {
  return o === "/" ? "\\" : "/";
}

export function flipMirror(
  states: readonly MirrorOrientation[],
  mirrorIndex: number,
): MirrorOrientation[] {
  if (mirrorIndex < 0 || mirrorIndex >= states.length) {
    throw new RangeError(`Mirror index ${mirrorIndex} is out of range.`);
  }
  const next = [...states];
  next[mirrorIndex] = toggleOrientation(next[mirrorIndex]);
  return next;
}

/** Reflect a direction off a mirror. */
export function reflect(dr: number, dc: number, mirror: MirrorOrientation): Direction {
  const dr2 = mirror === "/" ? -dc : dc;
  const dc2 = mirror === "/" ? -dr : dr;
  // Normalise -0 to 0 so direction comparisons stay tidy.
  return { dr: dr2 === 0 ? 0 : dr2, dc: dc2 === 0 ? 0 : dc2 };
}

/**
 * Trace every emitter's beam for the given mirror orientations and report
 * which crystals are lit and the polyline of each beam (in cell units).
 */
export function trace(
  level: Level,
  states: readonly MirrorOrientation[],
): TraceResult {
  if (states.length !== level.mirrors.length) {
    throw new RangeError(
      `Expected ${level.mirrors.length} mirror states, received ${states.length}.`,
    );
  }

  const litTargets = new Array<boolean>(level.targets.length).fill(false);
  const beams: Beam[] = [];
  const { rows, cols, cells } = level;
  const maxSteps = rows * cols * 6 + 24;

  for (let e = 0; e < level.emitters.length; e++) {
    const emitter = level.emitters[e];
    let r = emitter.r;
    let c = emitter.c;
    let dr = emitter.dr;
    let dc = emitter.dc;

    const points: Point[] = [{ x: c + 0.5, y: r + 0.5 }];
    const seenMirrorStates = new Set<string>();

    for (let step = 0; step < maxSteps; step++) {
      const nr = r + dr;
      const nc = c + dc;

      // Leaving the board: run out to the frame edge.
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
        points.push({ x: c + 0.5 + dc * 0.5, y: r + 0.5 + dr * 0.5 });
        break;
      }

      const next = cells[nr][nc];

      // Walls and other emitters absorb the beam at their boundary.
      if (next.kind === "wall" || next.kind === "emitter") {
        points.push({ x: c + 0.5 + dc * 0.5, y: r + 0.5 + dr * 0.5 });
        break;
      }

      r = nr;
      c = nc;
      points.push({ x: c + 0.5, y: r + 0.5 });

      if (next.kind === "mirror") {
        // Arriving at the same mirror from the same direction means we are
        // looping forever — stop drawing rather than spin.
        const key = `${r},${c},${dr},${dc}`;
        if (seenMirrorStates.has(key)) break;
        seenMirrorStates.add(key);
        const bounced = reflect(dr, dc, states[next.mirrorIndex]);
        dr = bounced.dr;
        dc = bounced.dc;
      } else if (next.kind === "target") {
        litTargets[next.targetIndex] = true;
      }
    }

    beams.push({ emitterIndex: e, points });
  }

  const litCount = litTargets.filter(Boolean).length;
  return {
    beams,
    litTargets,
    litCount,
    targetCount: level.targets.length,
    won: litCount === level.targets.length,
  };
}

/** Format a trace's beams as SVG polyline points strings. */
export function beamPolylines(traceResult: TraceResult): string[] {
  return traceResult.beams.map((beam) =>
    beam.points.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(" "),
  );
}
