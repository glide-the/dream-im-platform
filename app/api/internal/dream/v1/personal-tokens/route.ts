// [Input] Dream service and strict user or personal token credential.
// [Output] No-store typed personal token operation envelope.
// [Pos] Internal Admin authentication route.
// [Sync] 2026-12-26: add personal token management and resolution.
export { handlePersonalTokens as POST } from "@/lib/auth/personalTokens";
export const runtime = "nodejs";
