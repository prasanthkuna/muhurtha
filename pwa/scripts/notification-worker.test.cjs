/* eslint-disable @typescript-eslint/no-require-imports -- standalone CommonJS test harness */
/* Runs the actual service worker without a browser, network, or real notifications. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const code = fs.readFileSync(path.join(__dirname, "../public/sw.js"), "utf8");
const id = "11111111-1111-4111-8111-111111111111";
const token = "22222222-2222-4222-8222-222222222222";
function worker({ accept = true, clients = [] } = {}) {
  const handlers = new Map(), notifications = [], requests = [], opened = [];
  const self = {
    location: { origin: "https://muhurtha.test" },
    navigator: { setAppBadge: async () => {} },
    registration: { showNotification: async (title, options) => notifications.push({ title, ...options }) },
    clients: { matchAll: async () => clients, openWindow: async target => opened.push(target) },
    addEventListener: (kind, fn) => handlers.set(kind, fn),
  };
  const context = vm.createContext({ self, URL, Response, AbortController, setTimeout, clearTimeout, console,
    fetch: async (target, options) => { requests.push({ target, ...JSON.parse(options.body) }); return { ok: accept, json: async () => ({ ok: accept }) }; } });
  vm.runInContext(code, context);
  async function event(kind, args) {
    const waits = [];
    handlers.get(kind)({ ...args, waitUntil: p => waits.push(p) });
    await Promise.all(waits);
  }
  return { notifications, requests, opened,
    push: p => event("push", {data: {json: () => p}}),
    click: (data, action="") => event("notificationclick", {action, notification:{data,close(){}}}) };
}
const allowed = { delivery_id:id, click_token:token, lang:"en", expiresAt:Date.now()+60000, title:"Your reading is ready", body:"Open your reading.", url:"https://attacker.invalid", actions:[{action:"quiet_today",url:"https://attacker.invalid"}] };
test("signed-capability push uses trusted copy and stable tag, never arbitrary destinations, images or vibration", async () => {
  const w=worker();
  await w.push({...allowed,image:"https://external.invalid/secret",icon:"https://external.invalid/icon",vibrate:[500]});
  const n=w.notifications[0];
  assert.equal(n.title,allowed.title); assert.equal(n.tag,"muh-"+id);
  assert.equal(n.icon,"/icons/icon-192.png"); assert.equal(n.image,undefined); assert.equal(n.vibrate,undefined);
  assert.equal(n.data.delivery_id,id); assert.equal(n.data.url,undefined);
  assert.equal(n.actions[0].action,"quiet_today");
  assert.equal(n.actions[0].url,undefined);
});
test("expired or legacy payload does not display stale or sensitive copy", async () => {
  const w=worker();
  await w.push({...allowed,expiresAt:Date.now()-60000,title:"Private past detail",body:"Expired timing"});
  await w.push({title:"Private sender",body:"Sensitive content",url:"https://attacker.invalid",sid:"old"});
  for(const n of w.notifications){ assert.equal(n.title,"Muhūrta"); assert.equal(n.actions.length,0); assert.ok(!n.body.includes("Private")); }
});
test("click posts only capability and opens the authenticated owned route, not payload URL", async () => {
  const w=worker();
  await w.click({...allowed,expired:false});
  assert.equal(w.requests.length,1);
  assert.deepEqual(w.requests[0],{target:"/api/public/push-click",delivery_id:id,click_token:token,click_action:"open"});
  assert.deepEqual(w.opened,["/notifications/open?id="+id]);
  assert.ok(!w.opened[0].includes(token));
});
test("legacy click does not mutate, opens calendar fallback",async()=>{
  const w=worker();
  await w.click({sid:"legacy",nid:"arbitrary",url:"https://attacker.invalid"});
  assert.equal(w.requests.length,0);
  assert.deepEqual(w.opened,["/calendar?src=push_legacy"]);
});
test("quiet today does not open the app if verified; denied or invalid action cannot claim success",async()=>{
  const good=worker();await good.click(allowed,"quiet_today");
  assert.deepEqual(good.opened,[]);assert.equal(good.requests[0].click_action,"quiet_today");
  const bad=worker({accept:false});await bad.click(allowed,"quiet_today");
  assert.deepEqual(bad.opened,["/settings?notificationMuteFailed=1#notifications"]);
  const noToken=worker();await noToken.click({delivery_id:id},"quiet_today");
  assert.equal(noToken.requests.length,0);
});
test("open window is reused exactly once, no duplicate navigation",async()=>{
  const navigated=[],focused=[];
  const client={url:"https://muhurtha.test/calendar",navigate:async url=>{navigated.push(url);return {focus:async()=>focused.push(true)}}};
  const w=worker({clients:[client]});await w.click(allowed);
  assert.equal(navigated.length,1);assert.equal(focused.length,1);assert.equal(w.opened.length,0);
});
