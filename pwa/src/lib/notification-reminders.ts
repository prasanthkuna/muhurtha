import { DateTime } from "luxon";

/** Reminder eligibility in the event's verified time zone. Never infer the city/timezone
 * from browser locale and never replay an already elapsed reminder. */
export function reminderAvailability(date:string,start:string|undefined,timezone:string|undefined,nowMs=Date.now()){
  const none={before20:false,previousEvening:false,eveningUtc:undefined as string|undefined};
  if(!timezone||!/^\d{4}-\d{2}-\d{2}$/.test(date))return none;
  const day=DateTime.fromISO(date,{zone:timezone});
  if(!day.isValid||day.toISODate()!==date)return none;
  const previous=day.minus({days:1}).set({hour:19,minute:0,second:0,millisecond:0});
  const normalized=start?.match(/^(\d{1,2}):([0-5]\d)$/);
  const h=normalized?Number(normalized[1]):NaN;
  const event=normalized&&h>=0&&h<24?day.set({hour:h,minute:Number(normalized[2]),second:0,millisecond:0}):null;
  return {
    before20:!!(event?.isValid&&event.minus({minutes:20}).toMillis()>nowMs),
    previousEvening:previous.isValid&&previous.toMillis()>nowMs,
    eveningUtc:previous.isValid&&previous.toMillis()>nowMs?previous.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'"):undefined,
  };
}
