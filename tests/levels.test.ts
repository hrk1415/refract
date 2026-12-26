import { describe, expect, it } from "vitest";
import {
  initialStates,
  parseLevel,
  trace,
  type MirrorOrientation,
} from "../src/game/engine";
import { solve } from "../src/game/solver";
import { LEVELS, RAW_LEVELS, levelByIndex } from "../src/game/levels";

describe("the shipped levels", () => {
  it("ships twelve puzzles with unique ids and titles", () => {
    expect(LEVELS).toHaveLength(12);
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(12);
    expect(new Set(LEVELS.map((l) => l.title)).size).toBe(12);
    LEVELS.forEach((level, i) => {
      expect(level.id).toBe(`level-${i + 1}`);
      expect(level.title.length).toBeGreaterThan(2);
      expect(level.hint.length).toBeGreaterThan(20);
    });
  });

  it("is exactly the parsed RAW_LEVELS", () => {
    expect(LEVELS).toHaveLength(RAW_LEVELS.length);
    RAW_LEVELS.forEach((raw, i) => {
      expect(LEVELS[i]).toEqual(parseLevel(raw));
    });
  });

  it("parses every grid into a clean rectangle", () => {
    for (const level of LEVELS) {
      expect(level.grid).toHaveLength(level.rows);
      for (const row of level.grid) expect(row).toHaveLength(level.cols);
      expect(level.emitters.length).toBeGreaterThanOrEqual(1);
      expect(level.targets.length).toBeGreaterThanOrEqual(1);
    }
  });

  for (const level of LEVELS) {
    it(`${level.id} · ${level.title} — solvable in exactly par ${level.par}`, () => {
      const initial = trace(level, initialStates(level));
      expect(initial.won).toBe(false);
      expect(initial.litCount).toBeLessThan(level.targets.length);

      const solution = solve(level);
      expect(solution).not.toBeNull();
      expect(solution!.moves).toBe(level.par);
      expect(solution!.flips).toHaveLength(level.par);
      expect(new Set(solution!.flips).size).toBe(level.par);

      const solved = trace(level, solution!.finalStates);
      expect(solved.won).toBe(true);
      expect(solved.litTargets.every(Boolean)).toBe(true);

      // The winning line should genuinely use the mirror hardware.
      const usedMirrors = new Set<number>();
      for (const beam of solved.beams) {
        for (const p of beam.points) {
          const r = Math.round(p.y - 0.5);
          const c = Math.round(p.x - 0.5);
          if (Math.abs(p.x - (c + 0.5)) > 1e-9 || Math.abs(p.y - (r + 0.5)) > 1e-9) continue;
          if (r < 0 || r >= level.rows || c < 0 || c >= level.cols) continue;
          const cell = level.cells[r][c];
          if (cell.kind === "mirror") usedMirrors.add(cell.mirrorIndex);
        }
      }
      expect(usedMirrors.size).toBeGreaterThanOrEqual(Math.min(level.mirrors.length, level.par + 1));
    });
  }

  it("introduces the mechanics in a sensible order", () => {
    expect(LEVELS[0].par).toBe(1);
    expect(LEVELS[0].targets).toHaveLength(1);
    expect(LEVELS[1].par).toBe(2);
    const firstTwoEmitter = LEVELS.findIndex((l) => l.emitters.length === 2);
    expect(firstTwoEmitter).toBeGreaterThanOrEqual(4);
    const firstThreeTargets = LEVELS.findIndex((l) => l.targets.length >= 3);
    expect(firstThreeTargets).toBeGreaterThanOrEqual(7);
    expect(LEVELS.at(-1)!.emitters).toHaveLength(2);
    expect(LEVELS.at(-1)!.targets.length).toBeGreaterThanOrEqual(3);
  });

  it("has a tight solution space on the harder boards", () => {
    for (const level of LEVELS.slice(3)) {
      const total = 1 << level.mirrors.length;
      let wins = 0;
      for (let mask = 0; mask < total; mask++) {
        const states: MirrorOrientation[] = level.mirrors.map((_, i) =>
          (mask >> i) & 1 ? "\\" : "/",
        );
        if (trace(level, states).won) wins++;
      }
      expect(wins / total).toBeLessThanOrEqual(0.08);
    }
  });

  it("clamps levelByIndex into range", () => {
    expect(levelByIndex(-5).id).toBe("level-1");
    expect(levelByIndex(0).id).toBe("level-1");
    expect(levelByIndex(5).id).toBe("level-6");
    expect(levelByIndex(999).id).toBe("level-12");
  });
});
