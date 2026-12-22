// Client du backend FastAPI : SSE en streaming + JSON, avec gestion du
// « serveur qui se réveille » (HF Spaces s'endort après inactivité).

import type { StreamEvent } from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");

/** ~5 min cumulées : au réveil, le Space recharge modèles et index avant de répondre. */
export const DEFAULT_RETRY_DELAYS = [4000, 10000, 20000, 30000, 45000, 60000, 60000, 60000];

export const WAKING_FAILED_MESSAGE =
  "Le serveur de recherche ne répond pas (il est peut-être en cours de redémarrage). Réessaie dans quelques minutes.";

export interface RequestOptions {
  signal?: AbortSignal;
  /** Appelé avant chaque nouvelle tentative (1, 2, …). */
  onWaking?: (attempt: number) => void;
  /** Appelé quand le serveur a accepté la requête (flux ouvert). */
  onOpen?: () => void;
  /** Délais (ms) entre tentatives ; sa longueur = nombre de nouvelles tentatives. */
  retryDelays?: number[];
}

/** Statuts qui signalent un serveur en démarrage ou indisponible temporairement. */
const WAKING_STATUS = new Set([502, 503, 504]);

class WakingError extends Error {}

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

async function errorDetail(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) return "Requête invalide.";
  } catch {
    /* corps non JSON */
  }
  return `Erreur du serveur (${res.status}).`;
}

/**
 * fetch avec nouvelles tentatives sur 502/503/504 et erreurs réseau (un Space
 * endormi renvoie une page sans en-têtes CORS : le navigateur lève TypeError).
 */
async function fetchWithWake(url: string, init: RequestInit, opts: RequestOptions): Promise<Response> {
  const delays = opts.retryDelays ?? DEFAULT_RETRY_DELAYS;
  for (let attempt = 0; ; attempt++) {
    let res: Response | null = null;
    try {
      res = await fetch(url, { ...init, signal: opts.signal });
    } catch (e) {
      if (isAbort(e) || opts.signal?.aborted) throw e;
    }
    if (res && !WAKING_STATUS.has(res.status)) return res;
    if (attempt >= delays.length) throw new WakingError(WAKING_FAILED_MESSAGE);
    opts.onWaking?.(attempt + 1);
    await sleep(delays[attempt], opts.signal);
  }
}

/**
 * Parseur SSE incrémental : accepte des morceaux arbitraires (événements coupés
 * entre deux paquets, CRLF) et n'émet que des événements complets.
 */
export function createSSEParser(onEvent: (e: StreamEvent) => void): (chunk: string) => void {
  let buffer = "";
  return (chunk: string) => {
    buffer += chunk.replace(/\r\n?/g, "\n");
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const data = block
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).replace(/^ /, ""))
        .join("\n");
      if (!data) continue;
      try {
        onEvent(JSON.parse(data) as StreamEvent);
      } catch {
        onEvent({ type: "error", message: "Réponse du serveur illisible." });
      }
    }
  };
}

/**
 * POST `body` vers `path` et diffuse les événements SSE à `onEvent`.
 * Ne lève jamais (sauf annulation silencieuse) : toute erreur devient un
 * événement `{type: "error"}` ; un flux coupé sans `done` aussi.
 */
export async function streamSSE(
  path: string,
  body: unknown,
  onEvent: (e: StreamEvent) => void,
  opts: RequestOptions = {},
): Promise<void> {
  let finished = false;
  const emit = (e: StreamEvent) => {
    if (e.type === "done" || e.type === "error") finished = true;
    onEvent(e);
  };
  try {
    const res = await fetchWithWake(
      `${API_URL}${path}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify(body),
      },
      opts,
    );
    if (!res.ok) {
      emit({ type: "error", message: await errorDetail(res) });
      return;
    }
    if (!res.body) {
      emit({ type: "error", message: "Réponse vide du serveur." });
      return;
    }
    opts.onOpen?.();
    const parse = createSSEParser(emit);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parse(value);
    }
    parse("\n\n");
    if (!finished) emit({ type: "error", message: "La réponse a été interrompue. Réessaie." });
  } catch (e) {
    if (isAbort(e) || opts.signal?.aborted) return;
    emit({ type: "error", message: e instanceof WakingError ? e.message : "Connexion au serveur perdue." });
  }
}

/** GET JSON avec gestion du réveil ; lève une Error au message lisible. */
export async function getJSON<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await fetchWithWake(`${API_URL}${path}`, { headers: { Accept: "application/json" } }, opts);
  if (!res.ok) throw new Error(await errorDetail(res));
  return (await res.json()) as T;
}

/** POST JSON avec gestion du réveil ; lève une Error au message lisible. */
export async function postJSON<T>(path: string, body: unknown, opts: RequestOptions = {}): Promise<T> {
  const res = await fetchWithWake(
    `${API_URL}${path}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    opts,
  );
  if (!res.ok) throw new Error(await errorDetail(res));
  return (await res.json()) as T;
}
