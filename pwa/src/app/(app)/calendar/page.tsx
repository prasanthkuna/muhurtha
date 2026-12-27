"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BellRinging,
  CalendarBlank,
  CalendarPlus,
  CaretLeft,
  CaretRight,
  Check,
  Clock,
  Eye,
  EyeSlash,
  LockSimple,
  Sparkle,
  Trash,
} from "@phosphor-icons/react";
import { cn } from "@/components/ui/cn";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/context/locale-context";
import { useAppData } from "@/context/app-data-context";
import { usePaywall } from "@/context/paywall-context";
import {
  monthLabel,
  shortDate,
  type CalDay,
  type CalDayTier,
  type CalEventType,
  type CalSlot,
} from "@/lib/bond";
import { cachedMonth, fetchMonth, type MonthResp } from "@/lib/cal-cache";
import {
  CAL_UI,
  EVENT_TYPES,
  intradayShiftNote,
  plainVerdict,
  slotCopyFor,
  tierBadgeLabel,
  toCalLang,
} from "@/lib/calendar-copy";
import {
  buildMuhurtaIcs,
  computeLiveSlotState,
  downloadIcsFile,
  fmtRange,
  fmtTime,
  hmToMin,
  nowMinutesInZone,
  type ClockFmt,
} from "@/lib/calendar-ics";
import { reminderAvailability } from "@/lib/notification-reminders";
import { LockMomentSheet, type LockConfirmPayload } from "@/components/calendar/lock-moment-sheet";
import { VedicSpecsDrawer } from "@/components/calendar/vedic-specs-drawer";
import { NOTIFICATION_UUID, validAlertDate, validAlertMonth } from "@/lib/notification-routing";

type LockedMoment = {
  id: string; // client_id
  serverId?: string;
  title: string;
  eventDate: string;
  purpose: string;
  windowStart: string;
  windowEnd: string;
  remind: boolean;
  remind20m?: boolean;
  remindEvening?: boolean;
  timezone?: string;
};

type ServerSavedEvent = {
  id: string;
  title: string;
  event_date: string;
  purpose: string | null;
  window_start: string | null;
  window_end: string | null;
  client_id: string | null;
  remind?: boolean;
  remind_20m?: boolean;
  remind_evening?: boolean;
  timezone?: string;
};

