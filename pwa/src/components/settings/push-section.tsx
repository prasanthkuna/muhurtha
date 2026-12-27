"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff, Loader2 } from "@/components/celestial/muh-icon";
import { useAppData } from "@/context/app-data-context";
import { useLocale } from "@/context/locale-context";
import { deviceActive, disablePush, enablePush, isIosSafariNotStandalone, pushDeviceStatus, sendTestPush, updatePushSettings, type PushDeviceStatus, type PushPrefs } from "@/lib/web-push";
import { InstallChip } from "@/components/pwa/install-chip";
import { setPushChoice } from "@/lib/push-default";

const COPY={
  en:{
    title:"Notifications",sub:"Choose what arrives, when, and on which device. No private details on the lock screen.",
    active:"Connected on this device",off:"Not enabled on this device",paused:"Paused",unknown:"Could not verify this device",blocked:"Blocked by your browser or phone settings",unsupported:"This browser does not support alerts",unconfigured:"Notification service is not ready",
    dailyOn:"Enable daily reminder",eventsOn:"Enable saved-event reminders only",disable:"Turn off on this device",retry:"Refresh status",daily:"Daily reminder · once each morning",dailyBody:"A short invitation to view today's guidance. Skipped if already viewed.",
    optional:"Optional alert categories",optionalBody:"All additional topics are off until chosen. The settings apply to your account; turning off a device affects only that device.",
    groups:{
      chapter:"Changes in your life periods",transit:"Planetary movements",caution:"Traditional caution days",ritual:"Festivals and special days",good:"Good time window reminders",rahu:"Rahu Kalam reminders",weekly:"Weekly overview",monthly:"Monthly overview",purpose:"Purpose shortlist reminders",bond:"Relationship insights",child:"Children's chart reminders",friends:"Saved charts and family reminders",events:"Saved-event reminders (only events you choose)",
    },
    schedule:"Timing",brief:"Daily reminder time",quiet:"Quiet hours",from:"From",to:"To",save:"Save times",pause:"Pause for 3 days",resume:"Resume now",pauseNote:"No routine, event or reading-ready notifications while paused. Missed alerts are not replayed.",
    pausedUntil:"Paused until",saved:"Settings saved",failed:"Couldn't confirm the change. Refresh and try again.",test:"Send a test to this device",testOk:"Test accepted for this device. Check your notification shade.",testFail:"The test was not accepted. Check permission and try again.",
    ios:"On iPhone or iPad, add Muhūrta to your Home Screen using Safari, open it, then choose notifications. Installing alone does not enable alerts.",
    enableBody:"The daily option starts at 7 AM by default; event-only sends nothing until you explicitly choose an event reminder. Existing account choices are kept.",invalid:"Choose different quiet-hour start and end times.",quietInfo:"Alerts scheduled during quiet hours may be skipped or delayed. Times use your profile's time zone.",deviceCount:"Active devices",
  },
  te:{
    title:"నోటిఫికేషన్లు",sub:"ఏ గుర్తులు రావాలి, ఎప్పుడు రావాలి, ఏ ఫోన్‌లో రావాలో మీరే ఎంచుకోండి. లాక్ స్క్రీన్ మీద వ్యక్తిగత వివరాలు ఉండవు.",
    active:"ఈ ఫోన్‌లో కనెక్ట్ అయింది",off:"ఈ ఫోన్‌లో ఆన్ చేయలేదు",paused:"తాత్కాలికంగా ఆపారు",unknown:"ఈ ఫోన్ స్థితి నిర్ధారణ కాలేదు",blocked:"ఫోన్ లేదా బ్రౌజర్ సెట్టింగ్స్‌లో బ్లాక్ అయ్యాయి",unsupported:"ఈ బ్రౌజర్‌లో అలర్ట్లు రావు",unconfigured:"నోటిఫికేషన్ సేవ సిద్ధంగా లేదు",
    dailyOn:"రోజువారీ గుర్తు ఆన్ చేయండి",eventsOn:"సేవ్ చేసిన ఈవెంట్ గుర్తులు మాత్రమే ఆన్ చేయండి",disable:"ఈ ఫోన్‌లో ఆపండి",retry:"స్థితి మళ్లీ చూడండి",daily:"రోజువారీ గుర్తు · ప్రతి ఉదయం ఒకసారి",dailyBody:"ఈ రోజు సూచనలు చూడమని చిన్న గుర్తు. ఇప్పటికే చూసి ఉంటే పంపం.",
    optional:"అదనపు అలర్ట్లు",optionalBody:"మీరు ఎంచుకుంటేనే అదనపు అలర్ట్లు వస్తాయి. ఈ సెట్టింగ్స్ మీ అకౌంట్‌కు వర్తిస్తాయి; ఒక ఫోన్‌లో ఆపితే ఆ ఫోన్‌కే వర్తిస్తుంది.",
    groups:{chapter:"దశ మార్పులు",transit:"గ్రహ సంచారాలు",caution:"సంప్రదాయ జాగ్రత్త రోజులు",ritual:"పండుగలు, ప్రత్యేక రోజులు",good:"మంచి సమయానికి ముందు గుర్తులు",rahu:"రాహుకాలం గుర్తులు",weekly:"వారపు సారాంశం",monthly:"నెల సారాంశం",purpose:"అవసరానికి తగిన తేదీల గుర్తులు",bond:"బంధాల సూచనలు",child:"పిల్లల జాతక గుర్తులు",friends:"కుటుంబం, సేవ్ చేసిన జాతకాల గుర్తులు",events:"ఎంచుకున్న ఈవెంట్లకు మాత్రమే గుర్తులు"},
    schedule:"సమయం",brief:"రోజువారీ గుర్తు సమయం",quiet:"నిశ్శబ్ద సమయం",from:"నుంచి",to:"వరకు",save:"సమయం సేవ్ చేయండి",pause:"3 రోజులు ఆపండి",resume:"మళ్లీ ప్రారంభించండి",pauseNote:"పాజ్‌లో రోజువారీ, ఈవెంట్, రీడింగ్ సిద్ధమైన గుర్తులు రావు. తప్పిపోయిన గుర్తులు తర్వాత పంపం.",
    pausedUntil:"ఆపిన గడువు",saved:"సెట్టింగ్స్ సేవ్ అయ్యాయి",failed:"మార్పు నిర్ధారణ కాలేదు. మళ్లీ చూసి ప్రయత్నించండి.",test:"ఈ ఫోన్‌కు టెస్ట్ పంపండి",testOk:"ఈ ఫోన్‌కు టెస్ట్ పంపడం ఆమోదించబడింది. నోటిఫికేషన్లు చూడండి.",testFail:"టెస్ట్ పంపడం కుదరలేదు. అనుమతి చూసి మళ్లీ ప్రయత్నించండి.",
    ios:"iPhone లేదా iPad లో Safari ద్వారా హోమ్ స్క్రీన్‌కు ముహూర్తను జోడించి తెరవండి. తర్వాత నోటిఫికేషన్లు ఎంచుకోండి. జోడించినంత మాత్రాన అవి ఆన్ కావు.",
    enableBody:"డిఫాల్ట్‌గా రోజువారీ గుర్తు ఉదయం 7కి మొదలవుతుంది. ఈవెంట్లకు గుర్తు కావాలని మీరు ఎంచుకుంటేనే వస్తుంది. మీ పాత అకౌంట్ సెట్టింగ్స్ అలాగే ఉంటాయి.",invalid:"నిశ్శబ్ద సమయం మొదలు, ముగింపు వేర్వేరుగా ఎంచుకోండి.",quietInfo:"నిశ్శబ్ద సమయంలో రావాల్సిన గుర్తులు ఆగవచ్చు లేదా ఆలస్యమవవచ్చు. సమయాలు మీ ప్రొఫైల్ టైమ్ జోన్ ప్రకారం.",deviceCount:"ఆన్‌లో ఉన్న పరికరాలు",
  },
  hi:{
    title:"नोटिफ़िकेशन",sub:"चुनें कि क्या, कब और किस डिवाइस पर आए। लॉक स्क्रीन पर निजी विवरण नहीं दिखेंगे।",
    active:"इस डिवाइस पर जुड़ा है",off:"इस डिवाइस पर चालू नहीं",paused:"रुका हुआ",unknown:"डिवाइस की स्थिति की पुष्टि नहीं हुई",blocked:"ब्राउज़र या फ़ोन सेटिंग्स में बंद",unsupported:"यह ब्राउज़र अलर्ट नहीं देता",unconfigured:"नोटिफ़िकेशन सेवा तैयार नहीं है",
    dailyOn:"दैनिक रिमाइंडर चालू करें",eventsOn:"केवल सेव किए कार्यक्रमों के रिमाइंडर चालू करें",disable:"इस डिवाइस पर बंद करें",retry:"स्थिति फिर देखें",daily:"दैनिक रिमाइंडर · हर सुबह एक बार",dailyBody:"आज का मार्गदर्शन देखने का छोटा रिमाइंडर। पहले ही देख लिया तो नहीं भेजेंगे।",
    optional:"वैकल्पिक अलर्ट",optionalBody:"अन्य विषय तभी चालू होंगे जब आप चुनें। सेटिंग्स आपके खाते पर लागू हैं; डिवाइस बंद करने से सिर्फ उसी पर असर होगा।",
    groups:{chapter:"जीवन अवधि में बदलाव",transit:"ग्रहों के गोचर",caution:"परंपरागत सावधानी के दिन",ritual:"त्योहार और विशेष दिन",good:"शुभ समय की याद",rahu:"राहुकाल की याद",weekly:"साप्ताहिक सार",monthly:"मासिक सार",purpose:"चुने उद्देश्य की तारीखों की याद",bond:"रिश्तों के संकेत",child:"बच्चों की कुंडली के रिमाइंडर",friends:"परिवार और सेव की गई कुंडलियों की याद",events:"सेव किए कार्यक्रम (केवल आपके चुने हुए)"},
    schedule:"समय",brief:"दैनिक रिमाइंडर का समय",quiet:"शांत घंटे",from:"से",to:"तक",save:"समय सेव करें",pause:"3 दिन के लिए रोकें",resume:"अभी फिर शुरू करें",pauseNote:"रुके समय में नियमित, कार्यक्रम या रीडिंग तैयार होने के अलर्ट नहीं आएँगे। छूटे अलर्ट दोबारा नहीं भेजे जाएँगे।",
    pausedUntil:"इस समय तक रोका गया",saved:"सेटिंग्स सेव हुईं",failed:"बदलाव की पुष्टि नहीं हुई। स्थिति फिर देखकर कोशिश करें।",test:"इस डिवाइस पर टेस्ट भेजें",testOk:"इस डिवाइस के लिए टेस्ट स्वीकार हुआ। नोटिफ़िकेशन देखें।",testFail:"टेस्ट स्वीकार नहीं हुआ। अनुमति जाँचकर फिर कोशिश करें।",
    ios:"iPhone या iPad पर Safari से मुहूर्त को Home Screen पर जोड़कर खोलें। फिर रिमाइंडर चुनें। जोड़ने से अपने आप अलर्ट चालू नहीं होते।",
    enableBody:"डिफ़ॉल्ट दैनिक रिमाइंडर सुबह 7 बजे होता है। कार्यक्रम की याद केवल आपके चुनने पर आएगी। पहले की खाता सेटिंग्स बनी रहेंगी।",invalid:"शांत घंटों की शुरुआत और अंत अलग समय रखें।",quietInfo:"शांत घंटों के दौरान निर्धारित अलर्ट छोड़े या देर से भेजे जा सकते हैं। समय आपके प्रोफ़ाइल के समय क्षेत्र का है।",deviceCount:"सक्रिय डिवाइस",
  }
} as const;
type TimeDraft={briefLocalTime:string;quietStart:string;quietEnd:string};
const INITIAL:TimeDraft={briefLocalTime:"07:00",quietStart:"21:30",quietEnd:"06:30"};

