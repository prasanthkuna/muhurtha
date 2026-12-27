import { DateTime } from "luxon";
import { cardSource, type CardPayload, type CardEvent } from "./card-types";

const DESTINATIONS = {
  you: "/you", past: "/past", forecast: "/forecast", bond: "/bond",
  calendar: "/calendar", today: "/today", ask: "/ask", yoga: "/you", chart: "/you",
} as const;

export type RecipientDestination = ReturnType<typeof recipientDestination>;

/** Only public card metadata enters recipient navigation. Sender/client IDs, birth data,
 * and partner details are never carried through a link or an auth callback. */
export function recipientDestination(card: Pick<CardPayload, "source" | "type" | "data" | "locale">, id: string) {
  const source = cardSource(card);
  const q = new URLSearchParams({ src: "share_" + source, ref: id });
  const event = card.data.event;
  if (source === "calendar" && event) {
    q.set("date", event.date);
    if (event.intent) q.set("intent", event.intent);
    // Retain the sender's disclosed location for read-only context, not as recipient's profile.
    if (event.city) q.set("eventCity", event.city);
    if (event.timezone) q.set("eventZone", event.timezone);
    if (event.start && event.end) {
      q.set("eventStart", event.start);
      q.set("eventEnd", event.end);
    }
  }
  const path = DESTINATIONS[source];
  const hash = source === "chart" || source === "yoga" ? "#chart" : "";
  return {
    source,
    src: "share_" + source,
    ownUrl: path + "?" + q.toString() + hash,
    matchUrl: "/match?" + new URLSearchParams({ src: "share_bond", ref: id, lang: card.locale }),
    hasEvent: source === "calendar" && Boolean(event),
  };
}

function parseInstant(event: CardEvent, time: string | undefined): DateTime | null {
  if (!time || !event.timezone || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !/^\d{4}-\d{2}-\d{2}$/.test(event.date)) return null;
  const dt = DateTime.fromISO(event.date + "T" + time, { zone: event.timezone });
  // Reject invalid, nonexistent or ambiguous local times (DST gap/fold). Never guess.
  if (!dt.isValid || dt.toFormat("yyyy-MM-dd'T'HH:mm") !== event.date + "T" + time || dt.getPossibleOffsets().length !== 1) return null;
  return dt;
}

export function validEventInstants(event: CardEvent | undefined) {
  if (!event) return null;
  const start = parseInstant(event, event.start);
  const end = parseInstant(event, event.end);
  if (!start || !end || end.toMillis() <= start.toMillis()) return null;
  return { start, end };
}

function escapeIcs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/[\r\n]+/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

/** UTC timestamps avoid requiring the recipient's calendar to resolve an event-city TZID. */
export function sharedEventIcs(card: CardPayload, id: string, publicUrl: string, now = DateTime.utc()): string | null {
  const times = validEventInstants(card.data.event);
  // A preliminary or approximate time is not an agreed event window.
  if (!times || card.data.approximate || card.data.verdict === "avoid") return null;
  const stamp = (dt: DateTime) => dt.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
  const safeId = /^[0-9a-f-]{36}$/i.test(id) ? id : "shared-event";
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Muhurta//Shared Event//EN",
    "CALSCALE:GREGORIAN", "BEGIN:VEVENT", "UID:" + safeId + "@muhurtha.app",
    "DTSTAMP:" + stamp(now), "DTSTART:" + stamp(times.start), "DTEND:" + stamp(times.end),
    "SUMMARY:" + escapeIcs(card.data.title),
    ...(card.data.event?.city ? ["LOCATION:" + escapeIcs(card.data.event.city)] : []),
    "DESCRIPTION:" + escapeIcs(publicUrl),
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
