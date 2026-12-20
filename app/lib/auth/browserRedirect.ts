// [Input] Installed Better Auth fetch response or restricted local login continuation.
// [Output] Protocol-provided HTTP(S) redirect and Google callback preserving signed OAuth state.
// [Pos] Browser navigation helper; grant validation remains in the installed server plugin.
// [Sync] 2026-12-20: recognize an existing provider redirect without issuing a second native navigation.
export type NativeConsentReturn = { uri: string; state: string; issuer: string };

// Better Auth's client already dispatches redirect:true before resolving consent.
// This predicate only controls the status text, never a navigation or a grant.
export function isNativeConsentReturn(data: unknown, expected: NativeConsentReturn, accept: boolean): boolean {
  if (!data || typeof data !== "object" || !("redirect" in data) || data.redirect !== true
    || !("url" in data) || typeof data.url !== "string" || !data.url.startsWith(expected.uri + "?") || data.url.includes("#")) return false;
  const params = new URLSearchParams(data.url.slice(expected.uri.length + 1));
  const single = (key: string) => params.getAll(key).length === 1 ? params.get(key) : null;
  if (single("state") !== expected.state || single("iss") !== expected.issuer) return false;
  return accept ? !!single("code") && !params.has("error") : single("error") === "access_denied" && !params.has("code");
}

export function authResponseRedirect(data: unknown): string | null {
  if (!data || typeof data !== "object" || !("url" in data) || typeof data.url !== "string") return null;
  try {
    const url = new URL(data.url, "https://local.invalid");
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? data.url : null;
  } catch { return null; }
}
export function googleLoginCallback(origin: string, returnTo: string, search: string): string {
  // OAuth-provider's client submits the signed oauth_query and persists it in
  // OAuth state. Returning to the login page also preserves the UI context if
  // the provider requires another interaction after the Google callback.
  const params = new URLSearchParams(search);
  return params.has("sig") ? `${origin}/auth/sign-in${search.startsWith("?") ? search : `?${search}`}` : new URL(returnTo, origin).toString();
}
