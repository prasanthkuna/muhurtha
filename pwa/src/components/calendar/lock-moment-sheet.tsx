"use client";

import { useEffect, useState } from "react";
import { Bell, CalendarPlus, CheckCircle } from "@phosphor-icons/react";
import { Sheet, SheetHeader } from "@/components/ui/sheet";
import { ShareCardButton } from "@/components/share/share-button";
import { Button } from "@/components/ui/button";
import type { CalEventType, CalSlot } from "@/lib/bond";
import { CAL_UI, EVENT_TYPES, slotCopyFor, type CalLang } from "@/lib/calendar-copy";
import { buildMuhurtaIcs, downloadIcsFile, fmtRange, type ClockFmt } from "@/lib/calendar-ics";
import { deviceActive, enablePush, pushDeviceStatus } from "@/lib/web-push";
import { useAppData } from "@/context/app-data-context";
import { reminderAvailability } from "@/lib/notification-reminders";

export type LockConfirmPayload = {
  slot: CalSlot;
  note: string;
  remind20m: boolean;
  remindEvening: boolean;
};

export function LockMomentSheet({
  open,
  onClose,
  slot,
  dateIso,
  dateLabel,
  timezone,
  timezoneVerified,
  city,
  eventType,
  clockFmt,
  lang,
  saving,
  onConfirm,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  slot: CalSlot | null;
  dateIso: string;
  dateLabel: string;
  timezone: string;
  timezoneVerified?: boolean;
  city?: string;
  eventType: CalEventType;
  clockFmt: ClockFmt;
  lang: CalLang;
  saving: boolean;
  onConfirm: (payload: LockConfirmPayload) => Promise<void> | void;
  onToast: (msg: string) => void;
}) {
  const {userId,profileTimezone}=useAppData();
  const [note,setNote]=useState("");
  const [remind20m,setRemind20m]=useState(false);
  const [remindEvening,setRemindEvening]=useState(false);
  const [pushReady,setPushReady]=useState<boolean|null>(null);
  const [permissionBlocked,setPermissionBlocked]=useState(false);
  const [enablingPush,setEnablingPush]=useState(false);
  const [pushError,setPushError]=useState(false);
  const [now,setNow]=useState(Date.now());
  const c=lang==="te"?{title:"ఈ ఈవెంట్ గుర్తులు",evening:"ముందు రోజు సాయంత్రం 7 గంటలకు",before:"ప్రారంభానికి 20 నిమిషాల ముందు",choice:"రెండూ ఆఫ్‌లో ఉంటే ఈవెంట్ సేవ్ అవుతుంది; అలర్ట్ రాదు.",privacy:"లాక్ స్క్రీన్‌పై ఈవెంట్ వివరాలు కనిపించవు. నిశ్శబ్ద సమయం, పాజ్ వర్తిస్తాయి.",expired:"ఈ గుర్తు సమయం దాటింది లేదా టైమ్ జోన్ నిర్ధారణ కాలేదు.",activate:"ఈవెంట్ గుర్తుల కోసం అనుమతి ఇవ్వండి",failed:"అలర్ట్లు ఆన్ అయ్యాయని నిర్ధారణ కాలేదు. మళ్లీ ప్రయత్నించండి లేదా అన్ని గుర్తులు ఆఫ్ చేయండి.",blocked:"ఫోన్ లేదా బ్రౌజర్‌లో నోటిఫికేషన్లు అందుబాటులో లేవు. గుర్తులు ఆఫ్ చేసి సేవ్ చేసుకోవచ్చు లేదా .ics డౌన్‌లోడ్ చేయండి.",ready:"ఈ ఫోన్‌లో ఈవెంట్ గుర్తులకు అనుమతి ఉంది. సేవ్ చేసిన తర్వాత మాత్రమే గుర్తు వస్తుంది.",calendar:"క్యాలెండర్ ఫైల్‌లో ఎంచుకున్న గుర్తులు ఉంటాయి; దిగుమతి చేసిన తర్వాత ఫోన్ సెట్టింగ్స్ వర్తిస్తాయి."}:lang==="hi"?{title:"इस कार्यक्रम के रिमाइंडर",evening:"एक दिन पहले शाम 7 बजे",before:"शुरू होने से 20 मिनट पहले",choice:"दोनों बंद हों तो कार्यक्रम सेव होगा, अलर्ट नहीं आएगा।",privacy:"लॉक स्क्रीन पर कार्यक्रम का विवरण नहीं दिखेगा। शांत घंटे और विराम लागू हैं।",expired:"रिमाइंडर का समय बीत गया या समय क्षेत्र की पुष्टि नहीं हुई।",activate:"कार्यक्रम रिमाइंडर की अनुमति दें",failed:"अलर्ट चालू होने की पुष्टि नहीं हुई। फिर कोशिश करें या दोनों रिमाइंडर बंद करें।",blocked:"फ़ोन या ब्राउज़र में नोटिफ़िकेशन उपलब्ध नहीं हैं। रिमाइंडर बंद करके सेव करें या .ics डाउनलोड करें।",ready:"इस डिवाइस पर कार्यक्रम रिमाइंडर की अनुमति है। सेव करने के बाद ही याद दिलाई जाएगी।",calendar:"कैलेंडर फ़ाइल में चुने रिमाइंडर हैं; इम्पोर्ट के बाद फ़ोन की सेटिंग्स लागू होंगी।"}:{title:"Reminders for this event",evening:"Previous evening at 7 PM",before:"20 minutes before the start",choice:"Leave both off to save the event without alerts.",privacy:"Lock-screen alerts hide event details. Quiet hours and pause apply.",expired:"This reminder time has passed or the time zone is not verified.",activate:"Allow event reminders",failed:"Couldn't confirm alerts. Try again or turn both reminders off.",blocked:"Notifications aren't available on this device. Save without reminders or download .ics.",ready:"This device can receive event reminders once the event is saved.",calendar:"The calendar file includes your selected alarms; your calendar's settings apply after import."};
  const eligibility=reminderAvailability(dateIso,slot?.start,timezoneVerified?timezone:undefined,now);
  const selected=remind20m||remindEvening;
  useEffect(()=>{
    if(!open)return;
    setNow(Date.now());setNote("");setRemind20m(false);setRemindEvening(false);setPushReady(null);setPushError(false);
    let alive=true;
    void pushDeviceStatus().then(s=>{if(alive){setPushReady(deviceActive(s)&&s.prefs.events);setPermissionBlocked(!s.supported||s.permission==="denied");}});
    const interval=window.setInterval(()=>setNow(Date.now()),30_000);
    return ()=>{alive=false;clearInterval(interval);};
  },[open,slot?.id,userId]);
  useEffect(()=>{
    if(!eligibility.before20)setRemind20m(false);
    if(!eligibility.previousEvening)setRemindEvening(false);
  },[eligibility.before20,eligibility.previousEvening]);

  if (!slot) return null;

  const slotCopy = slotCopyFor(slot.code);
  const eventDef = EVENT_TYPES.find((e) => e.id === eventType) ?? EVENT_TYPES[0]!;
  const rangeStr = fmtRange(slot.start, slot.end, clockFmt);
  const resolvedTitle = note.trim() || `${eventDef.label[lang]} · ${slotCopy.name[lang]}`;

  const handleEnablePush=async()=>{
    if(!userId||enablingPush)return;
    setEnablingPush(true);setPushError(false);
    try{
      await enablePush(lang,profileTimezone,{purpose:"events",userId});
      const s=await pushDeviceStatus();
      if(!deviceActive(s)||!s.prefs.events)throw new Error();
      setPushReady(true);
    }catch(e){
      setPushReady(false);setPushError(true);
      if(e instanceof Error&&(e.message==="denied"||e.message==="unsupported"))setPermissionBlocked(true);
    }finally{setEnablingPush(false);}
  };

  const handleIcs = () => {
    const ics = buildMuhurtaIcs({
      uid: `muhurtha-${dateIso}-${slot.id}`,
      title: resolvedTitle,
      description: `${slotCopy.name[lang]} (${rangeStr}) — ${slotCopy.reason[lang]}\nScheduled with Muhūrta`,
      date: dateIso,
      start: slot.start,
      end: slot.end,
      timezone,
      alarmMinutes: remind20m && eligibility.before20 ? 20 : 0,
      eveningAlarmUtc: remindEvening ? eligibility.eveningUtc : undefined,
    });
    downloadIcsFile(`muhurtha-${dateIso}-${slot.code}.ics`, ics);
    onToast(CAL_UI.icsReady[lang]);
  };

  return (
    <Sheet open={open} onClose={onClose} testId="lock-moment-sheet" label={CAL_UI.lockTitle[lang]}>
      <SheetHeader
        eyebrow={`${dateLabel} · ${rangeStr}`}
        title={CAL_UI.lockTitle[lang]}
      />

      <div className="space-y-4 pb-2">
        {/* Selected slot summary pill */}
        <div className="rounded-2xl bg-sunken px-3.5 py-3 ring-1 ring-line">
          <div className="flex items-center justify-between gap-2">
            <span className="t-h3 text-ink">{slotCopy.name[lang]}</span>
            <span className="rounded-full bg-gold-wash px-2.5 py-0.5 text-meta font-semibold text-gold-text tabular-nums">
              {slot.score}/100
            </span>
          </div>
          <p className="t-muted mt-1">{slotCopy.reason[lang]}</p>
        </div>

        {/* Optional short label (16px+ text-base to prevent iOS zoom) */}
        <div>
          <label htmlFor="muhurta-lock-note" className="t-meta block font-medium text-ink-secondary">
            {CAL_UI.noteLabel[lang]}
          </label>
          <input
            id="muhurta-lock-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={100}
            placeholder={CAL_UI.notePlaceholder[lang]}
            className="mt-1.5 w-full min-h-11 rounded-2xl bg-canvas px-3.5 py-2.5 text-base text-ink ring-1 ring-line-strong placeholder:text-ink-tertiary focus:outline-none focus:ring-2 focus:ring-gold-accent"
          />
        </div>

        <fieldset className="rounded-2xl bg-canvas px-3.5 py-3 ring-1 ring-line">
          <legend className="px-1 text-sm font-semibold text-ink">{c.title}</legend>
          <p className="mb-2 text-xs leading-relaxed text-ink-secondary">{c.choice}</p>
          {([{label:c.before,checked:remind20m,available:eligibility.before20,set:setRemind20m,key:"20m"},
              {label:c.evening,checked:remindEvening,available:eligibility.previousEvening,set:setRemindEvening,key:"evening"}]).map(opt=>
            <label key={opt.key} className="flex min-h-11 items-center gap-3 py-2 border-t border-line/60 text-sm font-medium text-ink">
              <input type="checkbox" checked={opt.checked} disabled={!opt.available||saving} onChange={e=>opt.set(e.target.checked)} className="h-5 w-5 shrink-0 accent-gold-accent" data-testid={`event-reminder-${opt.key}`}/>
              <Bell size={18} className="shrink-0 text-gold-text" aria-hidden/><span className="flex-1">{opt.label}</span>
            </label>
          )}
          {(!eligibility.before20||!eligibility.previousEvening)?<p className="mt-1 text-xs text-ink-tertiary">{c.expired}</p>:null}
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{c.privacy}</p>
          {selected&&pushReady!==true?<div className="mt-3 border-t border-line pt-3 space-y-2">
            {permissionBlocked?<p role="alert" className="text-sm text-warning-ink">{c.blocked}</p>:<>
              <button type="button" disabled={enablingPush||pushReady===null} onClick={()=>void handleEnablePush()} className="min-h-11 w-full rounded-xl bg-gold-wash px-3 py-2 text-sm font-semibold text-gold-text disabled:opacity-60">{c.activate}</button>
              {pushError?<p role="alert" className="text-sm text-warning-ink">{c.failed}</p>:null}
            </>}
          </div>:null}
          {selected&&pushReady===true?<p role="status" className="mt-2 flex gap-1.5 text-xs text-success-ink"><CheckCircle size={15} weight="fill" aria-hidden/>{c.ready}</p>:null}
        </fieldset>

        {/* Primary Lock CTA */}
        <Button
          variant="primary"
          className="w-full"
          disabled={saving || (selected && pushReady!==true)}
          onClick={() => {
            const fresh=reminderAvailability(dateIso,slot.start,timezoneVerified?timezone:undefined);
            if((remind20m&&!fresh.before20)||(remindEvening&&!fresh.previousEvening)){setNow(Date.now());return;}
            void onConfirm({slot,note:resolvedTitle,remind20m,remindEvening});
          }}
          data-testid="confirm-lock-moment"
        >
          {saving ? CAL_UI.saving[lang] : CAL_UI.lockCta[lang]}
        </Button>

        {/* Secondary actions: .ics & Share */}
        {selected?<p className="text-xs leading-relaxed text-ink-secondary">{c.calendar}</p>:null}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleIcs}
            data-testid="download-ics-btn"
            className="btn-share w-full hover:border-gold-accent/50 hover:bg-gold-wash/40 hover:text-gold-text"
          >
            <CalendarPlus size={18} weight="regular" aria-hidden />
            <span>{CAL_UI.addIcs[lang]}</span>
          </button>
          <ShareCardButton
            type="calendar"
            source="calendar"
            label={CAL_UI.shareSlot[lang]}
            className="w-full"
            build={() => ({
              title: eventDef.label[lang],
              value: rangeStr,
              subtitle: [dateLabel, city || timezone].filter(Boolean).join(" · "),
              body: slotCopy.name[lang],
              glyph: "findDate",
              event: { date: dateIso, start: slot.start.padStart(5,"0"), end: slot.end.padStart(5,"0"), timezone, city, intent: eventType },
            })}
          />
        </div>
      </div>
    </Sheet>
  );
}
