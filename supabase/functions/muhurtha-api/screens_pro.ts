/**
 * MUH-16 screens pro1 (t184u): Today, Calendar and Bond on the shared Life-map engine. On for every user (features.ts SCREENS_PRO); never for a child chart.
 * Code applies every rule (natal promise per area, which areas the current main/sub-phase switches on, tara bala from the
 * birth star, chandra bala from the natal Moon, Moon's transit area) and ranks the top factors; luna only phrases in a friend
 * voice. Stored as new keys content.v7.today_pro / calendar_pro / bond_pro, so the current screens are untouched when absent.
 * Rollback: action v7_screens_pro_remove. No post-filtering.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReadingLocale } from "./reading_v2.ts";
import { type Chart, TARA, taraOf } from "./vedic_core.ts";
export { TARA, taraOf };
import { buildGuide, chartForReading } from "./life_guide.ts";
import { voice } from "./plain_voice.ts";
import { call, type Ctx } from "./v7.ts";
import { moonSiderealLongitudeDeg } from "./ephemeris.ts";
import { starName } from "./engine_copy.ts";
import { TARA_MEANING } from "./meanings.ts";
import { featureOn } from "./features.ts";
import { spineText } from "./spine.ts";

export const SCREENS_PRO_VERSION = "pro1";
const NAK = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"];
const TARA_GOOD = new Set(["Sampat", "Kshema", "Sadhana", "Mitra", "Parama Mitra"]);
const CHANDRA_GOOD = new Set([1, 3, 6, 7, 10, 11]);
const AREA_EN = ["Self", "Family and savings", "Courage and siblings", "Home and mother", "Children and study", "Daily work and health", "Partner", "Sudden changes", "Luck and teachers", "Career", "Income and friends", "Rest and far places"];
const O = (p: Record<string, unknown>) => ({ type: "object", properties: p, required: Object.keys(p), additionalProperties: false });
const S = { type: "string" };
const A = (i: unknown, n?: number) => ({ type: "array", items: i, ...(n ? { minItems: n, maxItems: n } : {}) });

/** Tara bala: count from the birth star to the day's star, in nines. */

/** Code-only day table from the 1st of this month, n days. No scores shown; each factor is named. */
export function proDays(c: Chart, from: string, n: number, onNow: Set<number>) {
  const out = [];
  const d0 = new Date(`${from}T00:30:00Z`); // 06:00 IST
  for (let i = 0; i < n; i++) {
    const d = new Date(d0.getTime() + i * 86_400_000);
    const lon = moonSiderealLongitudeDeg(d), s = Math.floor(lon / 30), nk = Math.floor(lon / (360 / 27));
    const tara = taraOf(c.moonNak, nk), fromMoon = ((s - c.moonSign + 12) % 12) + 1, h = ((s - c.lagna + 12) % 12) + 1;
    const tg = TARA_GOOD.has(tara), cg = CHANDRA_GOOD.has(fromMoon);
    out.push({ date: d.toISOString().slice(0, 10), star: NAK[nk], tara, tara_good: tg, from_moon: fromMoon, chandra_good: cg, h, on: onNow.has(h), best: tg && cg, low: !tg && !cg });
  }
  return out;
}

function sys(L: ReadingLocale) {
  const V = L === "te" ? "te" : L === "hi" ? "hi" : "en";
  return [
    "Write personal Jyotisha guidance in JSON, like a warm, direct family astrologer speaking across a table. Ground each observation in the supplied chart meanings and the current period. No invented people, events, diagnoses, financial advice or guarantees.",
    "Follow the Name → Mean → Care point → One act rhythm naturally. Mix crisp short beats with 16-to-24-word flowing sentences. Each item must add a distinct, recognizable everyday scene.",
    "SAY IT STRAIGHT: NEVER hedge with 'may', 'might', 'could', 'tends to', 'perhaps', 'probably' or 'likely' (and in Telugu NEVER use ఉండొచ్చు / రావచ్చు / అవ్వొచ్చు / కావచ్చు). NEVER use meta engine-speak such as 'not especially foregrounded', 'not especially highlighted', 'underlying capacity', 'no notable activation', 'background emphasis', or 'this area is quiet now'. When an area sits in the background, describe what that quieter stretch actually feels like in daily life and what small grounded action keeps it strong.",
    "Avoid scores and house numbers. You may naturally name the driving planet once when it anchors the insight, immediately glossed in plain daily life.",
    voice(V),
  ].join("\n");
}

