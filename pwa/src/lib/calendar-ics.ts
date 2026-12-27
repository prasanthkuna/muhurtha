import type { CalSlot } from "@/lib/bond";

export type ClockFmt = "12h" | "24h";

export function hmToMin(hm: string | null | undefined): number {
  if (!hm) return 0;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function fmtTime(hm: string | null | undefined, fmt: ClockFmt): string {
  if (!hm) return "";
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!m) return hm;
  const h24 = Number(m[1]) % 24;
  const mm = m[2];
  if (fmt === "24h") {
    return `${String(h24).padStart(2, "0")}:${mm}`;
  }
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${period}`;
}

export function fmtRange(start: string, end: string, fmt: ClockFmt): string {
  if (fmt === "24h") return `${fmtTime(start, "24h")} – ${fmtTime(end, "24h")}`;
  const sMin = hmToMin(start);
  const eMin = hmToMin(end);
  const sp = sMin >= 720 ? "PM" : "AM";
  const ep = eMin >= 720 ? "PM" : "AM";
  const sh = Math.floor(sMin / 60) % 12 || 12;
  const sm = String(sMin % 60).padStart(2, "0");
  const eh = Math.floor(eMin / 60) % 12 || 12;
  const em = String(eMin % 60).padStart(2, "0");
  if (sp === ep) return `${sh}:${sm} – ${eh}:${em} ${ep}`;
  return `${sh}:${sm} ${sp} – ${eh}:${em} ${ep}`;
}

export function durationMins(start: string, end: string): number {
  const diff = hmToMin(end) - hmToMin(start);
  return diff > 0 ? diff : diff + 1440;
}

export function nowMinutesInZone(zone?: string): { isoDate: string; minutes: number } {
  const now = new Date();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone || "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
    const h = Number(get("hour")) % 24;
    const m = Number(get("minute"));
    return {
      isoDate: `${get("year")}-${get("month")}-${get("day")}`,
      minutes: h * 60 + m,
    };
  } catch {
    return {
      isoDate: now.toISOString().slice(0, 10),
      minutes: now.getHours() * 60 + now.getMinutes(),
    };
  }
}

export type LiveSlotState =
  | { kind: "active_good"; slot: CalSlot; minsLeft: number }
  | { kind: "active_blocked"; slot: CalSlot; minsLeft: number; nextGood: CalSlot | null }
  | { kind: "upcoming_good"; slot: CalSlot; minsUntil: number }
  | { kind: "done_for_day" };

export function computeLiveSlotState(slots: CalSlot[] | undefined, nowMin: number): LiveSlotState {
  if (!slots || !slots.length) return { kind: "done_for_day" };
  const blocked = slots.filter((s) => s.kind === "blocked");
  const good = slots.filter((s) => s.kind !== "blocked");

  // Rahu / Yamagandam / Durmuhurta takes priority if active right now
  const activeBlocked = blocked.find((s) => nowMin >= hmToMin(s.start) && nowMin < hmToMin(s.end));
  if (activeBlocked) {
    const nextGood = good.find((s) => hmToMin(s.start) >= hmToMin(activeBlocked.end)) ?? null;
    return {
      kind: "active_blocked",
      slot: activeBlocked,
      minsLeft: Math.max(1, hmToMin(activeBlocked.end) - nowMin),
      nextGood,
    };
  }

  // Prefer Abhijit if multiple good slots overlap right now
  const activeGoods = good.filter((s) => nowMin >= hmToMin(s.start) && nowMin < hmToMin(s.end));
  if (activeGoods.length) {
    const picked = activeGoods.find((s) => s.code === "abhijit") ?? activeGoods[0]!;
    return {
      kind: "active_good",
      slot: picked,
      minsLeft: Math.max(1, hmToMin(picked.end) - nowMin),
    };
  }

  const upcoming = good.find((s) => hmToMin(s.start) > nowMin);
  if (upcoming) {
    return {
      kind: "upcoming_good",
      slot: upcoming,
      minsUntil: Math.max(1, hmToMin(upcoming.start) - nowMin),
    };
  }
  return { kind: "done_for_day" };
}

function escapeIcsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function toIcsLocalStamp(isoDate: string, hm: string): string {
  const d = isoDate.replace(/-/g, "");
  const [h, m] = hm.split(":");
  return `${d}T${String(h ?? "09").padStart(2, "0")}${String(m ?? "00").padStart(2, "0")}00`;
}

export function buildMuhurtaIcs(args: {
  uid: string;
  title: string;
  description: string;
  date: string;
  start: string;
  end: string;
  timezone?: string;
  alarmMinutes?: number;
  /** Absolute previous-evening alarm in UTC; computed from the actual event timezone. */
  eveningAlarmUtc?: string;
}): string {
  const tz = args.timezone || "Asia/Kolkata";
  const nowUtc = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const dtStart = toIcsLocalStamp(args.date, args.start);
  const dtEnd = toIcsLocalStamp(args.date, args.end);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Muhurtha//Vedic Pro Scheduler//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${args.uid}@muhurtha.app`,
    `DTSTAMP:${nowUtc}`,
    `DTSTART;TZID=${tz}:${dtStart}`,
    `DTEND;TZID=${tz}:${dtEnd}`,
    `SUMMARY:${escapeIcsText(args.title)}`,
    `DESCRIPTION:${escapeIcsText(args.description)}`,
  ];
  if (args.alarmMinutes && args.alarmMinutes > 0) {
    lines.push(
      "BEGIN:VALARM",
      `TRIGGER:-PT${args.alarmMinutes}M`,
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(args.title)}`,
      "END:VALARM",
    );
  }
  if(args.eveningAlarmUtc&&/^\d{8}T\d{6}Z$/.test(args.eveningAlarmUtc))lines.push("BEGIN:VALARM",`TRIGGER;VALUE=DATE-TIME:${args.eveningAlarmUtc}`,"ACTION:DISPLAY",`DESCRIPTION:${escapeIcsText(args.title)}`,"END:VALARM");
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
