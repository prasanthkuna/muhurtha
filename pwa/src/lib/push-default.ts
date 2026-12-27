/** One optional invitation per account/device. Permission granted on the browser does
 * not mean the person chose a daily brief, and declining the in-app offer is respected. */
import { isIosSafariNotStandalone, permissionState, pushDeviceStatus, pushSupported } from "@/lib/web-push";
const CHOICE_KEY="muh_push_choice_v2";
const OFFER_KEY="muh_push_offer_v2";
const scoped=(base:string,userId:string)=>base+"_"+userId;
export type PushChoice="on"|"off"|null;
export function pushChoice(userId:string):PushChoice {
  try { const v=localStorage.getItem(scoped(CHOICE_KEY,userId));return v==="on"||v==="off"?v:null; } catch { return null; }
}
export function setPushChoice(choice:"on"|"off",userId:string) {
  try { localStorage.setItem(scoped(CHOICE_KEY,userId),choice); } catch { /* optional local memory */ }
}
const shown=new Set<string>();
export function markPushOfferShown(userId:string) {
  shown.add(userId);
  try { localStorage.setItem(scoped(OFFER_KEY,userId),"1"); } catch { /* memory fallback */ }
}
export async function shouldOfferPush(userId:string):Promise<boolean> {
  if(!userId||shown.has(userId)||pushChoice(userId)) return false;
  try { if(localStorage.getItem(scoped(OFFER_KEY,userId))) return false; } catch { /* memory fallback */ }
  if(isIosSafariNotStandalone()) return true;
  if(!pushSupported() || permissionState()==="denied") return false;
  const status=await pushDeviceStatus();
  return status.statusKnown && status.serverConfigured && !status.prefs.daily;
}
