import { describe,test,expect } from "bun:test";
import { dedupeInbox, notificationOpenPath, safeNotificationTarget, validAlertDate, type AlertInboxItem } from "../src/lib/notification-routing";
const id="11111111-1111-1111-1111-111111111111";
const chart="22222222-2222-2222-2222-222222222222";
describe("notification destination trust boundary",()=>{
  test("only opaque delivery id in click path",()=>{
    expect(notificationOpenPath(id)).toBe("/notifications/open?id="+id);
    expect(notificationOpenPath("x")).toBeNull();
  });
  test("rejects external hosts, invalid dates/IDs and unsafe intervals",()=>{
    for(const x of ["https://evil.test","//evil.test","/\\evil.test","/calendar?date=2027-02-30","/calendar?event=foo","/calendar?windowStart=16:00&windowEnd=12:00","/you?chart=foo","/private"]) expect(safeNotificationTarget(x)).toBeNull();
    expect(validAlertDate("2028-02-29")).toBe(true);
  });
  test("preserves selected date, city-independent window, and validated chart",()=>{
    const result=safeNotificationTarget("/calendar?date=2026-12-27&focus=golden&windowStart=09:30&windowEnd=10:30&chart="+chart+"&private=secret");
    const q=new URL(result!.path,"https://local.invalid").searchParams;
    expect(q.get("date")).toBe("2026-12-27");
    expect(q.get("windowStart")).toBe("09:30");
    expect(q.get("windowEnd")).toBe("10:30");
    expect(q.get("private")).toBeNull();
    expect(result!.chart).toBe(chart);
  });
  test("preserves exact saved event and ready reading, never a raw profile",()=>{
    const event=safeNotificationTarget("/calendar?event="+id+"&date=2026-12-27");
    expect(event!.path).toContain("focus=event");
    const ready=safeNotificationTarget("/you?reading="+id+"&chart=self&profile_id="+chart);
    expect(ready!.path).toContain("reading="+id);
    expect(ready!.path).not.toContain("profile_id");
  });
  test("month, ritual and chapter routes keep intended focus",()=>{
    expect(safeNotificationTarget("/bond?date=2027-01-04")!.path).toContain("tab=month");
    expect(safeNotificationTarget("/calendar?month=2027-01")!.path).toContain("month=2027-01");
    expect(safeNotificationTarget("/traditions?date=2027-01-04&ritual=ekadashi")!.path).toContain("focus=ritual");
    expect(safeNotificationTarget("/life/md-guru")!.path).toStartWith("/life/md-guru?");
  });
  test("logical duplicate read state survives newest device row",()=>{
    const row:AlertInboxItem={id,notification_key:"k",kind:"daily",category:null,title:"Alert",body:null,url:null,sent_at:"2026-12-27T12:00:00Z",read_at:"2026-12-27T12:01:00Z",clicked_at:null};
    const rows=dedupeInbox([row,{...row,id:chart,sent_at:"2026-12-27T12:02:00Z",read_at:null}]);
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(chart);
    expect(rows[0].read_at).toBe(row.read_at);
  });
});
