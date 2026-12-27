"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Check, Loader2 } from "@/components/celestial/muh-icon";
import { Sheet, SheetHeader } from "@/components/ui/sheet";
import { useLocale } from "@/context/locale-context";
import { useAppData } from "@/context/app-data-context";
import { deviceActive, enablePush, isIosSafariNotStandalone, pushDeviceStatus } from "@/lib/web-push";
import { markPushOfferShown, setPushChoice, shouldOfferPush } from "@/lib/push-default";
import { isChildStage } from "@/lib/life-stage";
import { logProduct } from "@/lib/product-events";

const COPY={
  en:{
    title:"A quiet start to your day",body:"Choose one optional daily reminder at 7 AM in your profile's time zone. Open Muhūrta to read your day's guidance.",privacy:"Your lock screen will not show birth details, family names or personal predictions.",more:"Other alerts stay off unless you turn them on. Saved-event reminders are your choice, and quiet hours are 9:30 PM–6:30 AM.",
    previewTitle:"Muhūrta",preview:"Your daily guidance is ready to view.",allow:"Allow 7 AM reminder",later:"Not now",on:"Daily reminder enabled",onBody:"You can change the time, choose other alerts or turn reminders off in Settings.",blocked:"Notifications are blocked in your browser. You can allow them in browser or phone settings.",failed:"Couldn't enable the reminder. Nothing has been confirmed; please try again.",done:"Done",settings:"Settings",
    iosTitle:"Add Muhūrta to your Home Screen",iosBody:"On iPhone or iPad, use Safari Share → Add to Home Screen. Then open Muhūrta from there and choose notifications in Settings. Adding it does not turn notifications on.",
  },
  te:{
    title:"మీ రోజు ప్రశాంతంగా మొదలవ్వాలి",body:"మీ ప్రొఫైల్ సమయం ప్రకారం ఉదయం 7 గంటలకు రోజుకు ఒక గుర్తు పెట్టుకోవచ్చు. ఆ రోజు సూచనలు చూడటానికి ముహూర్త తెరవండి.",privacy:"లాక్ స్క్రీన్ మీద జన్మ వివరాలు, కుటుంబ సభ్యుల పేర్లు లేదా వ్యక్తిగత ఫలితాలు కనిపించవు.",more:"మీరు ఆన్ చేస్తేనే ఇతర అలర్ట్లు వస్తాయి. ఈవెంట్ గుర్తులు మీ ఇష్టం. రాత్రి 9:30 నుంచి ఉదయం 6:30 వరకు నిశ్శబ్ద సమయం.",
    previewTitle:"Muhūrta",preview:"ఈ రోజు సూచనలు చూడండి.",allow:"ఉదయం 7 గంటల గుర్తు పెట్టండి",later:"ఇప్పుడు వద్దు",on:"రోజువారీ గుర్తు ఆన్ అయింది",onBody:"సెట్టింగ్స్‌లో సమయం మార్చవచ్చు, ఇతర అలర్ట్లు ఎంచుకోవచ్చు లేదా గుర్తులు ఆపవచ్చు.",blocked:"బ్రౌజర్‌లో నోటిఫికేషన్లు బ్లాక్ అయ్యాయి. ఫోన్ లేదా బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతి ఇవ్వండి.",failed:"గుర్తు ఆన్ అయిందని నిర్ధారణ కాలేదు. మళ్లీ ప్రయత్నించండి.",done:"పూర్తయింది",settings:"సెట్టింగ్స్",
    iosTitle:"ముహూర్తను హోమ్ స్క్రీన్‌కు జోడించండి",iosBody:"iPhone లేదా iPad లో Safari Share → Add to Home Screen ఎంచుకోండి. అక్కడి నుంచి ముహూర్త తెరిచి సెట్టింగ్స్‌లో నోటిఫికేషన్లు ఎంచుకోండి. యాప్ జోడించినంత మాత్రాన అలర్ట్లు ఆన్ కావు.",
  },
  hi:{
    title:"दिन की शांत शुरुआत",body:"अपने प्रोफ़ाइल के समय क्षेत्र में सुबह 7 बजे एक वैकल्पिक दैनिक रिमाइंडर चुनें। आज का मार्गदर्शन देखने के लिए मुहूर्त खोलें।",privacy:"लॉक स्क्रीन पर जन्म विवरण, परिवार के नाम या व्यक्तिगत भविष्यवाणियाँ नहीं दिखेंगी।",more:"अन्य अलर्ट तभी आएँगे जब आप उन्हें चालू करें। कार्यक्रम के रिमाइंडर आपकी पसंद हैं। रात 9:30 से सुबह 6:30 तक शांत समय है।",
    previewTitle:"Muhūrta",preview:"आज का मार्गदर्शन देखने के लिए खोलें।",allow:"सुबह 7 बजे का रिमाइंडर चालू करें",later:"अभी नहीं",on:"दैनिक रिमाइंडर चालू है",onBody:"सेटिंग्स में समय बदलें, अन्य अलर्ट चुनें या रिमाइंडर बंद करें।",blocked:"ब्राउज़र में नोटिफ़िकेशन बंद हैं। फ़ोन या ब्राउज़र सेटिंग्स में अनुमति दें।",failed:"रिमाइंडर चालू होने की पुष्टि नहीं हुई। फिर कोशिश करें।",done:"हो गया",settings:"सेटिंग्स",
    iosTitle:"मुहूर्त को होम स्क्रीन पर जोड़ें",iosBody:"iPhone या iPad पर Safari Share → Add to Home Screen चुनें। फिर वहाँ से मुहूर्त खोलकर सेटिंग्स में रिमाइंडर चुनें। ऐप जोड़ने से अपने आप अलर्ट चालू नहीं होते।",
  }
} as const;

