/**
 * Client for /api/ask/stream (SSE). Emits meta, live tool status, raw Markdown text deltas,
 * deterministic Vedic blocks, done payload, and retryable errors. Supports AbortSignal for stop-streaming.
 */
export type AskSlotBlock = {
  date: string;
  start: string;
  end: string;
  code: string;
  kind: "peak" | "good";
  score: number;
  label: string;
};

export type AskDashaBlock = {
  md: string;
  mdTo: string;
  ad: string;
  adTo: string;
  pd?: string;
  pdTo?: string;
  transitCue?: string;
};

export type AskProofBlock = {
  chartLabel: string;
  chartRole: "self" | "partner" | "child";
  lagna: string;
  moonSign: string;
  nakshatra: string;
  activeDasha: string;
  targetDate: string;
  toolsCalled: string[];
};

export type AskBlocks = {
  slots: AskSlotBlock[];
  dasha: AskDashaBlock | null;
  proof: AskProofBlock;
  followups: string[];
};

export type AskStreamHandlers = {
  onMeta?: (m: Record<string, unknown>) => void;
  onStatus?: (s: { phase: string; tools: string[] }) => void;
  onDelta: (text: string) => void;
  onBlocks?: (b: AskBlocks) => void;
  onDone: (d: Record<string, unknown>) => void;
  onError: (e: { error: string; error_code: string; retryable?: boolean; shown?: boolean; status?: number }) => void;
};

export async function askStream(
  body: Record<string, unknown>,
  h: AskStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/ask/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return;
    h.onError({ error: "Connection lost. Please try again.", error_code: "network_error", retryable: true });
    return;
  }

  const ct = res.headers.get("content-type") ?? "";
  if (!res.ok || !ct.includes("text/event-stream") || !res.body) {
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    h.onError({
      error: String(data.error ?? "Ask failed"),
      error_code: String(data.error_code ?? `http_${res.status}`),
      retryable: res.status >= 500 || res.status === 408,
      status: res.status,
    });
    return;
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let gotDone = false;
  let gotErr = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let sep: number;
      while ((sep = buf.indexOf("\n\n")) !== -1) {
        const block = buf.slice(0, sep);
        buf = buf.slice(sep + 2);
        let event = "message";
        const dataLines: string[] = [];
        for (const line of block.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        const raw = dataLines.join("\n");
        if (!raw) continue;
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          continue;
        }
        if (event === "meta") h.onMeta?.(parsed);
        else if (event === "status") {
          h.onStatus?.({
            phase: String(parsed.phase ?? "analyzing"),
            tools: Array.isArray(parsed.tools) ? parsed.tools.map(String) : [],
          });
        } else if (event === "delta" && typeof parsed.t === "string") {
          h.onDelta(parsed.t);
        } else if (event === "blocks") {
          h.onBlocks?.(parsed as unknown as AskBlocks);
        } else if (event === "done") {
          gotDone = true;
          h.onDone(parsed);
        } else if (event === "error") {
          gotErr = true;
          h.onError({
            error: String(parsed.error ?? "Something went wrong"),
            error_code: String(parsed.error_code ?? "stream_error"),
            retryable: parsed.retryable !== false,
            shown: Boolean(parsed.shown),
          });
        }
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return;
    if (!gotDone && !gotErr) {
      h.onError({ error: "Stream interrupted. Tap retry to continue.", error_code: "stream_interrupted", retryable: true });
    }
    return;
  }

  if (!gotDone && !gotErr && !signal?.aborted) {
    h.onError({ error: "Response ended early. Tap retry to try again.", error_code: "stream_incomplete", retryable: true });
  }
}
