// [Input] Installed-provider signed query, exact auth configuration and registered OAuth client.
// [Output] Safe consent display context and restricted local login return.
// [Sync] 2026-12-20: verify the original Google selection before offering a retry in the native browser.
// [Pos] Auth UI context validation; actual grants remain independently verified by Better Auth.
// [Sync] 2026-11-02: continue an explicitly selected Google provider only within the original signed OAuth query.
// [Sync] 2026-09-14: reuse public Better Auth signing primitives; no alternate OAuth issuance.
// [Sync] 2026-12-20: distinguish explicit native login from a lost password session.
import { makeSignature, constantTimeEqual } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { oauthClient } from "@ink-memory/db/schema/auth-generated";
import { AuthBoundaryError, authConfiguration, authScopes, isAccountAppRedirectUri } from "./config";
import { withAuthTransaction } from "./database";
export function searchParamsFromPage(input: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, item);
  return query;
}
export function localLoginReturn(query: URLSearchParams) {
  const candidate = query.get("return_to");
  if (candidate === "/admin") return candidate;
  if (candidate?.startsWith("/auth/device?")) {
    const params = new URLSearchParams(candidate.slice("/auth/device?".length));
    const code = params.get("user_code");
    if (params.size === 1 && code && /^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(code)) return `/auth/device?${new URLSearchParams({ user_code: code }).toString()}`;
  }
  return "/admin";
}
// Installed source utils-D4G5zf06.mjs signs sorted key/value query entries.
// This UI check rejects misleading context before display. The provider still
// verifies the signed query on sign-in/consent and enforces the registered grant.
export async function validConsentQuery(query: URLSearchParams, secret: string, now = Date.now()) {
  const signatures = query.getAll("sig"), expiry = Number(query.get("exp"));
  if (signatures.length !== 1 || !signatures[0] || !Number.isSafeInteger(expiry) || expiry * 1_000 < now) return false;
  const unsigned = new URLSearchParams(query); unsigned.delete("sig");
  const canonical = new URLSearchParams([...unsigned.entries()].sort(([ka, va], [kb, vb]) => ka < kb ? -1 : ka > kb ? 1 : va < vb ? -1 : va > vb ? 1 : 0));
  return constantTimeEqual(signatures[0], await makeSignature(canonical.toString(), secret));
}
export async function selectedGoogleLogin(query: URLSearchParams, secret: string, now = Date.now()) {
  return query.getAll("identity_provider").length === 1 && query.get("identity_provider") === "google"
    && await validConsentQuery(query, secret, now);
}
export type GoogleLoginContext =
  | { mode: "open" | "retry"; expiresAt: number }
  | { mode: "restart" }
  | null;

export async function googleLoginContext(query: URLSearchParams, secret: string, now = Date.now()): Promise<GoogleLoginContext> {
  if (!query.getAll("identity_provider").includes("google")) return null;
  const native = query.getAll("redirect_uri").some(isAccountAppRedirectUri);
  if (!native && !query.has("sig") && !query.getAll("ba_param").includes("identity_provider")) return null;
  const original = new URLSearchParams(query);
  // Better Auth appends these public fields on failure. They cannot select a provider,
  // extend the expiry, supply a callback address or override any signed parameter.
  const failed = original.has("error") || original.has("error_description");
  if (failed) {
    const signed = original.getAll("ba_param");
    for (const name of ["error", "error_description"]) {
      if (signed.includes(name) || original.getAll(name).length > 1) return { mode: "restart" };
      original.delete(name);
    }
  }
  if (["client_id", "state", "redirect_uri", "exp"].some(key => original.getAll(key).length !== 1 || !original.get(key))) {
    return { mode: "restart" };
  }
  const expiresAt = Number(original.get("exp")) * 1000;
  if (expiresAt <= now || !await selectedGoogleLogin(original, secret, now)) return { mode: "restart" };
  return { mode: failed ? "retry" : "open", expiresAt };
}

export type NativePasswordContext = "login" | "restart" | "recover" | null;

export async function nativePasswordContext(query: URLSearchParams, secret: string): Promise<NativePasswordContext> {
  if (!query.getAll("redirect_uri").some(isAccountAppRedirectUri)) return null;
  // The app has already collected the password. Only an explicit, signed
  // authentication prompt can ask for credentials on the provider page.
  const prompt = query.getAll("prompt");
  const password = query.getAll("identity_provider").length === 1 && query.get("identity_provider") === "password";
  if ((query.has("identity_provider") && !password) || query.has("error") || query.has("error_description")
    || query.getAll("redirect_uri").length !== 1 || query.getAll("state").length !== 1 || !query.get("state")
    || !await validConsentQuery(query, secret)) return "restart";
  if (!password && prompt.length === 1 && ["login", "create"].includes(prompt[0])) return "login";
  return password && !prompt.length && !query.has("max_age") && query.get("code_challenge_method") === "S256"
    && query.has("ba_iat") && query.has("ba_param") ? "recover" : "restart";
}

export async function readConsentContext(query: URLSearchParams) {
  const config = authConfiguration();
  if (!await validConsentQuery(query, config.secret) || query.getAll("client_id").length !== 1 || query.getAll("scope").length !== 1 || query.getAll("resource").some(resource => resource !== config.resource)) throw new AuthBoundaryError("AUTH_CONTEXT_INVALID", 400);
  return withAuthTransaction(async tx => {
    const rows = await tx.select({ id: oauthClient.clientId, name: oauthClient.name, disabled: oauthClient.disabled, scopes: oauthClient.scopes, redirects: oauthClient.redirectUris }).from(oauthClient).where(eq(oauthClient.clientId, query.get("client_id")!)).limit(1);
    const client = rows[0]; const scopes = query.get("scope")!.split(/\s+/).filter(Boolean);
    if (!client || client.disabled || !client.redirects.includes(query.get("redirect_uri") ?? "") || scopes.some(scope => !authScopes.includes(scope as typeof authScopes[number]) || !client.scopes?.includes(scope))) throw new AuthBoundaryError("AUTH_CONTEXT_INVALID", 400);
    const uri = query.get("redirect_uri")!;
    const state = query.get("state");
    const nativeReturn = isAccountAppRedirectUri(uri) && query.getAll("redirect_uri").length === 1
      && state && query.getAll("state").length === 1 ? { uri, state, issuer: config.issuer } : null;
    const passwordConsent = !!nativeReturn && query.get("identity_provider") === "password";
    return { clientName: client.name ?? client.id, scopes, resource: config.resource, nativeReturn, passwordConsent };
  });
}