export function PushDefaultCard() {
  const pathname=usePathname(), {locale}=useLocale();
  const {userId,views,loading,preparing,activeChartProfileId,activeLifeStage,profileTimezone}=useAppData();
  const lang=locale==="te"||locale==="hi"?locale:"en", c=COPY[lang];
  const [schedule,setSchedule]=useState({time:"07:00",quietStart:"21:30",quietEnd:"06:30"});
  const [state,setState]=useState<"hidden"|"offer"|"ios"|"busy"|"on"|"blocked"|"failed">("hidden");
  useEffect(()=>{ setState("hidden"); },[userId]);
  useEffect(()=>{
    if(!userId || !views || loading || preparing || activeChartProfileId || isChildStage(activeLifeStage) ||
      !["/calendar","/today","/you","/decode","/me"].includes(pathname)) return;
    let alive=true;
    const timer=window.setTimeout(()=>{
      if(document.visibilityState!=="visible" || document.querySelector('[role="dialog"]')) return;
      void shouldOfferPush(userId).then(async ok=>{
        if(!alive||!ok) return;
        const ios=isIosSafariNotStandalone();
        if(!ios){const status=await pushDeviceStatus();if(!alive||!status.statusKnown||!status.serverConfigured||status.prefs.daily)return;setSchedule({time:status.briefLocalTime.slice(0,5),quietStart:status.quietStart.slice(0,5),quietEnd:status.quietEnd.slice(0,5)});}
        markPushOfferShown(userId);
        setState(isIosSafariNotStandalone()?"ios":"offer");
        logProduct("push_prompt_view",{surface:pathname.slice(1)});
      });
    },3500);
    return ()=>{alive=false;window.clearTimeout(timer);};
  },[userId,views,loading,preparing,activeChartProfileId,activeLifeStage,pathname]);
  async function allow(){
    if(!userId||state==="busy")return;
    setState("busy");
    try{
      await enablePush(locale,profileTimezone,{purpose:"daily",userId});
      const verified=await pushDeviceStatus();
      if(!deviceActive(verified)||!verified.prefs.daily) throw new Error("save_failed");
      setPushChoice("on",userId);setState("on");
      logProduct("push_prompt_accept",{surface:pathname.slice(1)});
    }catch(e){
      const code=e instanceof Error?e.message:"failed";
      setState(code==="denied"?"blocked":"failed");
      logProduct("push_prompt_fail",{surface:pathname.slice(1),code});
    }
  }
  function close(){
    if(state==="busy")return;
    if(state==="offer"||state==="ios"||state==="failed")logProduct("push_prompt_later",{surface:pathname.slice(1)});
    setState("hidden");
  }
  if(state==="hidden")return null;
  const standard=schedule.time==="07:00"&&schedule.quietStart==="21:30"&&schedule.quietEnd==="06:30";
  const body=standard?c.body:lang==="te"?`రోజుకు ఒక గుర్తు: మీ ప్రొఫైల్ సమయం ${schedule.time}. ఆ రోజు సూచనలు చూడటానికి ముహూర్త తెరవండి.`:lang==="hi"?`प्रोफ़ाइल समय में रोज़ ${schedule.time} पर एक रिमाइंडर। मार्गदर्शन देखने के लिए मुहूर्त खोलें।`:`One optional daily reminder at ${schedule.time} in your profile time zone. Open Muhūrta for guidance.`;
  const more=standard?c.more:lang==="te"?`ఇతర అలర్ట్లు మీరు ఎంచుకుంటేనే వస్తాయి. నిశ్శబ్ద సమయం ${schedule.quietStart}–${schedule.quietEnd}.`:lang==="hi"?`बाकी अलर्ट आपकी पसंद से। शांत समय ${schedule.quietStart}–${schedule.quietEnd}।`:`Other alerts are opt-in. Quiet hours: ${schedule.quietStart}–${schedule.quietEnd}.`;
  const allowLabel=standard?c.allow:lang==="te"?"రోజువారీ గుర్తు పెట్టండి":lang==="hi"?"दैनिक रिमाइंडर चालू करें":"Allow daily reminder";
  return <Sheet open onClose={close} testId="push-default-card" labelledBy="push-consent-title" lang={lang} tone="canvas">
    <SheetHeader id="push-consent-title" title={state==="on"?c.on:state==="ios"?c.iosTitle:c.title}
      eyebrow={<span className="inline-flex items-center gap-2"><Bell className="h-4 w-4" aria-hidden /> Muhūrta</span>}/>
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-ink-secondary">{state==="on"?c.onBody:state==="ios"?c.iosBody:body}</p>
      {state!=="on"&&state!=="ios"?<>
        <div className="rounded-2xl border border-line bg-paper p-3.5" aria-label={c.preview}>
          <p className="text-xs font-semibold text-ink-tertiary">{c.previewTitle} · {schedule.time}</p>
          <p className="mt-1 text-sm font-medium text-ink">{c.preview}</p>
        </div>
        <p className="text-xs leading-relaxed text-ink-secondary">{c.privacy}</p>
        <p className="text-xs leading-relaxed text-ink-secondary">{more}</p>
      </>:null}
      {state==="failed"||state==="blocked"?<p role="alert" className="rounded-lg bg-warning-wash/50 p-3 text-sm text-warning-ink">{state==="blocked"?c.blocked:c.failed}</p>:null}
      {state==="on"?<div role="status" className="flex gap-2 items-center text-sm font-medium text-success-ink"><Check className="h-4 w-4" aria-hidden/>{c.on}</div>:null}
      {state==="offer"||state==="failed"||state==="busy"?<button type="button" disabled={state==="busy"} onClick={()=>void allow()} data-testid="push-default-allow"
        className="flex w-full min-h-12 items-center justify-center gap-2 rounded-full bg-gold-button px-4 py-3 text-center text-sm font-semibold text-white disabled:opacity-60">
        {state==="busy"?<Loader2 className="h-4 w-4 animate-spin" aria-hidden/>:null}{allowLabel}
      </button>:null}
      {state==="on"||state==="blocked"||state==="ios"?<Link href="/settings#notifications" onClick={close} className="flex min-h-11 items-center justify-center rounded-xl border border-line bg-paper px-3 text-sm font-semibold text-gold-text">{c.settings}</Link>:null}
      <button type="button" disabled={state==="busy"} onClick={close} className="flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-ink-secondary">{state==="on"||state==="blocked"?c.done:c.later}</button>
    </div>
  </Sheet>;
}
