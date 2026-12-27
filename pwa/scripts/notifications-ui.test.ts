import { describe,expect,test } from "bun:test";
import { reminderAvailability } from "../src/lib/notification-reminders";
import { buildMuhurtaIcs } from "../src/lib/calendar-ics";
import { DEFAULT_PREFS,PRESET_PREFS } from "../src/lib/web-push";
describe("notification day-one opt-in",()=>{
 test("every preference off by default; daily and event choice only",()=>{
  expect(Object.values(DEFAULT_PREFS).every(v=>v===false)).toBe(true);
  expect(PRESET_PREFS.balanced.daily).toBe(true);
  expect(PRESET_PREFS.balanced.bond).toBe(false);
  expect(PRESET_PREFS.full.transit).toBe(false);
 });
 test("date only allows future previous evening, never before start",()=>{
  const r=reminderAvailability("2027-01-03",undefined,"Asia/Kolkata",Date.parse("2027-01-01T00:00:00Z"));
  expect(r.previousEvening).toBe(true);expect(r.before20).toBe(false);expect(r.eveningUtc).toBe("20270102T133000Z");
 });
 test("time zones and elapsed windows are explicit",()=>{
  const t=Date.parse("2027-01-03T02:20:00Z");
  expect(reminderAvailability("2027-01-03","08:00","Asia/Kolkata",t).before20).toBe(false);
  expect(reminderAvailability("2027-01-03","10:00","Asia/Kolkata",t).before20).toBe(true);
  expect(reminderAvailability("2027-01-03","10:00",undefined,t).previousEvening).toBe(false);
  expect(reminderAvailability("2027-02-30","10:00","Asia/Kolkata",t).before20).toBe(false);
  expect(reminderAvailability("2027-01-03","10:00","Invalid/Zone",t).before20).toBe(false);
 });
 test("previous evening honors DST rather than subtracting UTC hours",()=>{
  const r=reminderAvailability("2027-03-14","09:00","America/New_York",Date.parse("2027-03-12T00:00:00Z"));
  expect(r.eveningUtc).toBe("20270314T000000Z");
 });
 test("calendar export includes no alarms unless chosen; independent alarms",()=>{
  const base={uid:"test",title:"Window",description:"Saved",date:"2027-01-03",start:"10:00",end:"11:00",timezone:"Asia/Kolkata"};
  expect(buildMuhurtaIcs(base)).not.toContain("VALARM");
  expect(buildMuhurtaIcs({...base,alarmMinutes:20})).toContain("TRIGGER:-PT20M");
  const both=buildMuhurtaIcs({...base,alarmMinutes:20,eveningAlarmUtc:"20270102T133000Z"});
  expect(both.match(/BEGIN:VALARM/g)?.length).toBe(2);
  expect(both).toContain("TRIGGER;VALUE=DATE-TIME:20270102T133000Z");
 });
});

import { releasePushOnSignOut } from "../src/lib/web-push";
test("sign-out attempts server revocation and still unsubscribes locally on failure", async () => {
  const calls: string[] = [];
  const descriptors = new Map<string, PropertyDescriptor | undefined>();
  const replace = (key: string, value: unknown) => {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  };
  const sub = { endpoint:"https://fcm.googleapis.com/fcm/send/synthetic", unsubscribe:async()=>{calls.push("unsubscribe");return true;} };
  try {
    replace("window",{PushManager:function(){}});
    replace("Notification",{permission:"granted"});
    replace("navigator",{serviceWorker:{getRegistration:async()=>({pushManager:{getSubscription:async()=>sub}})}});
    replace("localStorage",{getItem:()=>null,removeItem:(key:string)=>calls.push(key)});
    replace("fetch",async (_url:string,init:RequestInit)=>{
      calls.push(JSON.parse(String(init.body)).action);
      return {ok:false,json:async()=>({ok:false})};
    });
    expect(await releasePushOnSignOut("test-user")).toBe(true);
    expect(calls.slice(0,2)).toEqual(["push_device_logout","unsubscribe"]);
    expect(calls).toContain("muh_push_sync_v1");
  } finally {
    for(const [key,desc] of descriptors) {
      if(desc)Object.defineProperty(globalThis,key,desc);
      else Reflect.deleteProperty(globalThis,key);
    }
  }
});
