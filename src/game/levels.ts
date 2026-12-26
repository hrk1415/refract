import { parseLevel, type Level, type RawLevel } from "./engine";

/**
 * The twelve hand-picked Refract puzzles. Each grid is verified for
 * solvability and minimum-move par by tests/levels.test.ts.
 *
 * Symbols: . empty   # wall   > < ^ v emitter   T crystal   / \ rotatable mirror
 */
export const RAW_LEVELS: RawLevel[] = [
  {
    id: "level-1",
    title: "First Light",
    hint: "Click the mirror to turn it. Light bounces off both faces at a right angle.",
    par: 1,
    grid: [
      "\\...T",
      ".###.",
      "...#.",
      "^...#",
    ],
  },
  {
    id: "level-2",
    title: "Turning Point",
    hint: "One mirror alone can't reach the crystal. Two turns will.",
    par: 2,
    grid: [
      ".....",
      "\\/...",
      ".T...",
      "..##.",
      "^#...",
    ],
  },
  {
    id: "level-3",
    title: "Switchback",
    hint: "Send the beam down, across, and back up again.",
    par: 3,
    grid: [
      "#....",
      ".#.T.",
      ">/...",
      "..#..",
      "./T\\.",
    ],
  },
  {
    id: "level-4",
    title: "Staircase",
    hint: "Three mirrors, three steps: left, down, right, down.",
    par: 3,
    grid: [
      "..#..v",
      "../T.\\",
      "..//..",
      ".#.T..",
      "...##.",
    ],
  },
  {
    id: "level-5",
    title: "Serpentine",
    hint: "The beam starts in the bottom-left corner. Lift it off the left wall, then let it snake.",
    par: 4,
    grid: [
      ".#..##",
      "#..#..",
      "\\/....",
      "./.T./",
      "......",
      "^.T../",
    ],
  },
  {
    id: "level-6",
    title: "Twin Beams",
    hint: "Two emitters, two crystals. Each beam needs two turns — keep them out of each other's way.",
    par: 4,
    grid: [
      "T.v#/<",
      "/.\\#..",
      "..\\.\\#",
      "..T.#.",
      "......",
      "......",
    ],
  },
  {
    id: "level-7",
    title: "Detour",
    hint: "Let the beam fall straight down first. The other crystal waits at the top-right, past the mirrors on the right edge.",
    par: 4,
    grid: [
      "#..#v.T",
      ".#.....",
      "....T\\\\",
      "...#\\./",
      "#....//",
      "......#",
    ],
  },
  {
    id: "level-8",
    title: "Undertow",
    hint: "Both beams need to climb. Use the bottom corners to send one up each side.",
    par: 5,
    grid: [
      "...#v#",
      "#.....",
      "#.T..T",
      "/.\\...",
      "/./...",
      "..^./\\",
    ],
  },
  {
    id: "level-9",
    title: "The Weave",
    hint: "The beam enters from the right and winds through three crystals before it can rest.",
    par: 4,
    grid: [
      ".##....",
      ".##.\\\\.",
      "#...\\.<",
      "T/#....",
      "......\\",
      ".....T.",
      "./.T.\\.",
    ],
  },
  {
    id: "level-10",
    title: "Homecoming",
    hint: "One beam must loop all the way around and come home. The lower emitter just needs a clear column.",
    par: 5,
    grid: [
      "..#.\\.<",
      "#.\\.\\..",
      "...#..T",
      "#.T....",
      "..\\\\.T.",
      ".../..\\",
      "...#.^.",
    ],
  },
  {
    id: "level-11",
    title: "Labyrinth",
    hint: "Eight mirrors, but you may not need every one. Follow the crystals from the middle to the edge.",
    par: 5,
    grid: [
      "#..#.v.",
      ".#.\\.\\#",
      ".#.....",
      "./.T\\\\.",
      "T...\\..",
      "./T\\...",
      "..#....",
    ],
  },
  {
    id: "level-12",
    title: "Last Light",
    hint: "Both emitters must work together. Lift one beam from the bottom-left, and guide the other across the top.",
    par: 5,
    grid: [
      ".v.....",
      "...#...",
      "..T\\/..",
      "#\\/....",
      "..#T...",
      "..\\\\...",
      ">.\\#T#.",
      "\\..#..#",
    ],
  },
];

/** Parsed, validated levels in play order. */
export const LEVELS: Level[] = RAW_LEVELS.map(parseLevel);

export function levelByIndex(index: number): Level {
  const clamped = Math.max(0, Math.min(LEVELS.length - 1, index));
  return LEVELS[clamped];
}
