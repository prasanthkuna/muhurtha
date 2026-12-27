import assert from "node:assert/strict";
import { accountPrefs,explicitPrefs,validPushEndpoint,validSubscriptionKeys,validTimezone,CLOCK_RE } from "./notification_controls.ts";
Deno.test("notification controls: consent-first defaults and partial explicit choices",()=>{
  assert(Object.values(accountPrefs(null)).every(v=>!v));
  assert.deepEqual(explicitPrefs({daily:true,events:false,rahu:"yes",unexpected:true}),{daily:true,events:false});
  assert.equal(accountPrefs({daily:true}).daily,true);
  assert.equal(accountPrefs({daily:true}).events,false);
});
Deno.test("notification controls: provider endpoints only; reject SSRF and credential tricks",()=>{
  for(const url of ["https://fcm.googleapis.com/fcm/send/test","https://updates.push.services.mozilla.com/wpush/v2/test","https://web.push.apple.com/token","https://wns1.notify.windows.com/a"])assert.equal(validPushEndpoint(url),url);
  for(const url of ["http://fcm.googleapis.com/a","https://fcm.googleapis.com.evil.example/a","https://fcm.googleapis.com@169.254.169.254","https://127.0.0.1/a","https://fcm.googleapis.com:8443/a","https://evil.example/a","https://user:pass@fcm.googleapis.com/a"])assert.equal(validPushEndpoint(url),null);
});
Deno.test("notification controls: P-256/auth key lengths and malformed input",()=>{
  const b64=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  const p=new Uint8Array(65);p[0]=4;
  assert.equal(validSubscriptionKeys(b64(p),b64(new Uint8Array(16))),true);
  p[0]=3;assert.equal(validSubscriptionKeys(b64(p),b64(new Uint8Array(16))),false);
  assert.equal(validSubscriptionKeys("abc","abc"),false);
});
Deno.test("notification controls: timezone and HH:mm validation",()=>{
  assert.equal(validTimezone("Asia/Kolkata"),"Asia/Kolkata");
  assert.equal(validTimezone("America/New_York"),"America/New_York");
  assert.equal(validTimezone("fake/location"),null);
  assert.equal(validTimezone(null),null);
  assert(CLOCK_RE.test("07:00"));assert(!CLOCK_RE.test("24:00"));assert(!CLOCK_RE.test("7:0"));
});