export function buildScreensPro(c: Chart, nowMs: number) {
  const g = buildGuide(c, nowMs);
  const md = g.mds.find((m) => m.tense === "current")!, ad = md.ads.find((a) => a.tense === "current")!;
  const onNow = new Map(ad.areas.map((x) => [x.h, x.outcome]));
  const bgNow = new Map(md.areas.map((x) => [x.h, x.outcome]));
  const today = new Date(nowMs + 5.5 * 3600_000).toISOString().slice(0, 10);
  const days = proDays(c, today.slice(0, 8) + "01", 120, new Set(onNow.keys()));
  const areas = g.life_areas.map((la) => {
    const h = la.h, st = onNow.get(h) ? `switched on now by the sub-phase, it ${onNow.get(h)}` : bgNow.get(h) ? `in the background of the main phase, it ${bgNow.get(h)}` : "quiet in the current periods";
    return { h, title: la.title, strength: la.strength, promise: la.promise, now: st, on: onNow.get(h) ?? null, next: la.windows.filter((w) => w.e > nowMs && w.s < nowMs + 15 * 365.25 * 86400_000).slice(0, 2).map((w) => ({ s: w.s, e: w.e, outcome: w.outcome, md: w.md, ad: w.ad })) };
  });
  return { g, md, ad, days, areas, today };
}

export function screensRequests(x: ReturnType<typeof buildScreensPro>, L: ReadingLocale, bondShown = "") {
  const S0 = sys(L), tail = spineText(x.g.spine);
  const months = [...new Set(x.days.map((d) => d.date.slice(0, 7)))];
  const reqs = [
    // Today is split into two halves of six areas: shorter outputs keep the Telugu script steady (prompt structure only, no output filtering)
    ...[[1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12]].map((hs, k) => ({ name: k ? "today_b" : "today_a", user: `TODAY LIBRARY. The app shows one card on each day, picked by code from the area the Moon passes through that day. For EACH area below write THREE contrasting readings. Variant 0 is what catches their attention, variant 1 is a tradeoff, variant 2 is a small opportunity they could overlook. Give each a short specific title, a vivid 2-to-4-sentence paragraph connecting a real everyday situation to this area and period (zero hedging, zero meta engine-speak), and a distinct, concrete tip starting with a verb. No dates or claims about actual events.\nCURRENT PERIODS (you may name the driving planet once naturally in plain everyday context when helpful): main period ${x.md.planet}, current stretch ${x.ad.planet}.\nAREAS:\n${x.areas.filter((a) => hs.includes(a.h)).map((a) => `- h${a.h} ${a.title}: birth-chart promise ${a.strength}, "${a.promise}"; ${a.now}`).join("\n")}${tail}`,
      schema: O({ cards: A(O({ h: { type: "integer", enum: hs }, variant: { type: "integer", enum: [0, 1, 2] }, title: S, text: S, tip: S }), 18) }) })),
    { name: "calendar", user: `MONTH GISTS. For each month write gist: 2 to 3 natural, specific sentences on what the month feels like and what to prioritize, grounded in the best days and the areas active now (no dates in the text; the app shows the table; no hedging or meta filler).\nSWITCHED ON NOW: ${x.areas.filter((a) => a.on).map((a) => `${a.title} (${a.on})`).join("; ")}.\n${months.map((m) => { const ds = x.days.filter((d) => d.date.startsWith(m)); const best = ds.filter((d) => d.best); return `- ${m}: ${best.length} days with both a good star (tara bala) and a good Moon position (chandra bala); best days fall in areas: ${[...new Set(best.map((d) => AREA_EN[d.h - 1]))].slice(0, 4).join(", ")}; ${ds.filter((d) => d.best && d.on).length} of them land in a switched-on area.`; }).join("\n")}${tail}`,
      schema: O({ months: A(O({ key: { type: "string", enum: months }, gist: S }), months.length) }) },
    { name: "bond", user: `BOND AREAS (this person's own chart only; there is no partner chart, so never describe what the partner is like). The screen already shows these points about how they love, so do not repeat any of them:\n${bondShown || "(none)"}\nTASK: Write one rows[].line per area (2 to 4 warm, direct sentences). Show directly how the supplied period shapes an everyday interaction right now — zero 'may/might/could' hedging and zero 'this area is quiet now' filler — and include a concrete line the reader can actually say to keep closeness clear. Let the app give dates. No years, forecasts of events or restatement of the main bond reading.\nAREAS:\n${x.areas.filter((a) => [7, 5, 4].includes(a.h)).map((a) => `- h${a.h} ${a.title}: birth-chart promise ${a.strength}, "${a.promise}"; ${a.now}; coming periods: ${a.next.map((w) => `${new Date(w.s).getUTCFullYear()}–${new Date(w.e).getUTCFullYear()} ${w.outcome}`).join(", ") || "none in the next fifteen years"}`).join("\n")}${tail}`,
      schema: O({ rows: A(O({ h: { type: "integer", enum: [4, 5, 7] }, line: S }), 3) }) },
  ];
  return reqs.map((q) => ({ ...q, system: S0 }));
}

