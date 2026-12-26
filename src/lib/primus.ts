/** Client-side access to Refract's Primus zkTLS API.
 *
 * All attestation creation and verification happens server-side; the browser
 * fetches the already-verified result and uses the derived puzzle index to
 * jump straight into today's puzzle.
 */

export interface PrimusStatus {
  scope: string;
  networkConfigured: boolean;
  strict: boolean;
  algoMode: "auto" | "native" | "wasm";
  localAttestorAddress: string;
  padoAddress: string;
  padoTestAddress: string;
  fallbackReason: string | null;
}

export interface DailyLight {
  ok: boolean;
  date: string;
  puzzleIndex: number;
  round: string | null;
  randomness: string | null;
  signature: string | null;
  attestation: unknown;
  verification: { valid?: boolean };
  mode: "primus-network" | "local";
  modeLabel: string;
  attestorAddress: string;
  fallbackReason: string | null;
  cached: string;
}

async function requestJson(pathname: string): Promise<unknown> {
  const response = await fetch(pathname, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Primus API ${pathname} returned HTTP ${response.status}${text ? ": " + text : ""}`);
  }
  return response.json();
}

export async function fetchPrimusStatus(): Promise<PrimusStatus> {
  return (await requestJson("/api/primus/status")) as PrimusStatus;
}

export async function fetchDailyLight(): Promise<DailyLight> {
  return (await requestJson("/api/primus/daily")) as DailyLight;
}

