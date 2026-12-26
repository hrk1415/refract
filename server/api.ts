/** Pure Node.js HTTP handler for Refract Primus zkTLS API. Mounted on `/api`.
 *
 * Endpoints:
 *   GET /api/primus/status        -> attestor mode & configuration
 *   GET /api/primus/daily         -> today Daily Light puzzle attestation
 *
 * The attestation itself is created and verified server-side; the browser only
 * displays the result and uses the derived puzzle index to jump into the game.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { createPrimusServiceFromEnv, PrimusService, type AttestOutcome } from "./primus";
import { buildOnchainCalldata } from "./onchain";

export const PUZZLE_COUNT = 12;

export function dailyPuzzleIndex(randomnessHex: string): number {
  const hex = String(randomnessHex).replace(/^0x/, "");
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length === 0) return 0;
  return Number(BigInt(`0x${hex}`) % BigInt(PUZZLE_COUNT));
}

export interface DailyCache {
  date: string;
  puzzleIndex: number;
  round: string | null;
  randomness: string | null;
  signature: string | null;
  attestation: unknown;
  verification: unknown;
  mode: "primus-network" | "local";
  modeLabel: string;
  attestorAddress: string;
  fallbackReason: string | null;
  createdAt: string;
}

export interface PrimusApiHandlerOptions {
  primus?: PrimusService;
  drandUrl?: string;
  cacheFile?: string;
  now?: () => number;
}

export interface PrimusApiHandler {
  (req: IncomingMessage, res: ServerResponse): Promise<void>;
  close(): Promise<void>;
}

export function createPrimusApiHandler(options: PrimusApiHandlerOptions = {}): PrimusApiHandler {
  const primus = options.primus ?? createPrimusServiceFromEnv("refract");
  const drandUrl = options.drandUrl ?? "https://api.drand.sh/public/latest";
  const cacheFile = options.cacheFile ?? path.join(process.cwd(), "data", "daily.json");
  const now = options.now ?? (() => Date.now());

  function utcDateStamp(): string {
    return new Date(now()).toISOString().slice(0, 10);
  }

  function loadCache(): DailyCache | null {
    try {
      if (!existsSync(cacheFile)) return null;
      const parsed: unknown = JSON.parse(readFileSync(cacheFile, "utf8"));
      if (parsed && typeof parsed === "object" && "date" in parsed) return parsed as DailyCache;
      return null;
    } catch {
      return null;
    }
  }

  function saveCache(entry: DailyCache): void {
    try {
      mkdirSync(path.dirname(cacheFile), { recursive: true });
      writeFileSync(cacheFile, JSON.stringify(entry, null, 2), "utf8");
    } catch {
      // Cache is a performance optimisation; never fail the request because of it.
    }
  }

  async function buildDaily(): Promise<DailyCache> {
    const date = utcDateStamp();
    const cached = loadCache();
    if (cached && cached.date === date) return cached;

    const recipient = "0x00000000000000000000000000000000000000aa";
    const outcome: AttestOutcome = await primus.attest({
      request: { url: drandUrl, method: "GET", headers: { accept: "application/json" } },
      resolves: [
        { keyName: "round", parseType: "json", parsePath: "$.round" },
        { keyName: "randomness", parseType: "json", parsePath: "$.randomness" },
        { keyName: "signature", parseType: "json", parsePath: "$.signature" },
      ],
      conditions: [[{ field: "round", op: "!=", value: "" }]],
      recipient,
      additionParams: { app: "refract", purpose: "daily-puzzle" },
    });

    const data = (() => {
      try {
        return JSON.parse(String(outcome.attestation.data ?? "{}"));
      } catch {
        return {};
      }
    })();
    const round = data.round ?? null;
    const randomness = data.randomness ?? null;
    const signature = data.signature ?? null;
    const puzzleIndex = randomness != null ? dailyPuzzleIndex(String(randomness)) : 0;

    const entry: DailyCache = {
      date,
      puzzleIndex,
      round: round != null && String(round) !== "" ? String(round) : null,
      randomness: typeof randomness === "string" ? randomness : null,
      signature: typeof signature === "string" ? signature : null,
      attestation: outcome.attestation,
      verification: outcome.verification,
      mode: outcome.mode,
      modeLabel: outcome.modeLabel,
      attestorAddress: outcome.attestorAddress,
      fallbackReason: outcome.fallbackReason,
      createdAt: new Date(now()).toISOString(),
    };
    saveCache(entry);
    return entry;
  }

  function sendJson(res: ServerResponse, status: number, body: unknown): void {
    const payload = JSON.stringify(body);
    res.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "content-length": String(Buffer.byteLength(payload, "utf8")),
      "cache-control": "no-store",
    });
    res.end(payload);
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = req.url ?? "";
    const pathname = url.split("?", 1)[0];

    if (pathname === "/api/primus/status") {
      if (req.method !== "GET") {
        sendJson(res, 405, { error: { code: "method_not_allowed", message: "Use GET." } });
        return;
      }
      sendJson(res, 200, primus.status());
      return;
    }

    if (pathname === "/api/primus/daily") {
      if (req.method !== "GET") {
        sendJson(res, 405, { error: { code: "method_not_allowed", message: "Use GET." } });
        return;
      }
      try {
        const daily = await buildDaily();
        sendJson(res, 200, {
          ok: true,
          date: daily.date,
          puzzleIndex: daily.puzzleIndex,
          round: daily.round,
          randomness: daily.randomness,
          signature: daily.signature,
          attestation: daily.attestation,
          verification: daily.verification,
          mode: daily.mode,
          modeLabel: daily.modeLabel,
          attestorAddress: daily.attestorAddress,
          fallbackReason: daily.fallbackReason,
          cached: daily.createdAt,
        });
      } catch (error) {
        sendJson(res, 502, {
          error: {
            code: "attestation_failed",
            message: error instanceof Error ? error.message : "The daily puzzle attestation could not be created.",
          },
        });
      }
      return;
    }

    if (pathname === "/api/primus/daily-calldata") {
      if (req.method !== "GET") {
        sendJson(res, 405, { error: { code: "method_not_allowed", message: "Use GET." } });
        return;
      }
      try {
        const daily = await buildDaily();
        const onchain = buildOnchainCalldata(
          daily.attestation as AttestOutcome["attestation"],
          "RefractDailyClaim",
          "contracts/RefractDailyClaim.sol",
        );
        sendJson(res, 200, { ok: true, date: daily.date, puzzleIndex: daily.puzzleIndex, onchain });
      } catch (error) {
        sendJson(res, 502, {
          error: {
            code: "attestation_failed",
            message: error instanceof Error ? error.message : "Could not encode daily claim calldata.",
          },
        });
      }
      return;
    }

    sendJson(res, 404, { error: { code: "not_found", message: "Unknown Primus API endpoint." } });
  }

  return Object.assign(handle, {
    close: async () => {
      await primus.close();
    },
  });
}

export function createPrimusServer(options: PrimusApiHandlerOptions = {}): ReturnType<typeof createServer> {
  const handle = createPrimusApiHandler(options);
  return createServer((req, res) => {
    void handle(req, res).catch(() => {
      if (!res.writableEnded) {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { code: "internal_error", message: "Internal server error." } }));
      }
    });
  });
}

