import { describe, expect, it } from "vitest";
import {
  PROGRESS_KEY,
  loadProgress,
  recordWin,
  saveProgress,
  starsFor,
  type Progress,
} from "../src/game/progress";

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const empty: Progress = { best: {}, currentLevelId: null, muted: false };

class ThrowingStorage extends MemoryStorage {
  override getItem(): string | null {
    throw new Error("blocked");
  }
  override setItem(): void {
    throw new Error("quota");
  }
}

describe("starsFor", () => {
  it("awards three stars for a par run", () => {
    expect(starsFor(1, 1)).toBe(3);
    expect(starsFor(5, 5)).toBe(3);
  });

  it("awards two stars within two extra flips", () => {
    expect(starsFor(2, 1)).toBe(2);
    expect(starsFor(3, 1)).toBe(2);
    expect(starsFor(7, 5)).toBe(2);
  });

  it("awards one star beyond that", () => {
    expect(starsFor(4, 1)).toBe(1);
    expect(starsFor(8, 5)).toBe(1);
    expect(starsFor(20, 5)).toBe(1);
  });
});

describe("recordWin", () => {
  it("records a first clear", () => {
    const next = recordWin(empty, "level-1", 1, 1);
    expect(next.best["level-1"]).toEqual({ bestMoves: 1, stars: 3 });
    expect(empty.best).toEqual({});
  });

  it("keeps the better of two runs", () => {
    const first = recordWin(empty, "level-3", 5, 3); // 2 stars
    expect(first.best["level-3"]).toEqual({ bestMoves: 5, stars: 2 });

    // A worse or equal run does not replace the record.
    const worse = recordWin(first, "level-3", 6, 3);
    expect(worse).toBe(first);
    const equal = recordWin(first, "level-3", 5, 3);
    expect(equal).toBe(first);

    const better = recordWin(first, "level-3", 3, 3);
    expect(better.best["level-3"]).toEqual({ bestMoves: 3, stars: 3 });
    expect(better).not.toBe(first);
  });

  it("ignores a worse star count even if moves are fewer in a future variant", () => {
    const seeded: Progress = {
      ...empty,
      best: { "level-2": { bestMoves: 4, stars: 3 } },
    };
    const next = recordWin(seeded, "level-2", 3, 2);
    expect(next.best["level-2"]).toEqual({ bestMoves: 3, stars: 3 });
  });

  it("tracks levels independently", () => {
    let progress = recordWin(empty, "level-1", 1, 1);
    progress = recordWin(progress, "level-2", 4, 2);
    expect(Object.keys(progress.best).sort()).toEqual(["level-1", "level-2"]);
    expect(progress.best["level-2"]).toEqual({ bestMoves: 4, stars: 2 });
  });
});

describe("persistence", () => {
  it("round-trips through storage", () => {
    const storage = new MemoryStorage();
    const progress: Progress = {
      best: { "level-1": { bestMoves: 1, stars: 3 } },
      currentLevelId: "level-2",
      muted: true,
    };
    saveProgress(progress, storage);
    expect(storage.getItem(PROGRESS_KEY)).toContain("level-1");
    expect(loadProgress(storage)).toEqual(progress);
  });

  it("returns empty progress when nothing is stored", () => {
    expect(loadProgress(new MemoryStorage())).toEqual({
      best: {},
      currentLevelId: null,
      muted: false,
    });
    expect(loadProgress(null)).toEqual({ best: {}, currentLevelId: null, muted: false });
  });

  it("survives corrupt or partial data", () => {
    const storage = new MemoryStorage();
    storage.setItem(PROGRESS_KEY, "{not json");
    expect(loadProgress(storage).best).toEqual({});

    storage.setItem(PROGRESS_KEY, JSON.stringify("hello"));
    expect(loadProgress(storage).best).toEqual({});

    storage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        best: {
          "level-1": { bestMoves: 1, stars: 3 },
          bad1: { bestMoves: -2, stars: 2 },
          bad2: { bestMoves: 2, stars: 9 },
          bad3: "nope",
          bad4: { bestMoves: 1.5, stars: 1 },
        },
        currentLevelId: 42,
        muted: "yes",
      }),
    );
    const loaded = loadProgress(storage);
    expect(loaded.best).toEqual({ "level-1": { bestMoves: 1, stars: 3 } });
    expect(loaded.currentLevelId).toBeNull();
    expect(loaded.muted).toBe(false);
  });

  it("never throws when storage is blocked", () => {
    const storage = new ThrowingStorage();
    expect(loadProgress(storage).best).toEqual({});
    expect(() =>
      saveProgress({ best: {}, currentLevelId: null, muted: false }, storage),
    ).not.toThrow();
  });
});
