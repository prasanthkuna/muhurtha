export type SavedPlan = {
  id:string; purposeType:string;purposeLabel:string;eventDate:string;cityLabel:string;
  windowStart?:string;windowEnd?:string;method?:string;createdAt:string;
  timezone?:string;remind20m?:boolean;remindEvening?:boolean;
};
type ServerItem={id:string; title:string; event_date:string; purpose:string|null; window_start:string|null; window_end:string|null;client_id:string|null;created_at?:string;timezone?:string;remind_20m?:boolean;remind_evening?:boolean};
function mapped(i:ServerItem):SavedPlan{
 return {id:i.client_id??i.id,purposeType:i.purpose??"",purposeLabel:i.title,eventDate:i.event_date,
 cityLabel:"",windowStart:i.window_start??undefined,windowEnd:i.window_end??undefined,createdAt:i.created_at??new Date().toISOString(),
 timezone:i.timezone,remind20m:i.remind_20m===true,remindEvening:i.remind_evening===true};
}
const key=(userId:string)=>`muh_saved_plans_v2:${userId}`;
export function listSavedPlans(userId?:string|null):SavedPlan[]{
 if(!userId||typeof window==="undefined")return [];
 try {const items=JSON.parse(localStorage.getItem(key(userId))??"[]");return Array.isArray(items)?items.sort((a:SavedPlan,b:SavedPlan)=>b.eventDate.localeCompare(a.eventDate)):[];}catch{return [];}
}
function write(userId:string,items:SavedPlan[]){try{localStorage.setItem(key(userId),JSON.stringify(items));}catch{/* server authoritative */}}
async function call(body:Record<string,unknown>){
 const res=await fetch("/api/engine",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 const json=await res.json();
 if(!res.ok||json.ok===false)throw new Error("Saved event request failed");
 return json;
}
export async function savePlan(plan:Omit<SavedPlan,"id"|"createdAt">,userId?:string|null):Promise<SavedPlan>{
 if(!userId)throw new Error("Sign in first");
 const existing=listSavedPlans(userId).find(p=>p.purposeType===plan.purposeType&&p.eventDate===plan.eventDate&&p.windowStart===plan.windowStart&&p.windowEnd===plan.windowEnd);
 const id=existing?.id??crypto.randomUUID();
 const remind20m=plan.remind20m===true,remindEvening=plan.remindEvening===true;
 const json=await call({action:"saved_event_save",client_id:id,title:plan.purposeLabel,event_date:plan.eventDate,purpose:plan.purposeType,
 window_start:plan.windowStart,window_end:plan.windowEnd,timezone:plan.timezone,remind:remind20m||remindEvening,remind_20m:remind20m,remind_evening:remindEvening});
 if(json.ok!==true||!json.item||json.item.remind_20m!==remind20m||json.item.remind_evening!==remindEvening)throw new Error("Unverified saved event");
 const row={...mapped(json.item),cityLabel:plan.cityLabel,method:plan.method};
 write(userId,[row,...listSavedPlans(userId).filter(p=>p.id!==row.id)]);
 return row;
}
export async function deleteSavedPlan(id:string,userId?:string|null){
 if(!userId)throw new Error("Sign in first");
 const json=await call({action:"saved_event_delete",client_id:id});
 if(json.ok!==true)throw new Error("Unverified deletion");
 write(userId,listSavedPlans(userId).filter(p=>p.id!==id));
}
/** Server is authoritative. Never upload an old, unscoped cache under a new account. */
export async function syncSavedPlans(userId?:string|null):Promise<SavedPlan[]>{
 if(!userId)return [];
 const json=await call({action:"saved_event_list"});
 if(!Array.isArray(json.items))throw new Error("Invalid saved plan list");
 const items=(json.items as ServerItem[]).map(mapped);
 write(userId,items);
 return listSavedPlans(userId);
}
