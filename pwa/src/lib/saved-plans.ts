export type SavedPlan = {
  id: string;
  purposeType: string;
  purposeLabel: string;
  eventDate: string;
  cityLabel: string;
  windowStart?: string;
  windowEnd?: string;
  method?: string;
  createdAt: string;
};

const KEY = "muh_saved_plans_v1";

function readAll(): SavedPlan[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedPlan[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(plans: SavedPlan[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(plans));
}

export function listSavedPlans(): SavedPlan[] {
  return readAll().sort((a, b) => b.eventDate.localeCompare(a.eventDate));
}

/** Server copy (saved_events) powers the day-before reminder; local storage stays the source for the list. */
function syncServer(action: "saved_event_save" | "saved_event_delete", body: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  void fetch("/api/engine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...body }),
  }).catch(() => {});
}

export function savePlan(plan: Omit<SavedPlan, "id" | "createdAt">): SavedPlan {
  const existing = readAll().find((p) => p.purposeType && p.purposeType === plan.purposeType && p.eventDate === plan.eventDate);
  if (existing) return existing;
  const row: SavedPlan = {
    ...plan,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  writeAll([row, ...readAll()]);
  syncServer("saved_event_save", {
    client_id: row.id,
    title: row.purposeLabel,
    event_date: row.eventDate,
    purpose: row.purposeType,
    window_start: row.windowStart,
    window_end: row.windowEnd,
  });
  return row;
}

export function deleteSavedPlan(id: string) {
  writeAll(readAll().filter((p) => p.id !== id));
  syncServer("saved_event_delete", { client_id: id });
}

type ServerItem = { id: string; title: string; event_date: string; purpose: string | null; window_start: string | null; window_end: string | null; client_id: string | null; created_at?: string };

/**
 * Plans live on the server (saved_events), so they follow the user across phones and power the
 * week-ahead and day-before reminders. Local copies not yet on the server are uploaded once;
 * server items missing locally are added. Returns the merged list.
 */
export async function syncSavedPlans(): Promise<SavedPlan[]> {
  if (typeof window === "undefined") return [];
  try {
    const res = await fetch("/api/engine", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "saved_event_list" }) });
    if (!res.ok) return listSavedPlans();
    const json = (await res.json()) as { items?: ServerItem[] };
    const items = json.items ?? [];
    const local = readAll();
    const byId = new Set(local.map((p) => p.id));
    const onServer = new Set(items.map((i) => i.client_id).filter(Boolean) as string[]);
    const today = new Date().toISOString().slice(0, 10);
    for (const p of local) {
      if (!onServer.has(p.id) && p.eventDate >= today) {
        syncServer("saved_event_save", { client_id: p.id, title: p.purposeLabel, event_date: p.eventDate, purpose: p.purposeType, window_start: p.windowStart, window_end: p.windowEnd });
      }
    }
    const added: SavedPlan[] = items
      .filter((i) => !byId.has(i.client_id ?? i.id))
      .map((i) => ({
        id: i.client_id ?? i.id,
        purposeType: i.purpose ?? "",
        purposeLabel: i.title,
        eventDate: i.event_date,
        cityLabel: "",
        windowStart: i.window_start ?? undefined,
        windowEnd: i.window_end ?? undefined,
        createdAt: i.created_at ?? new Date().toISOString(),
      }));
    if (added.length) writeAll([...added, ...local]);
    return listSavedPlans();
  } catch {
    return listSavedPlans();
  }
}
