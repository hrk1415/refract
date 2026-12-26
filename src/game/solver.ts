import {
  flipMirror,
  initialStates,
  trace,
  type Level,
  type MirrorOrientation,
} from "./engine";

export interface Solution {
  /** Minimum number of single-mirror flips from the start state. */
  moves: number;
  /** Mirror indexes to flip, in order. */
  flips: number[];
  finalStates: MirrorOrientation[];
}

export interface SolveOptions {
  /** Safety cap on explored states. */
  maxStates?: number;
}

interface Node {
  states: MirrorOrientation[];
  flips: number[];
}

/**
 * Breadth-first search over mirror configurations. Every edge flips exactly
 * one mirror, so the first winning state found is a minimum-move solution.
 * Returns null when no configuration lights every crystal.
 */
export function solve(
  level: Level,
  startStates: readonly MirrorOrientation[] = initialStates(level),
  options: SolveOptions = {},
): Solution | null {
  const maxStates = options.maxStates ?? 1 << 18;
  const start = [...startStates];

  if (trace(level, start).won) {
    return { moves: 0, flips: [], finalStates: start };
  }

  const queue: Node[] = [{ states: start, flips: [] }];
  const visited = new Set<string>([start.join("")]);
  let head = 0;

  while (head < queue.length) {
    const node = queue[head++];
    for (let i = 0; i < level.mirrors.length; i++) {
      const nextStates = flipMirror(node.states, i);
      const key = nextStates.join("");
      if (visited.has(key)) continue;
      visited.add(key);

      const flips = [...node.flips, i];
      if (trace(level, nextStates).won) {
        return { moves: flips.length, flips, finalStates: nextStates };
      }
      if (visited.size >= maxStates) {
        return null;
      }
      queue.push({ states: nextStates, flips });
    }
  }

  return null;
}

/**
 * Suggest the best next mirror to flip from the current configuration, or
 * null if the board is already solved / unsolvable.
 */
export function hint(
  level: Level,
  states: readonly MirrorOrientation[],
): number | null {
  const solution = solve(level, states);
  return solution && solution.flips.length > 0 ? solution.flips[0] : null;
}