const iso = (t: number) => new Date(t).toISOString();
function assemble(x: ReturnType<typeof buildScreensPro>, L: ReadingLocale, outs: Record<string, Record<string, unknown>>) {
  const at = new Date().toISOString(), lt = L as "en" | "te" | "hi";
  const tc = [...((outs.today_a?.cards ?? []) as unknown[]), ...((outs.today_b?.cards ?? []) as unknown[])] as { h: number; variant: number; title: string; text: string; tip: string }[];
  const today_pro = { version: SCREENS_PRO_VERSION, locale: L, at, md: x.md.planet, ad: x.ad.planet,
    areas: x.areas.map((a) => ({ h: a.h, strength: a.strength, on: a.on, cards: [0, 1, 2].map((v) => tc.find((k) => k.h === a.h && k.variant === v) ?? null).filter(Boolean) })),
    tara: Object.fromEntries(Object.entries(TARA_MEANING).map(([k, v]) => [k, v[lt] ?? v.en])) };
  const calendar_pro = { version: SCREENS_PRO_VERSION, locale: L, at,
    days: x.days.map((d) => ({ ...d, star_name: starName(d.star, lt) })),
    months: ((outs.calendar?.months ?? []) as { key: string; gist: string }[]).map((m) => ({ ...m, best: x.days.filter((d) => d.date.startsWith(m.key) && d.best).map((d) => d.date), best_on: x.days.filter((d) => d.date.startsWith(m.key) && d.best && d.on).map((d) => d.date) })) };
  const b = outs.bond ?? {};
  // Headline, needs, click and rub live once, in the v7 bond blocks; bond_pro carries only the area rows (no duplicate points).
  const bond_pro = { version: SCREENS_PRO_VERSION, locale: L, at,
    rows: [7, 5, 4].map((h) => { const a = x.areas.find((y) => y.h === h)!; return { h, strength: a.strength, on: a.on, line: ((b.rows ?? []) as { h: number; line: string }[]).find((r) => r.h === h)?.line ?? "", next: a.next.map((w) => ({ start_iso: iso(w.s), end_iso: iso(w.e), outcome: w.outcome, md: w.md, ad: w.ad })) }; }) };
  return { today_pro, calendar_pro, bond_pro };
}

