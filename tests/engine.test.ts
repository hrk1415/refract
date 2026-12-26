import { describe, expect, it } from "vitest";
import {
  EMITTER_CHARS,
  LevelParseError,
  beamPolylines,
  flipMirror,
  initialStates,
  parseLevel,
  reflect,
  toggleOrientation,
  trace,
  type RawLevel,
} from "../src/game/engine";

function make(grid: string[], par = 0) {
  const raw: RawLevel = { id: "test", title: "Test", hint: "", par, grid };
  return parseLevel(raw);
}

describe("parseLevel", () => {
  it("indexes emitters, mirrors and targets in row-major order", () => {
    const level = make([
      ">./.T",
      ".....",
      "^.\\..",
      "..T.#",
    ]);

    expect(level.rows).toBe(4);
    expect(level.cols).toBe(5);
    expect(level.emitters).toEqual([
      { r: 0, c: 0, dr: 0, dc: 1 },
      { r: 2, c: 0, dr: -1, dc: 0 },
    ]);
    expect(level.mirrors).toEqual([
      { r: 0, c: 2, initial: "/" },
      { r: 2, c: 2, initial: "\\" },
    ]);
    expect(level.targets).toEqual([
      { r: 0, c: 4 },
      { r: 3, c: 2 },
    ]);
    expect(level.cells[0][3].kind).toBe("empty");
    expect(level.cells[0][2].mirrorIndex).toBe(0);
    expect(level.cells[3][2].targetIndex).toBe(1);
    expect(level.cells[2][0].emitterIndex).toBe(1);
    expect(level.cells[3][4].kind).toBe("wall");
  });

  it("understands every emitter character", () => {
    expect(EMITTER_CHARS).toEqual({
      "^": { dr: -1, dc: 0 },
      v: { dr: 1, dc: 0 },
      "<": { dr: 0, dc: -1 },
      ">": { dr: 0, dc: 1 },
    });
  });

  it("rejects ragged grids", () => {
    expect(() => make([">..T", "..."])).toThrowError(LevelParseError);
    expect(() => make([">..T", "..."])).toThrow(/row 1 has 3 cells, expected 4/);
  });

  it("rejects empty grids and empty rows", () => {
    expect(() => make([])).toThrow(/empty grid/);
    expect(() => make([""])).toThrow(/empty first row/);
  });

  it("rejects unknown symbols with coordinates", () => {
    expect(() => make([">..X", "...."])).toThrow(/"X" at row 0, col 3/);
  });

  it("requires an emitter, a target and a valid par", () => {
    expect(() => make(["....", "...."])).toThrow(/at least one emitter/);
    expect(() => make([">....", "....."])).toThrow(/at least one crystal/);
    expect(() => make([">..T"], -1)).toThrow(/non-negative integer par/);
    expect(() => make([">..T"], 1.5)).toThrow(/non-negative integer par/);
  });
});

describe("mirror helpers", () => {
  it("toggles orientations", () => {
    expect(toggleOrientation("/")).toBe("\\");
    expect(toggleOrientation("\\")).toBe("/");
  });

  it("flips exactly one mirror without mutating the input", () => {
    const states = ["/", "\\", "/"] as const;
    const next = flipMirror(states, 1);
    expect(next).toEqual(["/", "/", "/"]);
    expect(states).toEqual(["/", "\\", "/"]);
    expect(() => flipMirror(states, 3)).toThrow(RangeError);
    expect(() => flipMirror(states, -1)).toThrow(RangeError);
  });

  it("reflects all four directions off each mirror", () => {
    const cases: Array<[number, number, "/" | "\\", number, number]> = [
      [0, 1, "/", -1, 0], // right -> up
      [-1, 0, "/", 0, 1], // up -> right
      [0, -1, "/", 1, 0], // left -> down
      [1, 0, "/", 0, -1], // down -> left
      [0, 1, "\\", 1, 0], // right -> down
      [1, 0, "\\", 0, 1], // down -> right
      [0, -1, "\\", -1, 0], // left -> up
      [-1, 0, "\\", 0, -1], // up -> left
    ];
    for (const [dr, dc, mirror, outDr, outDc] of cases) {
      expect(reflect(dr, dc, mirror)).toEqual({ dr: outDr, dc: outDc });
    }
  });
});

