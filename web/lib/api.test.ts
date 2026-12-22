import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_RETRY_DELAYS, createSSEParser, getJSON, streamSSE } from "./api";
import type { StreamEvent } from "./types";

function sseResponse(chunks: string[], status = 200): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
  return new Response(body, { status, headers: { "Content-Type": "text/event-stream" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createSSEParser", () => {
  it("reassemble un événement coupé entre deux paquets", () => {
    const events: StreamEvent[] = [];
    const push = createSSEParser((e) => events.push(e));
    push('data: {"type":"tok');
    expect(events).toHaveLength(0);
    push('en","text":"Bon"}\n');
    expect(events).toHaveLength(0);
    push('\ndata: {"type":"token","text":"jour"}\n\ndata: {"type":"done"}\n\n');
    expect(events).toEqual([
      { type: "token", text: "Bon" },
      { type: "token", text: "jour" },
      { type: "done" },
    ]);
  });

  it("accepte les fins de ligne CRLF et ignore les commentaires", () => {
    const events: StreamEvent[] = [];
    const push = createSSEParser((e) => events.push(e));
    push(': ping\r\n\r\ndata: {"type":"done"}\r\n\r\n');
    expect(events).toEqual([{ type: "done" }]);
  });

  it("transforme un JSON invalide en événement d'erreur au lieu de planter", () => {
    const events: StreamEvent[] = [];
    const push = createSSEParser((e) => events.push(e));
    push("data: {pas du json\n\n");
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("error");
  });
});

describe("streamSSE", () => {
  it("appelle onWaking sur 503 puis réussit", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("Starting", { status: 503 }))
      .mockResolvedValueOnce(sseResponse(['data: {"type":"token","text":"ok"}\n\n', 'data: {"type":"done"}\n\n']));
    vi.stubGlobal("fetch", fetchMock);
    const onWaking = vi.fn();
    const events: StreamEvent[] = [];

    await streamSSE("/search/stream", { question: "Qu'est-ce que InfoNCE ?" }, (e) => events.push(e), {
      onWaking,
      retryDelays: [0, 0, 0],
    });

    expect(onWaking).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(events).toEqual([{ type: "token", text: "ok" }, { type: "done" }]);
  });

  it("appelle onOpen une fois la connexion établie, après le réveil", async () => {
    const order: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("", { status: 503 }))
        .mockResolvedValueOnce(sseResponse(['data: {"type":"done"}\n\n'])),
    );
    await streamSSE("/x", {}, (e) => order.push(e.type), {
      onWaking: () => order.push("waking"),
      onOpen: () => order.push("open"),
      retryDelays: [0],
    });
    expect(order).toEqual(["waking", "open", "done"]);
  });

  it("considère une erreur réseau (Space endormi, CORS) comme un réveil", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(sseResponse(['data: {"type":"done"}\n\n']));
    vi.stubGlobal("fetch", fetchMock);
    const onWaking = vi.fn();
    const events: StreamEvent[] = [];
    await streamSSE("/x", {}, (e) => events.push(e), { onWaking, retryDelays: [0] });
    expect(onWaking).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ type: "done" }]);
  });

  it("émet une erreur lisible après épuisement des tentatives", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    const events: StreamEvent[] = [];
    await streamSSE("/x", {}, (e) => events.push(e), { retryDelays: [0, 0] });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "error" });
    expect((events[0] as { message: string }).message).toMatch(/serveur/i);
  });

  it("remonte le détail d'une erreur 4xx sans réessayer", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ detail: "Notion inconnue" }), { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const events: StreamEvent[] = [];
    await streamSSE("/x", {}, (e) => events.push(e), { retryDelays: [0, 0] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(events).toEqual([{ type: "error", message: "Notion inconnue" }]);
  });

  it("signale un flux interrompu sans événement done", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(sseResponse(['data: {"type":"token","text":"a"}\n\n'])));
    const events: StreamEvent[] = [];
    await streamSSE("/x", {}, (e) => events.push(e), { retryDelays: [] });
    expect(events.at(-1)).toMatchObject({ type: "error" });
  });

  it("n'émet rien et ne réessaie pas quand l'utilisateur annule", async () => {
    const ctrl = new AbortController();
    const fetchMock = vi.fn().mockImplementation(() => {
      ctrl.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });
    vi.stubGlobal("fetch", fetchMock);
    const events: StreamEvent[] = [];
    await streamSSE("/x", {}, (e) => events.push(e), { signal: ctrl.signal, retryDelays: [0, 0] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(events).toEqual([]);
  });
});

describe("getJSON", () => {
  it("réessaie sur 503 puis renvoie le JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("", { status: 503 }))
        .mockResolvedValueOnce(new Response(JSON.stringify([{ a: 1 }]), { status: 200 })),
    );
    const onWaking = vi.fn();
    await expect(getJSON<{ a: number }[]>("/papers/recent", { onWaking, retryDelays: [0] })).resolves.toEqual([
      { a: 1 },
    ]);
    expect(onWaking).toHaveBeenCalledTimes(1);
  });
});

describe("DEFAULT_RETRY_DELAYS", () => {
  it("couvre le réveil d'un Space Gradio (modèles et index rechargés : plusieurs minutes)", () => {
    const total = DEFAULT_RETRY_DELAYS.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(4 * 60_000);
    expect(Math.max(...DEFAULT_RETRY_DELAYS)).toBeLessThanOrEqual(60_000);
  });
});
