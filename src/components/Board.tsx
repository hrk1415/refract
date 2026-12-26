import type { CSSProperties } from "react";
import {
  beamPolylines,
  type Level,
  type MirrorOrientation,
  type TraceResult,
} from "../game/engine";

interface BoardProps {
  level: Level;
  states: MirrorOrientation[];
  result: TraceResult;
  onFlip: (mirrorIndex: number) => void;
  locked: boolean;
  hintMirror: number | null;
}

export function Board({ level, states, result, onFlip, locked, hintMirror }: BoardProps) {
  const { rows, cols } = level;
  const polylines = beamPolylines(result);
  const pad = 0.38;

  const cells = level.cells.flat();

  return (
    <div className={`board-shell${result.won ? " is-won" : ""}${locked ? " is-locked" : ""}`}>
      <svg
        className="board-svg"
        viewBox={`${-pad} ${-pad} ${cols + pad * 2} ${rows + pad * 2}`}
        role="group"
        aria-label={`${level.title} puzzle board: ${cols} columns by ${rows} rows. ${result.litCount} of ${result.targetCount} crystals lit.`}
      >
        <defs>
          <linearGradient id="mirrorSheen" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#6cc9f5" />
            <stop offset="0.5" stopColor="#e4f4ff" />
            <stop offset="1" stopColor="#ffe29a" />
          </linearGradient>
          <linearGradient id="emitterGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff5cf" />
            <stop offset="0.55" stopColor="#ffd166" />
            <stop offset="1" stopColor="#ff9b42" />
          </linearGradient>
          <radialGradient id="crystalHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#ffd166" stopOpacity="0.6" />
            <stop offset="0.45" stopColor="#ff8c42" stopOpacity="0.24" />
            <stop offset="1" stopColor="#ff8c42" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="crystalLit" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fffbe8" />
            <stop offset="0.45" stopColor="#ffd166" />
            <stop offset="1" stopColor="#ff7b54" />
          </linearGradient>
          <filter id="beamGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="0.055" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="beamHaze" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="0.14" />
          </filter>
          <filter id="gemGlow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="0.07" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <pattern
            id="wallHatch"
            width="0.18"
            height="0.18"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="0.18" height="0.18" fill="#182444" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="0.18"
              stroke="rgba(160,185,235,0.14)"
              strokeWidth="0.035"
            />
          </pattern>
        </defs>

        {/* Board frame */}
        <rect
          className="board-backdrop"
          x={-0.24}
          y={-0.24}
          width={cols + 0.48}
          height={rows + 0.48}
          rx={0.36}
        />
        <rect
          className="board-inset"
          x={-0.1}
          y={-0.1}
          width={cols + 0.2}
          height={rows + 0.2}
          rx={0.26}
        />

        {/* Recessed floor tiles */}
        <g aria-hidden="true">
          {cells
            .filter((cell) => cell.kind !== "wall")
            .map((cell) => (
              <rect
                key={`tile-${cell.r}-${cell.c}`}
                className="tile"
                x={cell.c + 0.04}
                y={cell.r + 0.04}
                width={0.92}
                height={0.92}
                rx={0.12}
              />
            ))}
        </g>

        {/* Light beams */}
        <g className="beams" aria-hidden="true">
          {polylines.map((points, i) => (
            <g key={`beam-${i}`} className="beam">
              <polyline points={points} className="beam-haze" />
              <polyline points={points} className="beam-glow" />
              <polyline points={points} className="beam-core" />
              <polyline points={points} className="beam-flow" />
            </g>
          ))}
        </g>

        {/* Walls sit above the beams they stop */}
        <g aria-hidden="true">
          {cells
            .filter((cell) => cell.kind === "wall")
            .map((cell) => (
              <g key={`wall-${cell.r}-${cell.c}`}>
                <rect
                  className="wall-tile"
                  x={cell.c + 0.04}
                  y={cell.r + 0.04}
                  width={0.92}
                  height={0.92}
                  rx={0.12}
                />
                <circle className="wall-rivet" cx={cell.c + 0.17} cy={cell.r + 0.17} r={0.028} />
                <circle className="wall-rivet" cx={cell.c + 0.83} cy={cell.r + 0.17} r={0.028} />
                <circle className="wall-rivet" cx={cell.c + 0.17} cy={cell.r + 0.83} r={0.028} />
                <circle className="wall-rivet" cx={cell.c + 0.83} cy={cell.r + 0.83} r={0.028} />
              </g>
            ))}
        </g>

        {/* Crystals */}
        <g aria-hidden="true">
          {level.targets.map((target, i) => {
            const lit = result.litTargets[i] === true;
            return (
              <g
                key={`crystal-${i}`}
                className={`crystal${lit ? " lit" : ""}`}
                transform={`translate(${target.c + 0.5} ${target.r + 0.5})`}
              >
                {lit && <circle r={0.46} fill="url(#crystalHalo)" className="crystal-halo" />}
                {lit && <circle r={0.34} className="crystal-ring" />}
                <path
                  className="crystal-body"
                  d="M 0 -0.29 L 0.215 0 L 0 0.29 L -0.215 0 Z"
                />
                <path className="crystal-facet" d="M 0 -0.29 L 0 0.29 M -0.215 0 L 0.215 0" />
                {lit && (
                  <g className="crystal-sparkles">
                    <path d="M -0.36 -0.3 l 0.045 0.11 l 0.11 0.045 l -0.11 0.045 l -0.045 0.11 l -0.045 -0.11 l -0.11 -0.045 l 0.11 -0.045 z" />
                    <path d="M 0.34 0.3 l 0.03 0.075 l 0.075 0.03 l -0.075 0.03 l -0.03 0.075 l -0.03 -0.075 l -0.075 -0.03 l 0.075 -0.03 z" />
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Mirrors (interactive) */}
        <g>
          {level.mirrors.map((mirror, i) => {
            const state = states[i] ?? mirror.initial;
            const cx = mirror.c + 0.5;
            const cy = mirror.r + 0.5;
            const rot = state === "/" ? 0 : 90;
            const isHint = hintMirror === i;
            const glyphStyle: CSSProperties = {
              transformOrigin: `${cx}px ${cy}px`,
              transform: `rotate(${rot}deg)`,
            };
            return (
              <g
                key={`mirror-${i}`}
                className={`mirror-cell${locked ? " locked" : ""}${isHint ? " hint" : ""}`}
                data-testid={`mirror-${i}`}
                role="button"
                tabIndex={locked ? -1 : 0}
                aria-disabled={locked || undefined}
                aria-label={`Mirror at row ${mirror.r + 1}, column ${mirror.c + 1}, ${
                  state === "/" ? "slash" : "backslash"
                }. ${locked ? "Board locked." : "Activate to turn it."}`}
                onClick={() => {
                  if (!locked) onFlip(i);
                }}
                onKeyDown={(event) => {
                  if (!locked && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault();
                    onFlip(i);
                  }
                }}
              >
                <rect
                  className="mirror-hit"
                  x={mirror.c}
                  y={mirror.r}
                  width={1}
                  height={1}
                  fill="transparent"
                />
                <rect
                  className="mirror-pad"
                  x={cx - 0.43}
                  y={cy - 0.43}
                  width={0.86}
                  height={0.86}
                  rx={0.14}
                />
                <rect
                  className="mirror-ring"
                  x={cx - 0.44}
                  y={cy - 0.44}
                  width={0.88}
                  height={0.88}
                  rx={0.15}
                />
                {isHint && (
                  <rect
                    className="mirror-hint-ring"
                    x={mirror.c + 0.02}
                    y={mirror.r + 0.02}
                    width={0.96}
                    height={0.96}
                    rx={0.16}
                  />
                )}
                <g className="mirror-glyph" style={glyphStyle}>
                  <line
                    x1={cx - 0.28}
                    y1={cy + 0.28}
                    x2={cx + 0.28}
                    y2={cy - 0.28}
                    className="mirror-shadow"
                  />
                  <line
                    x1={cx - 0.27}
                    y1={cy + 0.27}
                    x2={cx + 0.27}
                    y2={cy - 0.27}
                    className="mirror-glass"
                  />
                  <line
                    x1={cx - 0.19}
                    y1={cy + 0.19}
                    x2={cx + 0.05}
                    y2={cy - 0.05}
                    className="mirror-shine"
                  />
                </g>
                <circle className="mirror-pin" cx={cx} cy={cy} r={0.06} />
              </g>
            );
          })}
        </g>

        {/* Emitters */}
        <g aria-hidden="true">
          {level.emitters.map((emitter, i) => {
            const cx = emitter.c + 0.5;
            const cy = emitter.r + 0.5;
            const angle = (Math.atan2(emitter.dr, emitter.dc) * 180) / Math.PI;
            return (
              <g
                key={`emitter-${i}`}
                className="emitter"
                transform={`translate(${cx} ${cy})`}
              >
                <circle r={0.315} className="emitter-bezel" />
                <circle r={0.235} className="emitter-well" />
                <g transform={`rotate(${angle})`}>
                  <path
                    className="emitter-lens"
                    d="M -0.07 -0.135 L 0.24 0 L -0.07 0.135 Z"
                  />
                  <circle className="emitter-spark" cx={0.255} cy={0} r={0.045} />
                </g>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
