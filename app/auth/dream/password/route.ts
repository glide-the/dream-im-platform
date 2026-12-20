// [Input] Dream-rendered email/register form submitted directly by the browser.
// [Output] Admin Better Auth Session followed by the configured Dream PKCE entry.
// [Pos] Thin public Dream credential ingress; DTO/service and Better Auth own all behavior.
// [Sync] 2026-09-17: restore Dream's form without returning credentials or tokens to Dream.
// [Sync] 2026-12-20: verify the returned password session without exposing its value.
import { dreamBrowserEntryFailure, handleDreamPasswordCheck, handleDreamPasswordEntry } from "@/lib/auth/dreamBrowserEntry";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { return await handleDreamPasswordCheck(request); }
  catch (error) { return dreamBrowserEntryFailure(error); }
}
export async function POST(request: Request) {
  try { return await handleDreamPasswordEntry(request); }
  catch (error) { return dreamBrowserEntryFailure(error); }
}
