import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const site = (Deno.env.get("PUBLIC_SITE_URL") || "https://muhurtha-app.vercel.app").replace(/\/$/, "");
const noStore = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };

function extractShareId(req: Request): string | null {
  const url = new URL(req.url);
  const candidate = url.searchParams.get("id")?.trim() || url.pathname.split("/").filter(Boolean).at(-1) || "";
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidate) ? candidate : null;
}

/** Legacy /c links use the same narrow public lookup as /s and never read raw/private records.
 * Discard old ?ref=profile IDs. Attribution follows the public share ID instead. */
Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: noStore });
  const id = extractShareId(req);
  if (!id) return new Response("Share card not found", { status: 404, headers: noStore });
  if (!supabaseUrl || !anonKey) return new Response("Service unavailable", { status: 503, headers: noStore });

  const sb = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("get_share_card", { p_id: id });
  if (error) return new Response("Service unavailable", { status: 503, headers: noStore });
  if (!data) return new Response("Share card not found", { status: 404, headers: noStore });
  return new Response(null, { status: 307, headers: { ...noStore, Location: `${site}/s/${id}` } });
});