export function PushSection(){
  const {locale}=useLocale(),{profileTimezone,userId}=useAppData();
  const lang=locale==="te"||locale==="hi"?locale:"en",c=COPY[lang];
  const [status,setStatus]=useState<PushDeviceStatus|null>(null);
  const [times,setTimes]=useState<TimeDraft>(INITIAL);
  const [busy,setBusy]=useState(false);
  const inFlight=useRef(false);
  const [note,setNote]=useState<{text:string;error?:boolean}|null>(null);
  const [advanced,setAdvanced]=useState(false);
  const refresh=useCallback(async()=>{
    const s=await pushDeviceStatus();
    setStatus(s);
    if(s.statusKnown)setTimes({briefLocalTime:s.briefLocalTime.slice(0,5),quietStart:s.quietStart.slice(0,5),quietEnd:s.quietEnd.slice(0,5)});
    return s;
  },[]);
  useEffect(()=>{setStatus(null);void refresh();},[userId,refresh]);
  const active=deviceActive(status);
  const connected=deviceActive(status,true);
  const paused=status?.pausedUntil&&Date.parse(status.pausedUntil)>Date.now()?new Date(status.pausedUntil):null;
  const canEnable=!!(userId&&status?.statusKnown&&status.supported&&status.permission!=="denied"&&status.serverConfigured);
  const anyChanged=!!status&&(times.briefLocalTime!==status.briefLocalTime.slice(0,5)||times.quietStart!==status.quietStart.slice(0,5)||times.quietEnd!==status.quietEnd.slice(0,5));

  async function act(work:()=>Promise<void>, success:string=c.saved,error:string=c.failed){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setNote(null);
    try { await work();setNote({text:success}); }
    catch { setNote({text:error,error:true}); }
    finally { inFlight.current=false;setBusy(false); }
  }
  function activate(purpose:"daily"|"events"){
    if(!userId)return;
    void act(async()=>{
      await enablePush(locale,profileTimezone,{purpose,userId});
      const s=await refresh();
      if(!deviceActive(s)||(purpose==="daily"&&!s.prefs.daily)||(purpose==="events"&&!s.prefs.events))throw new Error();
      if(purpose==="daily")setPushChoice("on",userId);
    });
  }
  function stop(){
    if(!userId)return;
    void act(async()=>{
      await disablePush();
      setPushChoice("off",userId);
      const s=await refresh();
      if(!s.statusKnown||deviceActive(s,true))throw new Error();
    });
  }
  function toggle(key:keyof PushPrefs){
    if(!status||!active)return;
    const expected=!status.prefs[key];
    void act(async()=>{
      await updatePushSettings({prefs:{[key]:expected}});
      const s=await refresh();
      if(!s.statusKnown||Boolean(s.prefs[key])!==expected)throw new Error();
    });
  }
  function saveTimes(){
    if(times.quietStart===times.quietEnd||Object.values(times).some(v=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))){
      setNote({text:c.invalid,error:true});return;
    }
    void act(async()=>{
      await updatePushSettings(times);
      const s=await refresh();
      if(!s.statusKnown||Object.entries(times).some(([k,v])=>s[k as keyof TimeDraft].slice(0,5)!==v))throw new Error();
    });
  }
  function pause(){
    const next=paused?null:new Date(Date.now()+3*86400_000).toISOString();
    void act(async()=>{
      await updatePushSettings({pausedUntil:next});
      const s=await refresh();
      if(!s.statusKnown||Boolean(s.pausedUntil)!==Boolean(next))throw new Error();
    });
  }
  const switchRow=(key:keyof PushPrefs,label:string,desc?:string)=>{
    const checked=Boolean(status?.prefs[key]);
    return <div key={key} className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0"><p className="text-sm font-medium text-ink">{label}</p>{desc?<p className="mt-1 text-xs leading-relaxed text-ink-secondary">{desc}</p>:null}</div>
      <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={busy||!active}
        data-testid={`push-pref-${key}`} onClick={()=>toggle(key)} className="flex min-h-11 w-12 shrink-0 items-center justify-center rounded-xl disabled:opacity-60">
        <span className={`relative inline-flex h-6 w-11 rounded-full transition-colors ${checked?"bg-gold-button":"bg-line"}`}>
          <span className={`mt-1 inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${checked?"translate-x-6":"translate-x-1"}`}/>
        </span>
      </button>
    </div>;
  };
  const btn="min-h-11 rounded-xl border border-line bg-paper px-3 py-2 text-sm font-semibold text-gold-text disabled:opacity-50";
  return <section id="notifications" className="scroll-mt-24 space-y-3" data-testid="notification-settings">
    <div className="rounded-2xl border border-line bg-paper p-4 space-y-3">
      <div className="flex gap-3 items-start">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-wash text-gold-text">
          {active?<Bell className="h-5 w-5" aria-hidden/>:<BellOff className="h-5 w-5" aria-hidden/>}
        </span>
        <div className="min-w-0"><h2 className="font-serif text-lg font-semibold text-ink">{c.title}</h2><p className="mt-1 text-xs leading-relaxed text-ink-secondary">{c.sub}</p></div>
      </div>
      <p role="status" className="rounded-xl bg-sunken px-3 py-2 text-sm font-medium text-ink">
        {!status?<Loader2 className="inline h-4 w-4 animate-spin" aria-hidden/>:!status.statusKnown?c.unknown:!status.supported?c.unsupported:status.permission==="denied"?c.blocked:!status.serverConfigured?c.unconfigured:active&&paused?c.paused:active?c.active:connected?(lang==="te"?"ఈ ఫోన్‌లో ఒక్క రీడింగ్ గుర్తు మాత్రమే":lang==="hi"?"इस डिवाइस पर केवल रीडिंग रिमाइंडर":"Reading-ready only on this device"):c.off}
        {status?.statusKnown?<span className="block mt-1 text-xs font-normal text-ink-secondary">{c.deviceCount}: {status.devices}</span>:null}
      </p>
      {isIosSafariNotStandalone()?<><p className="text-xs text-ink-secondary leading-relaxed">{c.ios}</p><InstallChip/></>:null}
      {!active?<div className="grid gap-2">
        <p className="text-xs text-ink-secondary leading-relaxed">{c.enableBody}</p>
        <button type="button" disabled={busy||!canEnable} onClick={()=>activate("daily")} className="min-h-12 rounded-xl bg-gold-button px-3 py-3 text-sm text-white font-semibold disabled:opacity-50" data-testid="push-enable-daily">{c.dailyOn}</button>
        <button type="button" disabled={busy||!canEnable} onClick={()=>activate("events")} className={btn} data-testid="push-enable-events">{c.eventsOn}</button>
      </div>:null}
      {connected?<button type="button" disabled={busy} onClick={stop} className={`${btn} w-full`} data-testid="push-disable">{c.disable}</button>:null}
      <button type="button" className={`${btn} w-full`} disabled={busy} onClick={()=>void refresh()}>{c.retry}</button>
      {note?<p role={note.error?"alert":"status"} className={`rounded-xl p-2.5 text-sm ${note.error?"bg-warning-wash/50 text-warning-ink":"bg-success-wash/50 text-success-ink"}`}>{note.text}</p>:null}
    </div>
    {active&&status?<>
      <div className="rounded-2xl border border-line bg-paper px-4 divide-y divide-line">
        {switchRow("daily",c.daily,c.dailyBody)}
        {switchRow("events",c.groups.events)}
      </div>
      <div className="rounded-2xl border border-line bg-paper p-4 space-y-3">
        <h3 className="font-serif text-lg text-ink">{c.schedule}</h3>
        <label className="block text-sm text-ink">{c.brief}
          <input type="time" disabled={busy} value={times.briefLocalTime.slice(0,5)} onChange={e=>setTimes(v=>({...v,briefLocalTime:e.target.value}))} className="mt-1 w-full min-h-11 rounded-xl border border-line bg-canvas px-3"/>
        </label>
        <fieldset className="border-t border-line pt-3"><legend className="text-sm font-medium text-ink">{c.quiet}</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-ink-secondary min-w-0">{c.from}<input type="time" disabled={busy} value={times.quietStart.slice(0,5)} onChange={e=>setTimes(v=>({...v,quietStart:e.target.value}))} className="block w-full min-w-0 mt-1 rounded-xl border border-line bg-canvas px-2 min-h-11 text-sm text-ink"/></label>
            <label className="text-xs text-ink-secondary min-w-0">{c.to}<input type="time" disabled={busy} value={times.quietEnd.slice(0,5)} onChange={e=>setTimes(v=>({...v,quietEnd:e.target.value}))} className="block w-full min-w-0 mt-1 rounded-xl border border-line bg-canvas px-2 min-h-11 text-sm text-ink"/></label>
          </div>
        </fieldset>
        <p className="text-xs leading-relaxed text-ink-secondary">{c.quietInfo} ({profileTimezone})</p>
        <button disabled={busy||!anyChanged} type="button" className={`${btn} w-full`} onClick={saveTimes}>{c.save}</button>
        <div className="border-t border-line pt-3">
          {paused?<p className="mb-2 text-xs font-semibold text-gold-text">{c.pausedUntil}: {paused.toLocaleString(lang==="te"?"te-IN":lang==="hi"?"hi-IN":"en-IN",{dateStyle:"medium",timeStyle:"short"})}</p>:null}
          <p className="text-xs leading-relaxed text-ink-secondary">{c.pauseNote}</p>
          <button type="button" disabled={busy} onClick={pause} className={`${btn} mt-2 w-full`}>{paused?c.resume:c.pause}</button>
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-paper p-4">
        <button type="button" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)} className="flex min-h-11 w-full items-center justify-between text-left font-serif text-base font-semibold text-ink">{c.optional}<span aria-hidden>{advanced?"−":"+"}</span></button>
        <p className="text-xs leading-relaxed text-ink-secondary">{c.optionalBody}</p>
        {advanced?<div className="mt-2 divide-y divide-line">{(Object.keys(c.groups) as Array<keyof typeof c.groups>).filter(k=>k!=="events"&&k!=="transit").map(k=>switchRow(k,c.groups[k]))}</div>:null}
      </div>
      <button type="button" disabled={busy} className={`${btn} w-full`} onClick={()=>void act(async()=>{await sendTestPush(locale);},c.testOk,c.testFail)}>{c.test}</button>
    </>:null}
  </section>;
}