describe("trace", () => {
  it("starts mirror states from the grid", () => {
    const level = make([">/\\..", "....T"]);
    expect(initialStates(level)).toEqual(["/", "\\"]);
  });

  it("lights crystals the beam passes through and walks out to the frame", () => {
    const level = make([">.T.T"]);
    const result = trace(level, []);
    expect(result.litTargets).toEqual([true, true]);
    expect(result.litCount).toBe(2);
    expect(result.targetCount).toBe(2);
    expect(result.won).toBe(true);
    expect(result.beams).toHaveLength(1);
    expect(result.beams[0].points[0]).toEqual({ x: 0.5, y: 0.5 });
    // ends on the frame at x = cols, not beyond it
    expect(result.beams[0].points.at(-1)).toEqual({ x: 5, y: 0.5 });
  });

  it("reflects off a correctly oriented mirror", () => {
    const level = make(["/.T", "...", "^.."]);
    const result = trace(level, ["/"]);
    expect(result.won).toBe(true);
    expect(result.beams[0].points).toEqual([
      { x: 0.5, y: 2.5 },
      { x: 0.5, y: 1.5 },
      { x: 0.5, y: 0.5 },
      { x: 1.5, y: 0.5 },
      { x: 2.5, y: 0.5 },
      { x: 3, y: 0.5 },
    ]);
  });

  it("misses the crystal when the mirror faces the other way", () => {
    const level = make(["/.T", "...", "^.."]);
    const result = trace(level, ["\\"]);
    expect(result.litTargets).toEqual([false]);
    expect(result.won).toBe(false);
    // up -> left -> exits the left edge
    expect(result.beams[0].points.at(-1)).toEqual({ x: 0, y: 0.5 });
  });

  it("stops at a wall's boundary", () => {
    const level = make([">#.T"]);
    const result = trace(level, []);
    expect(result.won).toBe(false);
    expect(result.beams[0].points).toEqual([
      { x: 0.5, y: 0.5 },
      { x: 1, y: 0.5 },
    ]);
  });

  it("lets one beam light several crystals around corners", () => {
    const level = make([
      ".....",
      "T.T..",
      "....^",
    ]);
    const result = trace(level, []);
    expect(result.litCount).toBe(0);

    const bounce = make([
      "/T.T.",
      ".....",
      ".....",
      "^....",
    ]);
    // up -> right along the top row, through both crystals, then off the edge
    const bounced = trace(bounce, ["/"]);
    expect(bounced.litTargets).toEqual([true, true]);
    expect(bounced.won).toBe(true);
  });

  it("traces multiple emitters independently and stops at other emitters", () => {
    const level = make([
      ">..<",
      "T...",
    ]);
    const result = trace(level, []);
    expect(result.beams).toHaveLength(2);
    // Both beams collide with each other's emitter at the boundary.
    expect(result.beams[0].points.at(-1)).toEqual({ x: 3, y: 0.5 });
    expect(result.beams[1].points.at(-1)).toEqual({ x: 1, y: 0.5 });
    expect(result.litCount).toBe(0);
  });

  it("stops when a beam returns to its own emitter", () => {
    const level = make([
      "T...",
      "./.<",
      ".\\./",
    ]);
    const result = trace(level, initialStates(level));
    const points = result.beams[0].points;
    //  >>> left, / turns down, \\ turns right, / turns up into the emitter
    expect(points).toEqual([
      { x: 3.5, y: 1.5 },
      { x: 2.5, y: 1.5 },
      { x: 1.5, y: 1.5 },
      { x: 1.5, y: 2.5 },
      { x: 2.5, y: 2.5 },
      { x: 3.5, y: 2.5 },
      { x: 3.5, y: 2.0 },
    ]);
    expect(result.won).toBe(false);
  });

  it("terminates cleanly on a board containing a closed mirror loop", () => {
    const level = make([
      "....>",
      "./\\..",
      ".\\/..",
      ".....",
      "....T",
    ]);
    const result = trace(level, initialStates(level));
    expect(result.beams).toHaveLength(1);
    expect(result.beams[0].points.length).toBeLessThan(30);
    expect(result.beams[0].points.at(-1)).toEqual({ x: 5, y: 0.5 });
    expect(result.litCount).toBe(0);
  });

  it("rejects a mismatched state count", () => {
    const level = make([">./T"]);
    expect(() => trace(level, [])).toThrow(RangeError);
    expect(() => trace(level, ["/", "\\"])).toThrow(RangeError);
  });

  it("formats beams as SVG polyline strings", () => {
    const level = make([">T"]);
    const result = trace(level, []);
    expect(beamPolylines(result)).toEqual(["0.500,0.500 1.500,0.500 2.000,0.500"]);
  });
});
