import { assertEquals } from "jsr:@std/assert@1";
import { stepFailures, v7QueueTick, MAX_STEP_ATTEMPTS } from "./v7_queue.ts";
Deno.test("audit B1: per-step retry budget counts only that step's failures", () => {
  const log = [{ s: "decode", ok: true }, { s: "tbc", ok: false }, { s: "tbc", ok: false }, { s: "guide", ok: false }];
  assertEquals(stepFailures(log, "tbc"), 2); assertEquals(stepFailures(log, "guide"), 1); assertEquals(stepFailures(log, "decode"), 0);
  assertEquals(MAX_STEP_ATTEMPTS, 3);
});
type Call = { table: string; patch?: Record<string, unknown> };
function fakeAdmin(o: { readErr?: boolean; updateErr?: boolean; claim?: unknown[]; rpcErr?: boolean; missing?: unknown[] }) {
  const calls: Call[] = [];
  const q = (table: string) => {
    const b: Record<string, unknown> = {};
    const chain = () => b;
    Object.assign(b, {
      select: chain, eq: chain,
      maybeSingle: () => Promise.resolve(o.readErr ? { data: null, error: { message: "timeout" } } : { data: { status: "ready", facts: { is_child: false }, locale: "en" }, error: null }),
      update: (patch: Record<string, unknown>) => { calls.push({ table, patch }); return { eq: () => Promise.resolve({ error: o.updateErr ? { message: "write failed" } : null }) }; },
      upsert: (rows: unknown) => { calls.push({ table, patch: { rows } }); return Promise.resolve({ error: null }); },
    });
    return b;
  };
  return { calls, admin: { from: q, rpc: (name: string) => Promise.resolve(name === "v7_job_claim" ? { data: o.claim ?? [], error: null } : o.rpcErr ? { data: null, error: { message: "boom" } } : { data: o.missing ?? [], error: null }) } as never };
}
const job = { reading_id: "r1", steps: ["decode"], step: 0, attempts: 1, cost_usd: 0, ms: 0, log: [] };
Deno.test("audit B1: a DB read error is not treated as a missing reading", async () => {
  const f = fakeAdmin({ readErr: true, claim: [job] });
  const r = await v7QueueTick(f.admin) as Record<string, unknown>;
  assertEquals(r.status, "queued"); assertEquals(String(r.last_error).startsWith("db_read:"), true);
});
Deno.test("audit B1: a failed completion write is reported, never 'done'", async () => {
  const f = fakeAdmin({ readErr: true, updateErr: true, claim: [job] });
  const r = await v7QueueTick(f.admin) as Record<string, unknown>;
  assertEquals(r.ok, false); assertEquals(String(r.error).startsWith("finish_write:"), true);
});
Deno.test("audit B1: idle tick repair scan queues missing jobs and surfaces scan errors", async () => {
  const ok = fakeAdmin({ missing: [{ reading_id: "x", locale: "en" }] });
  const r = await v7QueueTick(ok.admin) as { repair: { queued: number } };
  assertEquals(r.repair.queued, 1); assertEquals(ok.calls.some((c) => c.table === "v7_jobs"), true);
  const bad = fakeAdmin({ rpcErr: true });
  const r2 = await v7QueueTick(bad.admin) as { repair: { ok: boolean; error: string } };
  assertEquals(r2.repair.ok, false); assertEquals(r2.repair.error.startsWith("scan:"), true);
});
