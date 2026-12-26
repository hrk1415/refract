export type Stars = 1 | 2 | 3;

export interface LevelRecord {
  bestMoves: number;
  stars: Stars;
}

export interface Progress {
  best: Record<string, LevelRecord>;
  currentLevelId: string | null;
  muted: boolean;
}

export const PROGRESS_KEY = "refract.progress.v1";

const EMPTY_PROGRESS: Progress = { best: {}, currentLevelId: null, muted: false };

/** 3 stars for a par run, 2 within two extra flips, 1 for finishing at all. */
export function starsFor(moves: number, par: number): Stars {
  if (moves <= par) return 3;
  if (moves <= par + 2) return 2;
  return 1;
}

/** Record a cleared level, keeping the best (fewest moves) result. */
export function recordWin(
  progress: Progress,
  levelId: string,
  moves: number,
  par: number,
): Progress {
  const stars = starsFor(moves, par);
  const previous = progress.best[levelId];
  if (previous && previous.bestMoves <= moves) {
    return progress;
  }
  return {
    ...progress,
    best: {
      ...progress.best,
      [levelId]: { bestMoves: moves, stars: previous ? (Math.max(previous.stars, stars) as Stars) : stars },
    },
  };
}

export function safeStorage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function loadProgress(storage: Storage | null = safeStorage()): Progress {
  if (!storage) return { ...EMPTY_PROGRESS, best: {} };
  try {
    const raw = storage.getItem(PROGRESS_KEY);
    if (!raw) return { ...EMPTY_PROGRESS, best: {} };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { ...EMPTY_PROGRESS, best: {} };
    const data = parsed as Partial<Progress>;
    const best: Record<string, LevelRecord> = {};
    if (data.best && typeof data.best === "object") {
      for (const [id, value] of Object.entries(data.best)) {
        if (
          value &&
          typeof value === "object" &&
          Number.isInteger((value as LevelRecord).bestMoves) &&
          (value as LevelRecord).bestMoves >= 0 &&
          [1, 2, 3].includes((value as LevelRecord).stars)
        ) {
          best[id] = {
            bestMoves: (value as LevelRecord).bestMoves,
            stars: (value as LevelRecord).stars as Stars,
          };
        }
      }
    }
    return {
      best,
      currentLevelId: typeof data.currentLevelId === "string" ? data.currentLevelId : null,
      muted: data.muted === true,
    };
  } catch {
    return { ...EMPTY_PROGRESS, best: {} };
  }
}

export function saveProgress(progress: Progress, storage: Storage | null = safeStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage full or unavailable — progress simply isn't persisted.
  }
}
