import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const SHA256 = /^[A-F0-9]{2}(?::[A-F0-9]{2}){31}$/;

/** Public release-signing hashes, taken from Play Console App Integrity (not upload key).
 * An empty/unverified configuration must not claim an association with the Android app. */
export function GET() {
  const hashes = (process.env.MUHURTA_PLAY_APP_SIGNING_SHA256 ?? "")
    .split(",").map(s => s.trim().toUpperCase()).filter(Boolean);
  if (!hashes.length || hashes.some(h => !SHA256.test(h))) {
    return NextResponse.json({ error: "Android App Links not configured" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json([{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: "app.muhurta", sha256_cert_fingerprints: [...new Set(hashes)] },
  }], { headers: { "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } });
}
