# Refract

A light-and-mirror logic puzzle. Every board has emitters (gold nozzles) firing beams, rotatable mirrors (`/` and `\`), walls, and crystal targets. Turn mirrors until every crystal is lit — in as few moves as possible.

Twelve hand-checked puzzles are generated and verified by a built-in breadth-first solver, so each board is guaranteed solvable and its **par** is the true minimum number of mirror turns.

## Run it

```bash
npm install
npm run dev        # http://localhost:5181
```

```bash
npm test           # 59 unit tests (engine, solver, levels, progress, Primus)
npm run build      # type-check + production bundle in dist/
npm run preview    # serve the production build on :5181
npm start          # tsx server/serve.ts: dist + Primus API on :5181 (override with PORT)
```

## How to play

- Click (or focus and press Enter/Space on) a mirror to rotate it 90°. The beams and crystals update instantly.
- A beam reflects off every mirror it touches, passes straight through crystals, and stops when it hits an emitter, a wall, or the edge of the board.
- A crystal is **lit** if any beam passes through its cell. Light every crystal to clear the puzzle.
- **Stars** — taken from real minimal play:
  - ★★★ finish in `par` moves or fewer
  - ★★ finish within `par + 2` moves
  - ★ finish at all
- **Hints** compute the shortest remaining solution from your current board and pulse the mirror you should turn next (so hints stay useful even after you've made mistakes).

### Controls

| Input | Action |
| --- | --- |
| Click / Enter / Space on mirror | Rotate mirror |
| `Z` or `U` | Undo last turn |
| `R` | Reset current puzzle |
| `H` | Hint (pulses the next correct mirror) |
| `M` | Mute / unmute generated sound |
| `N` | Next puzzle (while the win card is open) |

Progress (best moves, stars per puzzle, current puzzle, mute) is stored in `localStorage` under `refract.progress.v1`. Share a puzzle by URL hash, e.g. `#level-7`.

## The 12 puzzles

| # | Title | Par | Emitters | Mirrors | Crystals |
| --- | --- | --- | --- | --- | --- |
| 1 | First Light | 1 | 1 | 2 | 1 |
| 2 | Turning Point | 2 | 1 | 3 | 1 |
| 3 | Switchback | 3 | 1 | 4 | 2 |
| 4 | Staircase | 3 | 1 | 5 | 1 |
| 5 | Serpentine | 4 | 1 | 5 | 1 |
| 6 | Twin Beams | 4 | 2 | 5 | 2 |
| 7 | Detour | 4 | 1 | 6 | 2 |
| 8 | Undertow | 5 | 2 | 6 | 2 |
| 9 | The Weave | 4 | 1 | 7 | 3 |
| 10 | Homecoming | 5 | 2 | 7 | 2 |
| 11 | Labyrinth | 5 | 2 | 8 | 2 |
| 12 | Last Light | 5 | 2 | 8 | 2 |

## Project layout

```
src/
  game/
    engine.ts      grid parser, mirror physics, beam tracer
    solver.ts      BFS solver + hint from any legal state
    levels.ts      the 12 validated levels (generated, do not hand-edit)
    progress.ts    star rules + localStorage persistence
  audio/sound.ts   tiny Web Audio synth (no audio files)
  components/Board.tsx   SVG board renderer
  App.tsx          game state, keyboard shortcuts, HUD
  styles.css       deep-navy / amber beam aesthetic
scripts/
  generate-levels.mts    reverse-construction level generator
tests/             engine, solver, level invariants, progress
```

### Regenerating levels

`scripts/generate-levels.mts` reverse-constructs boards: it picks a hidden solved state, places mirrors along traced beams, then adds decoy mirrors and scrambles them, BFS-verifying par, unique solution tightness, active mirrors, and emitter coverage. It needs `tsx` (`npx tsx scripts/generate-levels.mts`). Output is checked by `tests/levels.test.ts`, which asserts every par matches the solver exactly.

## Primus zkTLS — Daily Light

The game is fully playable offline, and a local server-side **Primus zkTLS** bridge adds a **Daily Light** card in the sidebar:

- **Endpoints**: `GET /api/primus/status` (attestor mode/config) and `GET /api/primus/daily` (today's attested puzzle pick).
- **Attestation**: the attestor fetches `https://api.drand.sh/public/latest` over real HTTPS, extracts `round`, `randomness` and `signature` (condition `round != ""`), and derives today's puzzle index with `BigInt("0x" + randomness) % 12`. The chosen attestation is cached per UTC date in `data/daily.json` (best-effort; a cache failure never breaks the response).
- **UI** (`src/components/DailyLightCard.tsx`): shows the puzzle number and date, beacon round, attestor address, signature prefix, signing mode and a verified-by badge. **Play today's puzzle ›** jumps straight to the derived level; the card also notes when it is showing a cached attestation. If the API is unreachable the card explains that the puzzle still works without it.
- **Modes**: local demo attestor by default (no keys); real Primus Network when `PRIMUS_APP_ID` + `PRIMUS_APP_SECRET` are set. `PRIMUS_STRICT=1` disables the local fallback; optional `PRIMUS_ALGO_MODE` (`wasm`/`native`/`auto`), `PRIMUS_TIMEOUT_MS`, `PRIMUS_LOCAL_PRIVATE_KEY`. The UI always states which attestor signed.
- **Server**: `server/primus.ts` (Primus-format core) + `server/api.ts` (handler) + Vite plugin in `vite.config.ts` + `server/serve.ts` for `npm start`.

The puzzles themselves need no backend, accounts, network or API keys; only the optional Daily Light attestation contacts drand.
