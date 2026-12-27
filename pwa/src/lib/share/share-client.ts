import type { CardPayload, CardSize } from "@/lib/share/card-types";

export type CreatedShare = {
  id: string;
  url: string;
  imageUrl: string;
  ogImageUrl: string;
  caption: string;
};
export type SharedCardRecord = {
  id: string;
  url: string;
  type: string;
  locale: string;
  title: string;
  createdAt: string;
  revokedAt: string | null;
  expiresAt?: string;
};
type Draft = Omit<CardPayload, "v"> & { includeName?: boolean };

async function checked(res: Response) {
  if (res.ok) return res;
  const json = await res.json().catch(() => ({})) as { error?: string };
  const error = new Error(json.error ?? `share_${res.status}`) as Error & { status: number };
  error.status = res.status;
  throw error;
}

/** Only call after explicit approval to create a public snapshot. */
export async function createShareCard(payload: Draft): Promise<CreatedShare> {
  const res = await checked(await fetch("/api/share", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, publicConsent: true }),
  }));
  return res.json();
}

/** Preview is private, stateless and never creates a share record. */
export async function previewShareCard(payload: Draft, size: CardSize, signal?: AbortSignal): Promise<File> {
  const res = await checked(await fetch("/api/share/preview", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, size }), signal, cache: "no-store",
  }));
  if (!res.headers.get("content-type")?.includes("image/png")) throw new Error("Invalid preview image");
  return new File([await res.blob()], `muhurta-${payload.source ?? payload.type}-${size}.png`, { type: "image/png" });
}

export async function listShareCards(offset = 0): Promise<{ cards: SharedCardRecord[]; nextOffset: number | null }> {
  const res = await checked(await fetch(`/api/share?offset=${offset}`, { cache: "no-store" }));
  return res.json();
}

export async function revokeShareCard(id: string): Promise<void> {
  const res = await checked(await fetch("/api/share", {
    method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
  }));
  if (!(await res.json()).ok) throw new Error("Revocation not confirmed");
}

export function cardImageUrl(id: string, size: CardSize): string {
  return `/api/card/${id}?size=${size}`;
}

export async function cardFile(id: string, size: CardSize, type: string): Promise<File> {
  const res = await checked(await fetch(cardImageUrl(id, size), { cache: "no-store" }));
  return new File([await res.blob()], `muhurta-${type}-${size}.png`, { type: "image/png" });
}

export function canShareFiles(file: File): boolean {
  try {
    return typeof navigator !== "undefined" && !!navigator.share && !!navigator.canShare && navigator.canShare({ files: [file] });
  } catch { return false; }
}

export function whatsappHref(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Share targets vary; cancellation is not a successful share or a clipboard request. */
export async function shareLink(text: string, url: string): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  if (navigator.share) {
    try { await navigator.share({ title: "Muhūrta", text, url }); }
    catch (e) { if ((e as Error).name !== "AbortError") throw e; return false; }
    return true;
  }
  if (!navigator.clipboard) throw new Error("Clipboard unavailable");
  await navigator.clipboard.writeText(`${text} ${url}`);
  return true;
}
