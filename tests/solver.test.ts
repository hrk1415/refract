import { describe, expect, it } from "vitest";
import {
  flipMirror,
  initialStates,
  parseLevel,
  trace,
  type Level,
  type MirrorOrientation,
  type RawLevel,
} from "../src/game/engine";
import { hint, solve } from "../src/game/solver";
import { LEVELS, levelByIndex } from "../src/game/levels";

function make(grid: string[], par = 0): Level {
  const raw: RawLevel = { id: "test", title: "Test", hint: "", par, grid };
  return parseLevel(raw);
}

/** Replay a list of flips from the starting orientation. */
function replay(level: Level, flips: number[]) {
  let states = initialStates(level);
  for (const i of flips) states = flipMirror(states, i);
  return states;
}

describe("solve", () => {
  it("returns zero moves and no flips for an already lit board", () => {
    const level = make([">..T"]);
    const solution = solve(level);
    expect(solution).toEqual({ moves: 0, flips: [], finalStates: [] });
    expect(hint(level, initialStates(level))).toBeNull();
  });

  it("finds the single mirror flip of the first puzzle", () => {
    const level = LEVELS[0];
    const solution = solve(level);
    expect(solution).not.toBeNull();
    expect(solution!.moves).toBe(1);
    expect(solution!.flips).toEqual([0]);
    expect(trace(level, solution!.finalStates).won).toBe(true);
  });

  it("finds a two-flip solution for Turning Point", () => {
    const level = LEVELS[1];
    const solution = solve(level)!;
    expect(solution.moves).toBe(2);
    expect(solution.flips).toHaveLength(2);
    expect(trace(level, replay(level, solution.flips)).won).toBe(true);
    expect(trace(level, solution.finalStates).won).toBe(true);
    expect(trace(level, initialStates(level)).won).toBe(false);
  });

  it("never proposes the same mirror twice in a shortest solution", () => {
    for (const level of LEVELS) {
      const solution = solve(level)!;
      expect(new Set(solution.flips).size).toBe(solution.flips.length);
    }
  });

  it("returns null when no mirror arrangement can light every crystal", () => {
    const walledOff = make([">#T"]);
    expect(solve(walledOff)).toBeNull();
    expect(hint(walledOff, [])).toBeNull();

    // The crystal sits in a pocket no beam can enter.
    const pocket = make([
      ">..#.",
      ".../.",
      "..T..",
      ".....",
    ]);
    expect(solve(pocket)).toBeNull();
  });

  it("finds the minimum, not merely a solution", () => {
    // Mirror 0 must flip; mirror 1 is a decoy that never needs touching.
    const level = make([
      ">/..",
      "\\...",
      ".T..",
    ]);
    const solution = solve(level)!;
    expect(solution.moves).toBe(1);
    expect(solution.flips).toEqual([0]);
    expect(trace(level, solution.finalStates).won).toBe(true);
    expect(trace(level, initialStates(level)).won).toBe(false);
  });

  it("accepts a custom starting configuration", () => {
    const level = LEVELS[1];
    const solvedStates = replay(level, solve(level)!.flips);
    const fromWin = solve(level, solvedStates)!;
    expect(fromWin.moves).toBe(0);

    const otherStart: MirrorOrientation[] = ["/", "/"];
    const fromOther = solve(level, otherStart)!;
    expect(trace(level, otherStart).won).toBe(false);
    let states = otherStart;
    for (const flip of fromOther.flips) states = flipMirror(states, flip);
    expect(trace(level, states).won).toBe(true);
    expect(fromOther.moves).toBeLessThanOrEqual(2);
  });

  it("respects maxStates as a safety valve", () => {
    // A board with mirrors that don't help is unsolvable; a tiny cap should
    // still return null rather than throw.
    const level = LEVELS[3];
    expect(solve(level, initialStates(level), { maxStates: 1 })).toBeNull();
  });
});

describe("hint", () => {
  it("suggests a flip that reduces the remaining distance by one", () => {
    for (let i = 0; i < LEVELS.length; i++) {
      const level = LEVELS[i];
      let states = initialStates(level);
      const total = solve(level, states)!.moves;
      expect(total).toBe(level.par);

      for (let step = 0; step < total; step++) {
        const before = solve(level, states)!.moves;
        const nextMirror = hint(level, states);
        expect(nextMirror).not.toBeNull();
        expect(nextMirror).toBeGreaterThanOrEqual(0);
        expect(nextMirror).toBeLessThan(level.mirrors.length);

        states = flipMirror(states, nextMirror!);
        const after = solve(level, states)!.moves;
        expect(after).toBe(before - 1);
      }

      expect(trace(level, states).won).toBe(true);
      expect(hint(level, states)).toBeNull();
    }
  });

  it("matches the first flip of a shortest solution", () => {
    const level = levelByIndex(5);
    const solution = solve(level)!;
    expect(hint(level, initialStates(level))).toBe(solution.flips[0]);
  });
});
