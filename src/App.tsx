import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Star,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Board } from "./components/Board";
import { DailyLightCard } from "./components/DailyLightCard";
import { SoundEngine } from "./audio/sound";
import {
  flipMirror,
  initialStates,
  trace,
  type MirrorOrientation,
} from "./game/engine";
import { LEVELS } from "./game/levels";
import { hint as findHint } from "./game/solver";
import {
  loadProgress,
  recordWin,
  saveProgress,
  starsFor,
  type Progress,
} from "./game/progress";

interface GameState {
  progress: Progress;
  levelIndex: number;
  states: MirrorOrientation[];
  history: MirrorOrientation[][];
  hintMirror: number | null;
}

function levelIndexFromHash(): number | null {
  if (typeof window === "undefined") return null;
  const match = window.location.hash.match(/^#level-(\d+)$/);
  if (!match) return null;
  const index = Number(match[1]) - 1;
  return Number.isInteger(index) && index >= 0 && index < LEVELS.length ? index : null;
}

function startingLevelIndex(progress: Progress): number {
  const fromHash = levelIndexFromHash();
  if (fromHash !== null) return fromHash;
  const saved = LEVELS.findIndex((level) => level.id === progress.currentLevelId);
  if (saved >= 0) return saved;
  const firstOpen = LEVELS.findIndex((level) => !progress.best[level.id]);
  return firstOpen >= 0 ? firstOpen : 0;
}

function createInitialState(): GameState {
  const progress = loadProgress();
  const levelIndex = startingLevelIndex(progress);
  return {
    progress,
    levelIndex,
    states: initialStates(LEVELS[levelIndex]),
    history: [],
    hintMirror: null,
  };
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function App() {
  const [game, setGame] = useState<GameState>(createInitialState);
  const soundRef = useRef<SoundEngine | null>(null);
  const mutedRef = useRef(game.progress.muted);
  const winTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const initialLevelNumberRef = useRef(game.levelIndex + 1);

  const level = LEVELS[game.levelIndex];
  const result = useMemo(() => trace(level, game.states), [level, game.states]);
  const won = result.won;
  const moves = game.history.length;
  const earnedStars = won ? starsFor(moves, level.par) : 0;
  const bestRecord = game.progress.best[level.id];
  const clearedCount = LEVELS.filter((lvl) => Boolean(game.progress.best[lvl.id])).length;
  const allCleared = clearedCount === LEVELS.length;
  const isLastLevel = game.levelIndex === LEVELS.length - 1;

  // Keep the ref in sync so delayed sounds honour the latest mute setting.
  useEffect(() => {
    mutedRef.current = game.progress.muted;
  }, [game.progress.muted]);

  // Give the first visit a shareable deep link.
  useEffect(() => {
    if (levelIndexFromHash() === null) {
      window.history.replaceState(null, "", `#level-${initialLevelNumberRef.current}`);
    }
  }, []);

  // Browser back/forward or a manually edited hash switches puzzle.
  useEffect(() => {
    const onHashChange = () => {
      const index = levelIndexFromHash();
      if (index !== null) goToLevel(index, false);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Clean up audio and timers when the app unmounts.
  useEffect(() => {
    return () => {
      if (winTimerRef.current !== null) window.clearTimeout(winTimerRef.current);
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
      soundRef.current?.dispose();
    };
  }, []);

  // Move focus to the primary win action for keyboard users.
  useEffect(() => {
    if (won) nextButtonRef.current?.focus({ preventScroll: true });
  }, [won]);

  function getSound(): SoundEngine {
    if (!soundRef.current) soundRef.current = new SoundEngine();
    return soundRef.current;
  }

  function clearHintTimer(): void {
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }

  function clearWinTimer(): void {
    if (winTimerRef.current !== null) {
      window.clearTimeout(winTimerRef.current);
      winTimerRef.current = null;
    }
  }

  function scheduleWinSound(): void {
    clearWinTimer();
    winTimerRef.current = window.setTimeout(() => {
      winTimerRef.current = null;
      const sound = getSound();
      sound.setEnabled(!mutedRef.current);
      sound.win();
    }, 180);
  }

  function goToLevel(rawIndex: number, updateHash = true): void {
    const total = LEVELS.length;
    const index = ((rawIndex % total) + total) % total;
    clearWinTimer();
    clearHintTimer();

    setGame((prev) => {
      if (prev.levelIndex === index) return prev;
      const target = LEVELS[index];
      const progress = { ...prev.progress, currentLevelId: target.id };
      saveProgress(progress);
      return {
        progress,
        levelIndex: index,
        states: initialStates(target),
        history: [],
        hintMirror: null,
      };
    });

    if (updateHash) {
      window.history.replaceState(null, "", `#level-${index + 1}`);
      if (!prefersReducedMotion()) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  }

  function handleFlip(mirrorIndex: number): void {
    if (won) return;
    if (mirrorIndex < 0 || mirrorIndex >= game.states.length) return;

    const nextStates = flipMirror(game.states, mirrorIndex);
    const nextResult = trace(level, nextStates);
    const history = [...game.history, game.states];
    let progress = game.progress;

    if (nextResult.won) {
      progress = recordWin(progress, level.id, history.length, level.par);
    }

    clearHintTimer();
    saveProgress(progress);
    setGame({ ...game, progress, states: nextStates, history, hintMirror: null });

    const sound = getSound();
    sound.setEnabled(!progress.muted);
    sound.turn(nextStates[mirrorIndex]);
    if (nextResult.won) {
      scheduleWinSound();
    } else if (nextResult.litCount > result.litCount) {
      sound.crystal();
    }
  }

  function handleUndo(): void {
    if (won || game.history.length === 0) return;
    const history = game.history.slice(0, -1);
    const states = game.history[game.history.length - 1];
    clearHintTimer();
    setGame({ ...game, states, history, hintMirror: null });
    const sound = getSound();
    sound.setEnabled(!game.progress.muted);
    sound.nudge();
  }

  function replayLevel(): void {
    clearWinTimer();
    clearHintTimer();
    const sound = getSound();
    sound.setEnabled(!game.progress.muted);
    sound.nudge();
    setGame({
      ...game,
      states: initialStates(level),
      history: [],
      hintMirror: null,
    });
  }

  function handleReset(): void {
    if (won || game.history.length === 0) return;
    const fresh = initialStates(level);
    const alreadyFresh =
      game.history.length === 0 && fresh.every((state, i) => state === game.states[i]);
    clearHintTimer();
    if (alreadyFresh) {
      setGame({ ...game, hintMirror: null });
      return;
    }
    setGame({ ...game, states: fresh, history: [], hintMirror: null });
    const sound = getSound();
    sound.setEnabled(!game.progress.muted);
    sound.nudge();
  }

  function handleHint(): void {
    if (won) return;
    const mirror = findHint(level, game.states);
    if (mirror === null) return;
    clearHintTimer();
    setGame({ ...game, hintMirror: mirror });
    const sound = getSound();
    sound.setEnabled(!game.progress.muted);
    sound.hint();
    hintTimerRef.current = window.setTimeout(() => {
      hintTimerRef.current = null;
      setGame((prev) =>
        prev.hintMirror === mirror ? { ...prev, hintMirror: null } : prev,
      );
    }, 7000);
  }

  function toggleMute(): void {
    const muted = !game.progress.muted;
    const progress = { ...game.progress, muted };
    saveProgress(progress);
    setGame({ ...game, progress });
    mutedRef.current = muted;
    const sound = getSound();
    sound.setEnabled(!muted);
    if (!muted) sound.hint();
  }

  function nextLevel(): void {
    goToLevel(game.levelIndex + 1);
  }

  // Keyboard shortcuts. The effect re-binds whenever the game state changes so
  // the handlers always see fresh state.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "z" || key === "u") {
        event.preventDefault();
        handleUndo();
      } else if (key === "r") {
        if (!won) {
          event.preventDefault();
          handleReset();
        }
      } else if (key === "h") {
        if (!won) {
          event.preventDefault();
          handleHint();
        }
      } else if (key === "m") {
        event.preventDefault();
        toggleMute();
      } else if (key === "n" && won) {
        event.preventDefault();
        nextLevel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const soundMuted = game.progress.muted;

  return (
    <div className="app">
      <header className="site-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 44 44" fill="none">
                <rect width="44" height="44" rx="13" fill="#0f1a33" />
                <rect
                  x="0.8"
                  y="0.8"
                  width="42.4"
                  height="42.4"
                  rx="12.2"
                  stroke="rgba(255,209,102,0.34)"
                  strokeWidth="1.6"
                />
                <path
                  d="M7.5 29.5h9.2l8.6-14h7.2"
                  stroke="url(#brand-beam)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M22 8.5 33.5 31H10.5L22 8.5Z"
                  stroke="rgba(125,211,252,0.55)"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <circle cx="35.5" cy="15.5" r="2.7" fill="#ffe9a8" />
                <defs>
                  <linearGradient
                    id="brand-beam"
                    x1="7.5"
                    y1="29.5"
                    x2="34"
                    y2="15"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#ffd166" />
                    <stop offset="1" stopColor="#ff8c42" />
                  </linearGradient>
                </defs>
              </svg>
            </span>
            <div className="brand-text">
              <h1 className="brand-name">Refract</h1>
              <p className="brand-tag">Bend the light. Wake the crystals.</p>
            </div>
          </div>
          <div className="header-actions">
            <span className="header-count">
              {clearedCount === 0 ? "12 light puzzles" : `${clearedCount} of 12 solved`}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleMute}
              aria-label={soundMuted ? "Unmute sound" : "Mute sound"}
              aria-pressed={soundMuted}
              title={soundMuted ? "Unmute sound (M)" : "Mute sound (M)"}
            >
              {soundMuted ? <VolumeX size={19} /> : <Volume2 size={19} />}
            </button>
          </div>
        </div>
      </header>

      <main className="game-shell">
        <section
          className="stage"
          aria-labelledby="level-heading"
          data-level-id={level.id}
        >
          <Board
            level={level}
            states={game.states}
            result={result}
            onFlip={handleFlip}
            locked={won}
            hintMirror={game.hintMirror}
          />

          {won && (
            <div className="win-overlay" role="dialog" aria-modal="true" aria-labelledby="win-title">
              <div className="win-card">
                <div className="win-badge" aria-hidden="true">
                  <Sparkles size={20} />
                </div>
                <p className="win-kicker">
                  {allCleared ? "Every puzzle solved" : "Puzzle complete"}
                </p>
                <h2 id="win-title" className="win-title">
                  {isLastLevel ? "Final crystal lit" : "Light restored"}
                </h2>
                <div
                  className="win-stars"
                  role="img"
                  aria-label={`${earnedStars} out of 3 stars`}
                >
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      aria-hidden="true"
                      className={`win-star${n <= earnedStars ? " filled" : ""}`}
                      fill={n <= earnedStars ? "currentColor" : "none"}
                      strokeWidth={1.8}
                    />
                  ))}
                </div>
                <p className="win-meta">
                  {moves} {moves === 1 ? "move" : "moves"} · par {level.par}
                  {bestRecord ? ` · best ${bestRecord.bestMoves}` : ""}
                </p>
                <div className="win-actions">
                  <button
                    ref={nextButtonRef}
                    type="button"
                    className="btn btn-primary"
                    onClick={nextLevel}
                  >
                    {isLastLevel ? "Back to the start" : "Next puzzle"}
                    <ArrowRight size={17} />
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={replayLevel}>
                    <RotateCcw size={15} />
                    Replay this puzzle
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        <aside className="panel" aria-label="Puzzle details and controls">
          <div className="panel-block panel-intro">
            <div className="level-meta">
              <span className="eyebrow">
                Puzzle {String(game.levelIndex + 1).padStart(2, "0")}
                <span className="meta-slash"> / </span>
                {LEVELS.length}
              </span>
              <span className={`status-pill${won ? " is-won" : ""}`}>
                {won ? (
                  <>
                    <Check size={12} strokeWidth={2.6} aria-hidden="true" /> Solved
                  </>
                ) : (
                  `${result.litCount} of ${result.targetCount} lit`
                )}
              </span>
            </div>
            <h2 id="level-heading" className="level-title">
              {level.title}
            </h2>
            <p className="level-hint">{level.hint}</p>
          </div>

          <div className="panel-block panel-stats">
            <div className="stat-grid">
              <div className="stat">
                <span className="stat-label">Moves</span>
                <span className="stat-value">{moves}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Par</span>
                <span className="stat-value">{level.par}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Crystals</span>
                <span className="stat-value crystal-stat">
                  <span>
                    {result.litCount}/{result.targetCount}
                  </span>
                  <span className="crystal-pips" aria-hidden="true">
                    {result.litTargets.map((lit, i) => (
                      <span key={i} className={`pip${lit ? " lit" : ""}`} />
                    ))}
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="panel-block panel-actions">
            <div className="action-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleUndo}
                disabled={won || game.history.length === 0}
                title="Undo last turn (Z)"
              >
                <Undo2 size={16} aria-hidden="true" />
                Undo
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleReset}
                disabled={won || game.history.length === 0}
                title="Reset this puzzle (R)"
              >
                <RotateCcw size={15} aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                className="btn btn-hint"
                onClick={handleHint}
                disabled={won}
                title="Highlight the next best mirror (H)"
              >
                <Lightbulb size={16} aria-hidden="true" />
                Hint
              </button>
            </div>
            <p
              className={`hint-note${game.hintMirror !== null ? " visible" : ""}`}
              role="status"
              aria-live="polite"
            >
              {game.hintMirror !== null
                ? "Hint: turn the mirror pulsing in gold."
                : "\u00A0"}
            </p>
          </div>

          <DailyLightCard onPlay={goToLevel} />

          <div className="panel-block panel-picker">
            <div className="picker-head">
              <h3 className="picker-title">Puzzles</h3>
              <span className="picker-count">
                {clearedCount} / {LEVELS.length} cleared
              </span>
            </div>
            <div className="level-grid">
              {LEVELS.map((lvl, index) => {
                const record = game.progress.best[lvl.id];
                const isCurrent = index === game.levelIndex;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    className={`level-chip${isCurrent ? " current" : ""}${
                      record ? " cleared" : ""
                    }`}
                    onClick={() => goToLevel(index)}
                    disabled={isCurrent}
                    aria-current={isCurrent ? "true" : undefined}
                    aria-label={`Puzzle ${index + 1}: ${lvl.title}${
                      record
                        ? `, cleared in ${record.bestMoves} moves with ${record.stars} star${
                            record.stars > 1 ? "s" : ""
                          }`
                        : ", not cleared yet"
                    }`}
                  >
                    <span className="chip-num">{String(index + 1).padStart(2, "0")}</span>
                    <span className="chip-stars" aria-hidden="true">
                      {record ? "★".repeat(record.stars) : "·"}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="shortcut-line" aria-hidden="true">
              <kbd>Z</kbd> undo <span>·</span> <kbd>R</kbd> reset <span>·</span>{" "}
              <kbd>H</kbd> hint <span>·</span> <kbd>M</kbd> sound
            </p>
          </div>
        </aside>
      </main>

      <footer className="site-footer">
        <span>Refract — twelve hand-built puzzles of light and mirrors.</span>
        <span>
          Developer: <strong>Hasinur</strong> · X:{" "}
          <a href="https://x.com/hasinur1995" target="_blank" rel="noreferrer noopener">
            @hasinur1995
          </a>{" "}
          · GitHub:{" "}
          <a href="https://github.com/hrk1415" target="_blank" rel="noreferrer noopener">
            github.com/hrk1415
          </a>
        </span>
      </footer>
    </div>
  );
}