type Row = { id: string; profile_id: string; locale: ReadingLocale; status: string; content: Record<string, unknown> | null; birth_input_id: string | null; updated_at: string };
export async function writeScreensPro(admin: SupabaseClient, readingIds: string[], opts: { dryRun?: boolean; only?: "today" | "bond" | "calendar" } = {}) {
  const t0 = Date.now();
  if (!featureOn("SCREENS_PRO")) return { ok: false, error: "screens_pro_off" };
  const { data } = await admin.from("readings").select("id, profile_id, locale, status, content, birth_input_id, updated_at, is_child:facts->is_child").in("id", readingIds);
  const rows = ((data ?? []) as (Row & { is_child?: boolean | null })[]).filter((r) => r.status === "ready" && r.content && r.birth_input_id && r.is_child !== true);
  if (!rows.length) return { ok: false, error: "not_ready_or_child" };
  if (new Set(rows.map((r) => r.birth_input_id)).size !== 1) return { ok: false, error: "mixed_charts" };
  const c = await chartForReading(admin, rows[0].birth_input_id!);
  if (!c) return { ok: false, error: "no_birth_input" };
  const x = buildScreensPro(c, Date.now());
  const per: unknown[] = [], results: { r: Row; v: ReturnType<typeof assemble> | null }[] = [];
  for (const r of rows) {
    const tot = { cost: 0, calls: 0 }, t1 = Date.now();
    const ctx: Ctx = { admin, profileId: r.profile_id, readingId: r.id, L: r.locale, tot, ids: [] };
    const outs: Record<string, Record<string, unknown>> = {};
    const ob = ((r.content?.v7 as Record<string, unknown> | undefined)?.bond ?? {}) as Record<string, unknown>;
    const shown = (["headline", "needs", "rub"] as const).map((k) => (ob[k] as { text?: string } | undefined)?.text).concat(((ob.click ?? []) as { text?: string }[]).map((z) => z.text)).filter(Boolean).map((t) => `- ${t}`).join("\n");
    await Promise.all(screensRequests(x, r.locale, shown).filter((q) => !opts.only || q.name.startsWith(opts.only)).map(async (q) => { const o = await call(ctx, q.system, q.user, `v7_pro1_${q.name}`, q.schema, 12000, "medium"); if (o.out) outs[q.name] = o.out; }));
    const expected = opts.only === "today" ? ["today_a", "today_b"] : opts.only ? [opts.only] : ["today_a", "today_b", "calendar", "bond"];
    const ok = expected.every(k => {
      if (!outs[k]) return false;
      if (k.startsWith("today")) {
        const cards = outs[k].cards as { h: number; variant: number; title: string; text: string; tip: string }[];
        return cards?.length === 18 && new Set(cards.map(c => [c.h,c.variant].join("/"))).size === 18 &&
          cards.every(c => c.title.trim() && c.text.trim() && c.tip.trim()) &&
          new Set(cards.map(c => c.text.trim())).size === 18;
      }
      if (k === "calendar") {
        const months = outs[k].months as { key: string; gist: string }[];
        const required = new Set(x.days.map(d => d.date.slice(0,7)));
        return months?.length === required.size && months.every(m => m.gist.trim() && required.delete(m.key));
      }
      const rows = outs[k].rows as { h: number; line: string }[];
      return rows?.length === 3 && rows.every(r => r.line.trim()) && new Set(rows.map(r => r.h)).size === 3;
    });
    per.push({ locale: r.locale, ms: Date.now() - t1, calls: tot.calls, cost: Number(tot.cost.toFixed(5)), ok });
    const asm = ok ? assemble(x, r.locale, outs) : null;
    results.push({ r, v: asm && opts.only === "today" ? { today_pro: asm.today_pro } as typeof asm : asm && opts.only === "bond" ? { bond_pro: asm.bond_pro } as typeof asm : asm && opts.only === "calendar" ? { calendar_pro: asm.calendar_pro } as typeof asm : asm });
  }
  const summary = { total_ms: Date.now() - t0, per_locale: per, md: x.md.planet, ad: x.ad.planet, on_now: x.areas.filter((a) => a.on).map((a) => a.h) };
  if (opts.dryRun) return { ok: results.every(y => !!y.v), dry_run: true, ...summary, preview: results.map((y) => y.v) };
  const saved: string[] = [];
  for (const y of results) {
    if (!y.v) continue;
    const v7 = (y.r.content!.v7 ?? {}) as Record<string, unknown>;
    const { data: upd } = await admin.from("readings").update({ content: { ...y.r.content, v7: { ...v7, ...y.v } }, updated_at: new Date().toISOString() }).eq("id", y.r.id).eq("updated_at", y.r.updated_at).select("id");
    if ((upd ?? []).length) saved.push(y.r.id);
  }
  return { ok: saved.length === results.length, saved, ...summary };
}
/** Rollback: drop the three pro keys (the current screens show as before). */
export async function removeScreensPro(admin: SupabaseClient, readingId: string) {
  const { data } = await admin.from("readings").select("id, content, updated_at").eq("id", readingId).maybeSingle();
  const r = data as { id: string; content: Record<string, unknown> | null; updated_at: string } | null;
  const v7 = (r?.content?.v7 ?? null) as Record<string, unknown> | null;
  if (!r || !v7) return { ok: false, error: "no_v7" };
  const { today_pro: _a, calendar_pro: _b, bond_pro: _c, ...rest } = v7;
  const { data: upd } = await admin.from("readings").update({ content: { ...r.content, v7: rest }, updated_at: new Date().toISOString() }).eq("id", r.id).eq("updated_at", r.updated_at).select("id");
  return (upd ?? []).length ? { ok: true } : { ok: false, error: "concurrent_update" };
}