const CLOCK_KEY = "muhurta.cal.clockFmt";
const LOCKS_KEY = "muhurta.cal.lockedMoments.v2";

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y || 2026, (m || 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function mapLegacyIntent(raw: string | null): CalEventType {
  if (!raw) return "all";
  const v = raw.toLowerCase();
  if (v === "sign" || v === "new_starts" || v === "business_start" || v === "education") return "sign";
  if (v === "money" || v === "vehicle_property") return "money";
  if (v === "travel") return "travel";
  if (v === "talk" || v === "talks" || v === "love" || v === "marriage") return "talk";
  if (v === "puja" || v === "housewarming" || v === "rest") return "puja";
  return "all";
}

function readLocalLocks(userId: string | null): LockedMoment[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    // Old cache was not owner-scoped. Never display it on another account.
    window.localStorage.removeItem(LOCKS_KEY);
    const raw = window.localStorage.getItem(LOCKS_KEY + "." + userId);
    if (!raw) return [];
    const arr = JSON.parse(raw) as LockedMoment[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeLocalLocks(userId: string | null, items: LockedMoment[]) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(LOCKS_KEY + "." + userId, JSON.stringify(items));
  } catch {
    /* ignore storage quota */
  }
}

function fallbackSlotsFor(day: CalDay): CalSlot[] {
  const out: CalSlot[] = [];
  if (day.best) {
    out.push({
      id: "best",
      start: day.best.start,
      end: day.best.end,
      kind: day.tone === "rest" ? "calm" : "peak",
      code: day.tone === "rest" ? "calm_focus" : "personal_peak",
      best_for: ["all", "sign", "money", "travel", "talk", "puja"],
      score: day.tone === "rest" ? 60 : 88,
      is_best: true,
    });
  }
  if (day.rahu) {
    out.push({
      id: "rahu",
      start: day.rahu.start,
      end: day.rahu.end,
      kind: "blocked",
      code: "rahu",
      best_for: [],
      score: 15,
    });
  }
  return out;
}

function CalendarSchedulerInner() {
  const searchParams = useSearchParams();
  const { locale } = useLocale();
  const lang = toCalLang(locale);
  const { userId, isPro, loading: appLoading, pack } = useAppData();
  const { openPaywall } = usePaywall();

  const initialIntent = useMemo(
    () => mapLegacyIntent(searchParams.get("intent") || searchParams.get("purpose")),
    [searchParams],
  );
  const initialDateParam = searchParams.get("date");
  const initialMonth = searchParams.get("month");
  const alertFocus = searchParams.get("src")?.startsWith("push_") ? searchParams.get("focus") : null;
  const alertEventId = alertFocus === "event" && NOTIFICATION_UUID.test(searchParams.get("event") ?? "") ? searchParams.get("event") : null;
  const alertWindowStart = searchParams.get("windowStart");
  const alertWindowEnd = searchParams.get("windowEnd");
  const alertRitual = searchParams.get("ritual");
  const focusDone = useRef("");
  const alertCopy = {
    en: { changed:"This alert's exact timing or event is no longer available. The calendar shows the current calculation.", loading:"Checking the saved event…", chandra:"Chandrashtama is a traditional Moon-transit indication, not a prediction of harm.", event:"Your saved event" },
    te: { changed:"ఈ అలర్ట్‌లోని సమయం లేదా కార్యక్రమం ఇక అందుబాటులో లేదు. ఇప్పుడు ఉన్న క్యాలెండర్ లెక్క చూపుతున్నాం.", loading:"సేవ్ చేసిన కార్యక్రమాన్ని చూస్తున్నాం…", chandra:"చంద్రాష్టమం సంప్రదాయ చంద్ర సంచార సూచన మాత్రమే; హాని జరుగుతుందని కాదు.", event:"మీ సేవ్ చేసిన కార్యక్రమం" },
    hi: { changed:"इस अलर्ट का सही समय या कार्यक्रम अब उपलब्ध नहीं है। कैलेंडर मौजूदा गणना दिखाता है।", loading:"सेव किया कार्यक्रम जाँच रहे हैं…", chandra:"चंद्राष्टम पारंपरिक चंद्र-गोचर संकेत है, नुकसान की भविष्यवाणी नहीं।", event:"आपका सेव किया कार्यक्रम" },
  }[lang];
  const sharedRef = searchParams.get("src") === "share_calendar" && /^[0-9a-f-]{36}$/i.test(searchParams.get("ref") ?? "") ? searchParams.get("ref") : null;
  const contextCopy = {
    en: { note: "This calendar uses your own chart and city, not the sender's. The shared time is only a reference.", open: "See the original event" },
    te: { note: "ఈ క్యాలెండర్ మీ జాతకం, మీ ఊరి ప్రకారం ఉంటుంది. షేర్ చేసిన సమయం కేవలం సూచన.", open: "షేర్ చేసిన అసలు కార్యక్రమం చూడండి" },
    hi: { note: "यह कैलेंडर आपकी कुंडली और शहर से बना है। साझा समय केवल संदर्भ है।", open: "मूल साझा कार्यक्रम देखें" },
  }[lang];

  const [eventType, setEventType] = useState<CalEventType>(initialIntent);
  const [clockFmt, setClockFmt] = useState<ClockFmt>("12h");
  const [showBlocked, setShowBlocked] = useState<boolean>(alertFocus === "rahu");
  const [month, setMonth] = useState<string | null>(
    validAlertDate(initialDateParam) ? initialDateParam.slice(0, 7) : validAlertMonth(initialMonth) ? initialMonth : null,
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(
    validAlertDate(initialDateParam) ? initialDateParam : null,
  );
  const [resp, setResp] = useState<MonthResp | null>(null);
  const [todayMonthResp, setTodayMonthResp] = useState<MonthResp | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const [expandedSlotId, setExpandedSlotId] = useState<string | null>(null);
  const [confirmingSlot, setConfirmingSlot] = useState<CalSlot | null>(null);
  const [savingLock, setSavingLock] = useState<boolean>(false);
  const [rawLockedMoments, setLockedMoments] = useState<LockedMoment[]>([]);
  const [locksOwner,setLocksOwner] = useState<string|null>(null);
  const [serverLocksOwner,setServerLocksOwner] = useState<string|null>(null);
  const [serverLocksError,setServerLocksError] = useState(false);
  const lockedMoments = useMemo(()=>locksOwner===userId && userId ? rawLockedMoments : [],[locksOwner,userId,rawLockedMoments]);
  const [toast, setToast] = useState<string | null>(null);
  const [clockTick, setClockTick] = useState<number>(0);

  const triggerToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  // Load persisted 12h/24h clock format
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(CLOCK_KEY);
    if (saved === "12h" || saved === "24h") setClockFmt(saved);
  }, []);

  const toggleClockFmt = (next: ClockFmt) => {
    setClockFmt(next);
    try {
      window.localStorage.setItem(CLOCK_KEY, next);
    } catch {
      /* ignore */
    }
  };

  // Tick live clock every 30 seconds for live countdown strip
  useEffect(() => {
    const id = window.setInterval(() => setClockTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Sync locked moments from server (saved_events) + local cache
  useEffect(() => {
    const local = readLocalLocks(userId);
    setLocksOwner(userId);
    setServerLocksOwner(null);
    setServerLocksError(false);
    setLockedMoments(local);
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/engine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "saved_event_list" }),
        });
        if (cancelled) return;
        if (!res.ok) {setServerLocksError(true);setServerLocksOwner(userId);return;}
        const json = (await res.json()) as { items?: ServerSavedEvent[] };
        const items = (json.items ?? [])
          .filter((i) => i.window_start && i.window_end)
          .map((i) => ({
            id: i.client_id ?? i.id,
            serverId: i.id,
            title: i.title,
            eventDate: i.event_date,
            purpose: i.purpose ?? "all",
            windowStart: i.window_start ?? "",
            windowEnd: i.window_end ?? "",
            remind: i.remind_20m === true || i.remind_evening === true,
            remind20m: i.remind_20m === true, remindEvening: i.remind_evening === true, timezone: i.timezone,
          }));
        if (!cancelled) {
          setLockedMoments(items);
          setServerLocksOwner(userId);
          writeLocalLocks(userId,items);
        }
      } catch {
        if(!cancelled){setServerLocksError(true);setServerLocksOwner(userId);}
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(()=>{
    const requested = searchParams.get("date");
    const m=searchParams.get("month");
    if(validAlertDate(requested)){setSelectedDate(requested);setMonth(requested.slice(0,7));}
    else if(validAlertMonth(m)){setSelectedDate(null);setMonth(m);}
    setEventType(initialIntent);
    if(alertFocus === "rahu") setShowBlocked(true);
    focusDone.current="";
  },[initialDateParam,initialMonth,initialIntent,alertFocus,alertEventId,searchParams]);

  // Fetch calendar month data
  const loadMonth = useCallback(
    async (targetMonth: string | null) => {
      if (!userId) return;
      setErrorCode(null);
      const cached = cachedMonth(userId, isPro, targetMonth);
      if (cached) {
        setResp(cached);
        setLoading(false);
        if (!targetMonth || cached.month === cached.today.slice(0, 7)) {
          setTodayMonthResp(cached);
        }
      } else {
        setLoading(true);
      }
      try {
        const fresh = await fetchMonth(userId, isPro, targetMonth);
        setResp(fresh);
        if (!targetMonth || fresh.month === fresh.today.slice(0, 7)) {
          setTodayMonthResp(fresh);
        }
        setLoading(false);
      } catch (e) {
        if (!cached) {
          const code = String((e as { code?: string }).code ?? "error");
          setErrorCode(code);
          setLoading(false);
        }
      }
    },
    [userId, isPro],
  );

  useEffect(() => {
    if (appLoading) return;
    if (!userId) {
      setLoading(false);
      return;
    }
    void loadMonth(month);
  }, [appLoading, userId, month, loadMonth]);

  // Keep selectedDate valid whenever resp changes
  useEffect(() => {
    if (!resp || !resp.days.length) return;
    if (month && resp.month !== month) return;
    setSelectedDate((cur) => {
      if (cur && resp.days.some((d) => d.date === cur)) return cur;
      if (resp.days.some((d) => d.date === resp.today)) return resp.today;
      return resp.days[0]!.date;
    });
  }, [resp,month]);

  const activeMonth = resp?.month ?? month ?? new Date().toISOString().slice(0, 7);
  const todayIso = resp?.today ?? new Date().toISOString().slice(0, 10);
  const zone = resp?.zone ?? "Asia/Kolkata";

  const dayByDate = useMemo(() => {
    const map = new Map<string, CalDay>();
    for (const d of resp?.days ?? []) map.set(d.date, d);
    return map;
  }, [resp]);

  const selectedDay: CalDay | null = useMemo(() => {
    if (!resp?.days.length) return null;
    return (selectedDate ? dayByDate.get(selectedDate) : null) ?? dayByDate.get(resp.today) ?? resp.days[0] ?? null;
  }, [resp, selectedDate, dayByDate]);

  // Compute live right-now status from Today's real sunrise slots
  const todayRecord = useMemo(() => {
    const src = todayMonthResp ?? resp;
    return src?.days.find((d) => d.date === (src?.today ?? todayIso)) ?? null;
  }, [todayMonthResp, resp, todayIso]);

  const liveState = useMemo(() => {
    void clockTick;
    if (!todayRecord) return null;
    const { minutes } = nowMinutesInZone(zone);
    const slots = todayRecord.slots?.length ? todayRecord.slots : fallbackSlotsFor(todayRecord);
    return computeLiveSlotState(slots, minutes);
  }, [todayRecord, zone, clockTick]);

  // Build calendar grid cells for activeMonth
  const calendarCells = useMemo(() => {
    const [y, m] = activeMonth.split("-").map(Number);
    const first = new Date(Date.UTC(y || 2026, (m || 1) - 1, 1));
    const daysInMonth = new Date(Date.UTC(y || 2026, m || 1, 0)).getUTCDate();
    const leadBlanks = first.getUTCDay(); // 0 = Sun
    const cells: Array<{ iso: string; dayNum: number; rec: CalDay | null } | null> = [];
    for (let i = 0; i < leadBlanks; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${activeMonth}-${String(d).padStart(2, "0")}`;
      cells.push({ iso, dayNum: d, rec: dayByDate.get(iso) ?? null });
    }
    return cells;
  }, [activeMonth, dayByDate]);

  // Peak days count & Next peak jump for selected Event Type
  const peakDays = useMemo(() => {
    return (resp?.days ?? []).filter((d) => {
      const tier = d.event_tiers?.[eventType] ?? (d.tone === "supportive" ? "peak" : "neutral");
      return tier === "peak";
    });
  }, [resp, eventType]);

  const nextPeakDay = useMemo(() => {
    if (!peakDays.length) return null;
    const afterSelected = peakDays.find((d) => d.date > (selectedDay?.date ?? todayIso));
    const afterToday = peakDays.find((d) => d.date >= todayIso);
    return afterSelected ?? afterToday ?? peakDays[0] ?? null;
  }, [peakDays, selectedDay?.date, todayIso]);

  // Selected day's slots, ranked for current Event Type
  const { bookableSlots, blockedSlots } = useMemo(() => {
    if (!selectedDay) return { bookableSlots: [] as CalSlot[], blockedSlots: [] as CalSlot[] };
    const all = selectedDay.slots?.length ? selectedDay.slots : fallbackSlotsFor(selectedDay);
    const good = all.filter((s) => s.kind !== "blocked");
    const blocked = all.filter((s) => s.kind === "blocked");
    // Sort chronologically, but determine best-for-event badge cleanly
    return {
      bookableSlots: [...good].sort((a, b) => hmToMin(a.start) - hmToMin(b.start)),
      blockedSlots: [...blocked].sort((a, b) => hmToMin(a.start) - hmToMin(b.start)),
    };
  }, [selectedDay]);

  const serverEvent = alertEventId && serverLocksOwner===userId && !serverLocksError
    ? lockedMoments.find(item=>item.serverId===alertEventId) : undefined;
  const alertSlot = alertWindowStart && alertWindowEnd
    ? [...bookableSlots,...blockedSlots].find(s=>s.start===alertWindowStart && s.end===alertWindowEnd)
    : undefined;
  const focusMismatch = Boolean(alertFocus && selectedDay && (
    (alertFocus==="chandra" && !selectedDay.chandrashtama) ||
    (alertFocus==="ritual" && (!selectedDay.festival_info || (alertRitual && selectedDay.festival_info.key!==alertRitual))) ||
    ((alertFocus==="golden" || alertFocus==="rahu") && alertWindowStart && !alertSlot) ||
    (alertFocus==="event" && serverLocksOwner===userId && !serverEvent)
  ));
  useEffect(()=>{
    if (!alertFocus || loading || !selectedDay || (validAlertDate(initialDateParam) && selectedDay.date!==initialDateParam)) return;
    if (alertFocus==="event" && serverLocksOwner!==userId) return;
    const key=[alertFocus,initialDateParam,alertEventId,alertWindowStart,alertWindowEnd].join("|");
    if(focusDone.current===key) return;
    focusDone.current=key;
    const selector=alertFocus==="event" && serverEvent ? `[data-saved-event="${serverEvent.serverId}"]`
      : alertFocus==="rahu" ? '[data-testid="blocked-slots-list"]'
      : alertFocus==="chandra" ? '[data-testid="rest-day-card"]'
      : alertFocus==="golden" && alertSlot ? `[data-testid="slot-row-${CSS.escape(alertSlot.id)}"]`
      : '[data-testid="slots-column"]';
    const frame=requestAnimationFrame(()=>{
      const el=document.querySelector<HTMLElement>(selector)||document.querySelector<HTMLElement>('[data-testid="slots-column"]');
      if(el){el.scrollIntoView({block:"center",behavior:"auto"});el.setAttribute("tabindex","-1");el.focus({preventScroll:true});}
    });
    return ()=>cancelAnimationFrame(frame);
  },[alertFocus,loading,selectedDay,initialDateParam,alertEventId,alertWindowStart,alertWindowEnd,serverLocksOwner,userId,serverEvent,alertSlot]);

  const bestSlotIdForEvent = useMemo(() => {
    if (!bookableSlots.length) return null;
    let best = bookableSlots[0]!;
    let bestRank = -1;
    for (const s of bookableSlots) {
      const matchBoost = eventType === "all" ? 0 : s.best_for.includes(eventType) ? 14 : -6;
      const brahmaPenalty = eventType === "puja" ? 8 : s.code === "brahma" ? -12 : 0;
      const rank = s.score + matchBoost + brahmaPenalty;
      if (rank > bestRank) {
        bestRank = rank;
        best = s;
      }
    }
    return best.id;
  }, [bookableSlots, eventType]);

  const lockedKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const l of lockedMoments) set.add(`${l.eventDate}|${l.windowStart}|${l.windowEnd}`);
    return set;
  }, [lockedMoments]);

  const handleLockConfirm = async ({ slot, note, remind20m, remindEvening }: LockConfirmPayload) => {
    if (!selectedDay || !userId || savingLock) return;
    setSavingLock(true);
    const clientId = `muh-${selectedDay.date}-${slot.id}`;
    try {
      const response = await fetch("/api/engine", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "saved_event_save", client_id: clientId, title: note,
          event_date: selectedDay.date, purpose: eventType, window_start: slot.start, window_end: slot.end,
          timezone: resp?.zone, remind: remind20m || remindEvening, remind_20m: remind20m, remind_evening: remindEvening,
        }),
      });
      const json = await response.json() as {ok?:boolean;item?:ServerSavedEvent};
      const i=json.item;
      if(!response.ok||json.ok!==true||!i||i.remind_20m!==remind20m||i.remind_evening!==remindEvening)throw new Error("Unverified save");
      const nextItem:LockedMoment={id:i.client_id??i.id,serverId:i.id,title:i.title,eventDate:i.event_date,purpose:i.purpose??eventType,
        windowStart:i.window_start??slot.start,windowEnd:i.window_end??slot.end,remind:remind20m||remindEvening,remind20m,remindEvening,timezone:i.timezone};
      setLockedMoments(prev=>{
        const merged=[nextItem,...prev.filter(x=>x.id!==clientId)].sort((a,b)=>a.eventDate.localeCompare(b.eventDate));
        writeLocalLocks(userId,merged);return merged;
      });
      setConfirmingSlot(null);setExpandedSlotId(null);
      triggerToast(remind20m||remindEvening?CAL_UI.lockedRemindersToast[lang]:CAL_UI.lockedToast[lang]);
    }catch{triggerToast(CAL_UI.lockSaveError[lang]);}
    finally{setSavingLock(false);}
  };

  const handleRemoveLocked = async (item: LockedMoment) => {
    if(!userId||savingLock)return;
    setSavingLock(true);
    try{
      const response=await fetch("/api/engine",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"saved_event_delete",client_id:item.id})});
      const json=await response.json();
      if(!response.ok||json.ok!==true)throw new Error("Unverified delete");
      setLockedMoments(prev=>{const next=prev.filter(x=>x.id!==item.id);writeLocalLocks(userId,next);return next;});
      triggerToast(CAL_UI.removedToast[lang]);
    }catch{triggerToast(CAL_UI.lockRemoveError[lang]);}
    finally{setSavingLock(false);}
  };
  const handleDownloadLockedIcs = (item: LockedMoment) => {
    if(!item.timezone){triggerToast(CAL_UI.lockTimezoneError[lang]);return;}
    const eligible=reminderAvailability(item.eventDate,item.windowStart,item.timezone);
    const ics=buildMuhurtaIcs({uid:item.id,title:item.title,description:"Scheduled with Muhūrta",date:item.eventDate,
      start:item.windowStart,end:item.windowEnd,timezone:item.timezone,
      alarmMinutes:item.remind20m&&eligible.before20?20:0,
      eveningAlarmUtc:item.remindEvening&&eligible.previousEvening?eligible.eveningUtc:undefined});
    downloadIcsFile(`muhurtha-${item.eventDate}.ics`,ics);
    triggerToast(CAL_UI.icsReady[lang]);
  };

  const jumpToDate = (iso: string) => {
    const targetM = iso.slice(0, 7);
    setSelectedDate(iso);
    setExpandedSlotId(null);
    if (targetM !== activeMonth) setMonth(targetM);
  };

  const selectedTier: CalDayTier =
    selectedDay?.event_tiers?.[eventType] ??
    (selectedDay?.tone === "supportive" ? "peak" : selectedDay?.tone === "rest" ? "avoid" : "neutral");
  const selectedScore = selectedDay?.event_scores?.[eventType] ?? selectedDay?.day_score ?? 65;

  // Loading state
  if (appLoading || (loading && !resp)) {
    return (
      <div className="space-y-4 pb-6" data-testid="calendar-page">
        <Skeleton className="h-14 w-full rounded-2xl" />
        <Skeleton className="h-11 w-full rounded-full" />
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="hidden h-72 rounded-[var(--radius-card)] lg:col-span-3 lg:block" />
          <Skeleton className="h-80 rounded-[var(--radius-card)] lg:col-span-5" />
          <Skeleton className="h-80 rounded-[var(--radius-card)] lg:col-span-4" />
        </div>
      </div>
    );
  }

  // Birth details missing empty state
  if (errorCode === "birth_required") {
    return (
      <div className="mx-auto max-w-md py-8 text-center" data-testid="calendar-page">
        <div className="rounded-[var(--radius-card)] bg-paper p-6 shadow-card ring-1 ring-line">
          <CalendarBlank size={36} weight="duotone" className="mx-auto text-gold-text" aria-hidden />
          <h1 className="t-h2 mt-3">{CAL_UI.birthMissingTitle[lang]}</h1>
          <p className="t-muted mt-2">{CAL_UI.birthMissingBody[lang]}</p>
          <Link
            href="/onboarding"
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-gold-button px-5 text-sm font-semibold text-white shadow-card transition hover:brightness-105"
          >
            {CAL_UI.birthMissingCta[lang]}
          </Link>
        </div>
      </div>
    );
  }

  // Generic error state
  if (errorCode && !resp) {
    return (
      <div className="mx-auto max-w-md py-8 text-center" data-testid="calendar-page">
        <div className="rounded-[var(--radius-card)] bg-paper p-6 shadow-card ring-1 ring-line">
          <p className="t-body font-medium">{CAL_UI.loadError[lang]}</p>
          <Button variant="primary" className="mt-4" onClick={() => void loadMonth(month)}>
            {CAL_UI.retry[lang]}
          </Button>
        </div>
      </div>
    );
  }

  const lockedListSection = (
    <section className="rounded-[var(--radius-card)] bg-paper p-4 shadow-card ring-1 ring-line" data-testid="locked-moments-section">
      <div className="flex items-center justify-between gap-2">
        <h2 className="t-h3 flex items-center gap-1.5">
          <LockSimple size={16} weight="duotone" className="text-gold-text" aria-hidden />
          <span>{CAL_UI.yourLocked[lang]}</span>
        </h2>
        {lockedMoments.length > 0 ? (
          <span className="rounded-full bg-gold-wash px-2 py-0.5 text-meta font-semibold text-gold-text tabular-nums">
            {lockedMoments.length}
          </span>
        ) : null}
      </div>

      {lockedMoments.length === 0 ? (
        <p className="t-meta mt-2">{CAL_UI.noLockedYet[lang]}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {lockedMoments.map((item) => (
            <li
              key={item.id}
              data-saved-event={item.serverId}
              className="flex items-center justify-between gap-2 rounded-2xl bg-canvas px-3 py-2.5 ring-1 ring-line"
            >
              <button
                type="button"
                onClick={() => jumpToDate(item.eventDate)}
                className="min-w-0 flex-1 text-left"
              >
                <p className="truncate text-sm font-semibold text-ink">{item.title}</p>
                <p className="t-meta mt-0.5 flex items-center gap-1.5 tabular-nums">
                  <span>{shortDate(item.eventDate, lang)}</span>
                  <span>·</span>
                  <span>{fmtRange(item.windowStart, item.windowEnd, clockFmt)}</span>
                  {item.remind ? (
                    <BellRinging size={12} weight="fill" className="text-gold-text" aria-hidden />
                  ) : null}
                </p>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleDownloadLockedIcs(item)}
                  aria-label={CAL_UI.addIcs[lang]}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary transition hover:bg-sunken hover:text-gold-text"
                >
                  <CalendarPlus size={17} weight="regular" aria-hidden />
                </button>
                <button
                  type="button"
                  disabled={savingLock}
                  onClick={() => void handleRemoveLocked(item)}
                  aria-label={CAL_UI.remove[lang]}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-ink-tertiary transition hover:bg-danger-wash hover:text-danger-ink"
                >
                  <Trash size={16} weight="regular" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-4 pb-6" data-testid="calendar-page">
      {alertFocus && <aside className="rounded-2xl border border-line bg-paper p-3" data-testid="calendar-alert-context">
        {focusMismatch ? <p className="text-sm text-ink-secondary">{alertCopy.changed}</p>
          : alertFocus==="event" ? <div className="space-y-1">{serverEvent
            ? <><p className="font-semibold">{alertCopy.event}: {serverEvent.title}</p><p className="text-sm">{shortDate(serverEvent.eventDate,lang)} · {fmtRange(serverEvent.windowStart,serverEvent.windowEnd,clockFmt)}</p></>
            : <p className="text-sm">{alertCopy.loading}</p>}</div>
          : alertFocus==="chandra" && selectedDay?.chandrashtama ? <p className="text-sm">{alertCopy.chandra}</p>
          : <p className="text-sm font-semibold">{selectedDay ? shortDate(selectedDay.date,lang) : ""}{alertSlot ? " · "+fmtRange(alertSlot.start,alertSlot.end,clockFmt):""}</p>}
      </aside>}
      {sharedRef && <aside className="rounded-2xl border border-line bg-paper p-3" data-testid="shared-calendar-context">
        <p className="text-sm text-ink-secondary">{contextCopy.note}</p>
        <Link className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-gold-text" href={`/s/${sharedRef}`}>{contextCopy.open} →</Link>
      </aside>}
      {/* Page Title & Live Right-Now Status Strip */}
      <section className="space-y-2.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="t-eyebrow">{CAL_UI.eyebrow[lang]}</p>
            <h1 className="t-h1 mt-0.5">{CAL_UI.title[lang]}</h1>
          </div>
          {selectedDay && selectedDay.date !== todayIso ? (
            <button
              type="button"
              onClick={() => jumpToDate(todayIso)}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-paper px-3.5 text-sm font-semibold text-gold-text shadow-card ring-1 ring-line transition hover:bg-gold-wash"
            >
              <span>{CAL_UI.jumpToday[lang]}</span>
            </button>
          ) : null}
        </div>

        {/* Live Right-Now Vedic Window Strip */}
        {liveState ? (
          <div
            data-testid="live-status-strip"
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 ring-1 transition-colors",
              liveState.kind === "active_blocked"
                ? "bg-cal-caution-bg/70 text-cal-caution-ink ring-cal-caution-border"
                : liveState.kind === "active_good"
                  ? "bg-cal-good-bg/70 text-cal-good-ink ring-cal-good-border"
                  : "bg-paper text-ink ring-line shadow-card",
            )}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  "h-2.5 w-2.5 shrink-0 rounded-full",
                  liveState.kind === "active_blocked"
                    ? "bg-cal-caution-dot"
                    : liveState.kind === "active_good"
                      ? "bg-cal-good-dot"
                      : "bg-cal-gold-dot",
                )}
                aria-hidden
              />
              <div className="min-w-0 text-sm font-medium leading-snug">
                {liveState.kind === "active_good" ? (
                  <span>
                    <strong>{CAL_UI.liveNow[lang]}</strong> · {slotCopyFor(liveState.slot.code).name[lang]} ·{" "}
                    <span className="tabular-nums">{CAL_UI.minLeft(liveState.minsLeft)[lang]}</span>
                  </span>
                ) : liveState.kind === "active_blocked" ? (
                  <span>
                    <strong>{CAL_UI.liveNow[lang]}</strong> · {slotCopyFor(liveState.slot.code).name[lang]} ·{" "}
                    <span className="tabular-nums">{CAL_UI.minLeft(liveState.minsLeft)[lang]}</span>
                    {liveState.nextGood ? (
                      <span className="ml-1.5 opacity-85">
                        ({CAL_UI.nextGood[lang]}: {fmtTime(liveState.nextGood.start, clockFmt)})
                      </span>
                    ) : null}
                  </span>
                ) : liveState.kind === "upcoming_good" ? (
                  <span>
                    <strong>{CAL_UI.nextGood[lang]}</strong> · {slotCopyFor(liveState.slot.code).name[lang]} at{" "}
                    <span className="tabular-nums">{fmtTime(liveState.slot.start, clockFmt)}</span> (
                    {CAL_UI.inMins(liveState.minsUntil)[lang]})
                  </span>
                ) : (
                  <span>{CAL_UI.dayComplete[lang]}</span>
                )}
              </div>
            </div>
            {todayRecord?.sunrise && todayRecord?.sunset ? (
              <span className="t-meta shrink-0 tabular-nums opacity-85">
                ☀ {fmtTime(todayRecord.sunrise, clockFmt)} – {fmtTime(todayRecord.sunset, clockFmt)}
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Mobile Event Type Pills (hidden on lg desktop where Left Rail takes over) */}
      <div
        role="tablist"
        aria-label="Event type"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:hidden"
        data-testid="event-type-pills"
      >
        {EVENT_TYPES.map((ev) => {
          const active = ev.id === eventType;
          return (
            <button
              key={ev.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setEventType(ev.id);
                setExpandedSlotId(null);
              }}
              data-testid={`event-pill-${ev.id}`}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-semibold transition-all",
                active
                  ? "bg-ink text-paper shadow-card"
                  : "bg-paper text-ink-secondary ring-1 ring-line hover:bg-sunken hover:text-ink",
              )}
            >
              {ev.label[lang]}
            </button>
          );
        })}
      </div>

      {/* Main Responsive Cal.com 3-Column Split (Desktop >=1024px) / Vertical Stack (Mobile) */}
      <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN (Desktop): Event Type Rail + Selected Day Verdict + Locked Moments */}
        <aside className="hidden space-y-4 lg:col-span-3 lg:block">
          <nav
            aria-label="Event types"
            className="rounded-[var(--radius-card)] bg-paper p-2.5 shadow-card ring-1 ring-line"
            data-testid="event-type-rail"
          >
            <div className="space-y-1">
              {EVENT_TYPES.map((ev) => {
                const active = ev.id === eventType;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setEventType(ev.id);
                      setExpandedSlotId(null);
                    }}
                    data-testid={`event-rail-${ev.id}`}
                    className={cn(
                      "w-full rounded-2xl px-3 py-2.5 text-left transition-all",
                      active
                        ? "bg-gold-wash text-ink ring-1 ring-cal-gold-border"
                        : "text-ink-secondary hover:bg-sunken/70 hover:text-ink",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{ev.label[lang]}</span>
                      {active ? <Check size={15} weight="bold" className="text-gold-text" aria-hidden /> : null}
                    </div>
                    <p className="t-meta mt-0.5 line-clamp-2">{ev.shortRule[lang]}</p>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Locked Moments on Desktop Left Rail */}
          {lockedListSection}
        </aside>

        {/* CENTER COLUMN: Month Availability Calendar + Collapsible Vedic Specs */}
        <div className="space-y-4 lg:col-span-5">
          <section
            className="rounded-[var(--radius-card)] bg-paper p-4 shadow-card ring-1 ring-line"
            data-testid="month-calendar-card"
          >
            {/* Month Header + Nav */}
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="t-h2">{monthLabel(activeMonth, lang, true)}</h2>
                <p className="t-meta mt-0.5 tabular-nums">
                  <strong className="text-cal-gold-ink">{peakDays.length}</strong> {CAL_UI.peakDays[lang]}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {nextPeakDay && nextPeakDay.date !== selectedDay?.date ? (
                  <button
                    type="button"
                    onClick={() => jumpToDate(nextPeakDay.date)}
                    data-testid="next-peak-btn"
                    className="mr-1 inline-flex min-h-9 items-center gap-1 rounded-full bg-cal-gold-bg px-3 text-meta font-semibold text-cal-gold-ink ring-1 ring-cal-gold-border transition hover:brightness-95"
                  >
                    <Sparkle size={12} weight="fill" aria-hidden />
                    <span>
                      {CAL_UI.nextPeak[lang]}: {shortDate(nextPeakDay.date, lang)}
                    </span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setMonth(shiftMonth(activeMonth, -1))}
                  aria-label={CAL_UI.prevMonth[lang]}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition hover:bg-sunken hover:text-ink"
                >
                  <CaretLeft size={18} weight="bold" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => setMonth(shiftMonth(activeMonth, 1))}
                  aria-label={CAL_UI.nextMonth[lang]}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary ring-1 ring-line transition hover:bg-sunken hover:text-ink"
                >
                  <CaretRight size={18} weight="bold" aria-hidden />
                </button>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="mt-4 grid grid-cols-7 gap-1 text-center">
              {CAL_UI.weekdays[lang].map((wd) => (
                <div key={wd} className="t-meta py-1 font-semibold">
                  {wd}
                </div>
              ))}
            </div>

            {/* Month Grid */}
            <div className="mt-1 grid grid-cols-7 gap-1.5" role="grid" aria-label={monthLabel(activeMonth, lang, true)}>
              {calendarCells.map((cell, idx) => {
                if (!cell) return <div key={`blank-${idx}`} className="h-12" aria-hidden />;
                const rec = cell.rec;
                const isSelected = selectedDay?.date === cell.iso;
                const isToday = cell.iso === todayIso;
                const isLockedPro = !rec && Boolean(resp?.locked);
                const tier: CalDayTier = rec
                  ? (rec.event_tiers?.[eventType] ?? (rec.tone === "supportive" ? "peak" : rec.tone === "rest" ? "avoid" : "neutral"))
                  : "neutral";
                const hasFestival = Boolean(rec?.festival_info);
                const hasUserLock = lockedMoments.some((l) => l.eventDate === cell.iso);

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      if (isLockedPro) {
                        openPaywall("calendar");
                        return;
                      }
                      if (rec) {
                        setSelectedDate(cell.iso);
                        setExpandedSlotId(null);
                      }
                    }}
                    disabled={!rec && !isLockedPro}
                    aria-pressed={isSelected}
                    data-testid={`cal-day-${cell.iso}`}
                    className={cn(
                      "relative flex min-h-12 flex-col items-center justify-center rounded-2xl text-sm font-semibold tabular-nums transition-all",
                      isSelected
                        ? "bg-ink text-paper shadow-card"
                        : isLockedPro
                          ? "bg-canvas/60 text-ink-tertiary/60 hover:bg-sunken"
                          : tier === "peak"
                            ? "bg-cal-gold-bg text-cal-gold-ink ring-1 ring-cal-gold-border hover:brightness-95"
                            : tier === "good"
                              ? "bg-cal-good-bg/75 text-cal-good-ink ring-1 ring-cal-good-border/60 hover:brightness-95"
                              : tier === "caution" || tier === "avoid"
                                ? "bg-cal-caution-bg/70 text-cal-caution-ink hover:brightness-95"
                                : "bg-canvas text-ink hover:bg-sunken",
                      isToday && !isSelected && "ring-2 ring-gold-accent",
                    )}
                  >
                    <span>{cell.dayNum}</span>
                    {/* Semantic availability & sacred dots */}
                    <span className="mt-0.5 flex items-center gap-0.5">
                      {!isLockedPro && rec ? (
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            isSelected
                              ? "bg-paper"
                              : tier === "peak"
                                ? "bg-cal-gold-dot"
                                : tier === "good"
                                  ? "bg-cal-good-dot"
                                  : tier === "caution" || tier === "avoid"
                                    ? "bg-cal-caution-dot"
                                    : "bg-line-strong",
                          )}
                        />
                      ) : null}
                      {hasFestival ? (
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", isSelected ? "bg-cal-gold-dot" : "bg-cal-sacred-dot")}
                        />
                      ) : null}
                      {hasUserLock ? (
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", isSelected ? "bg-cal-good-dot" : "bg-gold-accent")}
                        />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Compact Legend */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <div className="flex flex-wrap items-center gap-3 text-meta text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-cal-gold-dot" aria-hidden />
                  {CAL_UI.legendPeak[lang]}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-cal-good-dot" aria-hidden />
                  {CAL_UI.legendGood[lang]}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-cal-caution-dot" aria-hidden />
                  {CAL_UI.legendCaution[lang]}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-cal-sacred-dot" aria-hidden />
                  {CAL_UI.legendSacred[lang]}
                </span>
              </div>
            </div>

            {/* Free-tier Pro Unlock Banner */}
            {resp?.locked ? (
              <div className="mt-4 rounded-2xl bg-gold-wash/80 p-3.5 ring-1 ring-cal-gold-border">
                <p className="text-sm font-semibold text-ink">{CAL_UI.proBannerTitle[lang]}</p>
                <p className="t-meta mt-0.5 text-ink-secondary">{CAL_UI.proBannerBody[lang]}</p>
                <Button variant="primary" className="mt-3 w-full" onClick={() => openPaywall("calendar")}>
                  {CAL_UI.proCta[lang]}
                </Button>
              </div>
            ) : null}
          </section>

          {/* Collapsible Plain-Language Vedic Specs Drawer (Desktop Center Column) */}
          {selectedDay ? (
            <div className="hidden lg:block">
              <VedicSpecsDrawer day={selectedDay} clockFmt={clockFmt} lang={lang} />
            </div>
          ) : null}
        </div>

        {/* RIGHT COLUMN: Selected Day Verdict + Bookable Muhurta Slots (Cal.com [Time]+[Confirm] Split) */}
        <section
          className="rounded-[var(--radius-card)] bg-paper p-4 shadow-card ring-1 ring-line lg:col-span-4"
          data-testid="slots-column"
        >
          {selectedDay ? (
            <>
              {/* Selected Date Header & 12h/24h Toggle */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="t-h2">{shortDate(selectedDay.date, lang)}</h2>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-meta font-semibold",
                        selectedTier === "peak"
                          ? "bg-cal-gold-bg text-cal-gold-ink"
                          : selectedTier === "good"
                            ? "bg-cal-good-bg text-cal-good-ink"
                            : selectedTier === "caution" || selectedTier === "avoid"
                              ? "bg-cal-caution-bg text-cal-caution-ink"
                              : "bg-sunken text-ink-secondary",
                      )}
                    >
                      {tierBadgeLabel(selectedTier, lang)} · <span className="tabular-nums">{selectedScore}/100</span>
                    </span>
                  </div>
                  {selectedDay.festival_info ? (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-cal-sacred-bg px-2.5 py-0.5 text-meta font-semibold text-cal-sacred-ink">
                      <Sparkle size={12} weight="fill" aria-hidden />
                      {selectedDay.festival_info.name[lang]}
                    </p>
                  ) : null}
                </div>

                {/* 12h / 24h Clock Format Segmented Control */}
                <div
                  className="inline-flex shrink-0 rounded-full bg-sunken p-0.5 ring-1 ring-line"
                  role="group"
                  aria-label="Clock format"
                >
                  {(["12h", "24h"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => toggleClockFmt(f)}
                      data-testid={`clock-${f}`}
                      className={cn(
                        "min-h-8 rounded-full px-2.5 text-meta font-semibold transition",
                        clockFmt === f ? "bg-paper text-ink shadow-card" : "text-ink-tertiary hover:text-ink",
                      )}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {/* Plain-language day verdict */}
              <p className="t-muted mt-2.5 rounded-2xl bg-canvas px-3 py-2.5 ring-1 ring-line">
                {plainVerdict(selectedDay, eventType, lang)}
              </p>

              {/* Intraday personal rhythm shift note */}
              {selectedDay.shift_kind && selectedDay.shift_time ? (
                <p
                  data-testid="intraday-shift-note"
                  className="mt-2 rounded-2xl bg-gold-wash/75 px-3 py-2 text-meta font-semibold text-cal-gold-ink ring-1 ring-cal-gold-border"
                >
                  {intradayShiftNote(
                    selectedDay.shift_kind,
                    fmtTime(selectedDay.shift_time, clockFmt),
                    lang,
                  )}
                </p>
              ) : null}

              {/* Personal Rest Day Honest Card */}
              {selectedDay.rest_day ? (
                <div
                  data-testid="rest-day-card"
                  className="mt-3 rounded-2xl bg-cal-caution-bg/55 px-3.5 py-3 ring-1 ring-cal-caution-border"
                >
                  <p className="text-sm font-semibold text-cal-caution-ink">{CAL_UI.restDayTitle[lang]}</p>
                  <p className="t-meta mt-1 text-cal-caution-ink/90">{CAL_UI.restDayBody[lang]}</p>
                  {selectedDay.next_good_date ? (
                    <button
                      type="button"
                      onClick={() => jumpToDate(selectedDay.next_good_date!)}
                      data-testid="rest-day-jump-btn"
                      className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-paper px-3 text-meta font-semibold text-ink shadow-card ring-1 ring-line transition hover:bg-sunken"
                    >
                      <span>
                        {CAL_UI.restDayJump[lang]} ({shortDate(selectedDay.next_good_date, lang)})
                      </span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              {/* Slots subheader + Excluded windows toggle */}
              <div className="mt-4 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">{CAL_UI.slotsTitle[lang]}</h3>
                {blockedSlots.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowBlocked((v) => !v)}
                    data-testid="toggle-blocked-btn"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-canvas px-3 text-meta font-semibold text-ink-secondary ring-1 ring-line transition hover:bg-sunken hover:text-ink"
                  >
                    {showBlocked ? (
                      <EyeSlash size={14} weight="regular" aria-hidden />
                    ) : (
                      <Eye size={14} weight="regular" aria-hidden />
                    )}
                    <span>{showBlocked ? CAL_UI.hideBlocked[lang] : CAL_UI.showBlocked[lang]}</span>
                  </button>
                ) : null}
              </div>

              {/* Bookable Personal Windows */}
              <div className="mt-3 space-y-2">
                {bookableSlots.length === 0 ? (
                  selectedDay.rest_day ? null : (
                    <p className="t-meta py-4 text-center">{CAL_UI.noSlots[lang]}</p>
                  )
                ) : (
                  bookableSlots.map((slot) => {
                    const isBest = slot.id === bestSlotIdForEvent;
                    const isExpanded = expandedSlotId === slot.id;
                    const isLocked = lockedKeySet.has(`${selectedDay.date}|${slot.start}|${slot.end}`);
                    const slotCopy = slotCopyFor(slot.code);
                    const rangeLabel = fmtRange(slot.start, slot.end, clockFmt);

                    return (
                      <div key={slot.id} className="space-y-1.5">
                        {isExpanded && !isLocked ? (
                          /* Cal.com Signature [Time] + [Confirm] Split */
                          <div className="grid grid-cols-2 gap-2" data-testid={`slot-split-${slot.id}`}>
                            <button
                              type="button"
                              onClick={() => setExpandedSlotId(null)}
                              className="flex min-h-[54px] flex-col items-start justify-center rounded-2xl bg-sunken px-3.5 py-2 text-left ring-1 ring-line-strong"
                            >
                              <span className="text-sm font-semibold text-ink tabular-nums">{rangeLabel}</span>
                              <span className="t-meta truncate">{slotCopy.name[lang]}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingSlot(slot)}
                              data-testid={`slot-confirm-${slot.id}`}
                              className="flex min-h-[54px] items-center justify-center gap-1.5 rounded-2xl bg-gold-button px-4 text-sm font-semibold text-white shadow-card transition hover:brightness-105 active:scale-[0.98]"
                            >
                              <Check size={16} weight="bold" aria-hidden />
                              <span>{CAL_UI.confirm[lang]}</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (isLocked) return;
                              setExpandedSlotId(slot.id);
                            }}
                            data-testid={`slot-row-${slot.id}`}
                            className={cn(
                              "flex min-h-[54px] w-full flex-col rounded-2xl px-3.5 py-2.5 text-left transition-all",
                              isLocked
                                ? "bg-cal-good-bg/50 ring-1 ring-cal-good-border"
                                : isBest
                                  ? "bg-cal-gold-bg/55 ring-1 ring-cal-gold-border hover:bg-cal-gold-bg/85"
                                  : "bg-canvas ring-1 ring-line hover:bg-sunken hover:ring-line-strong",
                            )}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-sm font-semibold text-ink tabular-nums">
                                <Clock size={15} weight="duotone" className="shrink-0 text-gold-text" aria-hidden />
                                <span>{rangeLabel}</span>
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {isLocked ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-cal-good-bg px-2.5 py-0.5 text-meta font-semibold text-cal-good-ink">
                                    <Check size={11} weight="bold" aria-hidden />
                                    {CAL_UI.locked[lang]}
                                  </span>
                                ) : isBest ? (
                                  <span className="rounded-full bg-gold-button px-2.5 py-0.5 text-meta font-semibold text-white">
                                    {CAL_UI.bestBadge[lang]}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            <div className="mt-1 flex w-full items-baseline justify-between gap-2">
                              <span className="text-meta font-semibold text-ink-secondary">{slotCopy.name[lang]}</span>
                              <span className="t-meta tabular-nums">{slot.score}/100</span>
                            </div>
                            <p className="t-meta mt-0.5">{slotCopy.reason[lang]}</p>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Blocked / Caution Windows (revealed via Show blocked toggle — never bookable) */}
                {showBlocked && blockedSlots.length > 0 ? (
                  <div className="mt-3 space-y-2 border-t border-line pt-3" data-testid="blocked-slots-list">
                    {blockedSlots.map((slot) => {
                      const slotCopy = slotCopyFor(slot.code);
                      const isSoftCaution = slot.severity === "caution" || slot.code === "gulika";
                      return (
                        <div
                          key={slot.id}
                          className={cn(
                            "rounded-2xl px-3.5 py-2.5 ring-1",
                            isSoftCaution
                              ? "bg-sunken/70 ring-line"
                              : "bg-cal-caution-bg/45 ring-cal-caution-border/60",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "text-sm font-semibold tabular-nums",
                                isSoftCaution ? "text-ink-secondary" : "text-cal-caution-ink line-through",
                              )}
                            >
                              {fmtRange(slot.start, slot.end, clockFmt)}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-meta font-semibold",
                                isSoftCaution
                                  ? "bg-paper text-ink-secondary ring-1 ring-line"
                                  : "bg-cal-caution-bg text-cal-caution-ink",
                              )}
                            >
                              {slotCopy.name[lang]}
                            </span>
                          </div>
                          <p className={cn("t-meta mt-1", isSoftCaution ? "text-ink-secondary" : "text-cal-caution-ink/90")}>
                            {slotCopy.reason[lang]}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </section>
      </div>

      {/* Mobile Locked Moments + Collapsible Vedic Specs (shown below slots on mobile) */}
      <div className="space-y-4 lg:hidden">
        {lockedListSection}
        {selectedDay ? <VedicSpecsDrawer day={selectedDay} clockFmt={clockFmt} lang={lang} /> : null}
      </div>

      {/* 1-Tap Lock Micro-Sheet */}
      <LockMomentSheet
        open={Boolean(confirmingSlot)}
        onClose={() => setConfirmingSlot(null)}
        slot={confirmingSlot}
        dateIso={selectedDay?.date ?? todayIso}
        dateLabel={selectedDay ? shortDate(selectedDay.date, lang) : ""}
        timezone={zone}
        timezoneVerified={Boolean(resp?.zone)}
        city={pack?.locationLabel || undefined}
        eventType={eventType}
        clockFmt={clockFmt}
        lang={lang}
        saving={savingLock}
        onConfirm={handleLockConfirm}
        onToast={triggerToast}
      />

      {/* Crisp floating feedback toast */}
      {toast ? (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-sm rounded-full bg-ink px-4 py-2.5 text-center text-sm font-medium text-paper shadow-float"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}

export default function CalendarPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pb-6">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-[var(--radius-card)]" />
        </div>
      }
    >
      <CalendarSchedulerInner />
    </Suspense>
  );
}
