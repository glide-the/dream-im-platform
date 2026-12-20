// [Input] Better Auth Session cookies and the original signed native authorization query.
// [Output] Browser receipt checks for the password handoff and same-window continuation.
// [Pos] Additional account consistency check only. Better Auth verifies the session and grants.
// [Sync] 2026-12-20: keep a resumed native password request bound to the submitted account.
import { getCookies, parseCookies, parseSetCookieHeader, splitSetCookieHeader } from "better-auth/cookies";
import { constantTimeEqual, makeSignature } from "better-auth/crypto";
import {
  authConfiguration, browserAuthOrigin, dreamServiceClients, isAccountAppRedirectUri,
  requiredAuthValue, serviceRedirectUris,
} from "./config";
import { validConsentQuery } from "./pageContext";

// Compare only the exact Session cookie issued for this navigation. The check
// cannot authenticate a user and never accepts a cookie through a URL or body.
function sessionValue(request: Request, issued?: Response) {
  const origin = browserAuthOrigin(request, authConfiguration());
  const name = getCookies({ baseURL: origin }).sessionToken.name;
  if (issued) {
    const cookies = issued.headers.getSetCookie().flatMap(header => splitSetCookieHeader(header))
      .map(header => parseSetCookieHeader(header).get(name)).filter(cookie => cookie !== undefined);
    const cookie = cookies[0];
    return cookies.length === 1 && cookie?.httponly && (cookie["max-age"] ?? 1) > 0
      && (!cookie.expires || cookie.expires.getTime() > Date.now()) && (!origin.startsWith("https:") || cookie.secure)
      ? cookie.value : undefined;
  }
  const values = (request.headers.get("cookie") ?? "").split(";")
    .filter(pair => pair.split("=", 1)[0].trim() === name);
  return values.length === 1 ? parseCookies(values[0]).get(name) : undefined;
}

function checkValue(id: string, value: string) {
  return makeSignature(`dream-password-return:${id}:${value}`, requiredAuthValue("BETTER_AUTH_SECRET"));
}

export async function issuePasswordCheck(request: Request, issued: Response, nonce: string, clientId: string) {
  const value = sessionValue(request, issued);
  if (!value) return null;
  const id = [nonce, Date.now(), Buffer.from(clientId).toString("base64url")].join(".");
  return id + "." + await checkValue(id, value);
}

export async function passwordCheck(request: Request) {
  const proof = request.headers.get("x-dream-password-check") ?? "";
  const fields = /^([\w-]{24})\.(\d+)\.([\w-]+)\.([A-Za-z0-9+/]+={0,2})$/.exec(proof);
  if (!fields) return null;
  const [, nonce, timestamp, client, signature] = fields;
  const value = sessionValue(request);
  if (!value || !constantTimeEqual(signature, await checkValue([nonce, timestamp, client].join("."), value))) return null;
  return { issuedAt: Number(timestamp), clientId: Buffer.from(client, "base64url").toString() };
}

// An app password has already been submitted. Ask the provider for its
// signed continuation before choosing a session, even when a different
// account is currently present in the shared WebKit cookie store.
export function passwordAuthorization(request: Request) {
  if (request.method !== "GET") return request;
  const url = new URL(request.url);
  const query = url.searchParams;
  if (url.pathname !== "/api/auth/oauth2/authorize" || query.has("prompt") || query.has("max_age")
    || (query.has("identity_provider") && query.get("identity_provider") !== "password")
    || query.getAll("identity_provider").length > 1 || query.get("response_type") !== "code"
    || query.get("code_challenge_method") !== "S256" || !query.get("code_challenge") || !query.get("nonce")
    || !query.get("state") || !registeredApp(query)) return request;
  url.searchParams.set("identity_provider", "password");
  const headers = new Headers(request.headers);
  headers.delete("cookie");
  return new Request(url, { headers, signal: request.signal });
}

function registeredApp(query: URLSearchParams) {
  const uri = query.get("redirect_uri");
  return uri && isAccountAppRedirectUri(uri) && query.getAll("redirect_uri").length === 1
    && query.getAll("client_id").length === 1 && dreamServiceClients().some(client =>
      client.oauthClientId === query.get("client_id") && serviceRedirectUris(client).includes(uri));
}

export async function allowPasswordContinuation(request: Request, body: Record<string, unknown>) {
  const query = new URLSearchParams(typeof body.oauth_query === "string" ? body.oauth_query : "");
  const consent = new URL(request.url).pathname === "/api/auth/oauth2/consent";
  const marked = query.getAll("redirect_uri").some(isAccountAppRedirectUri)
    && query.getAll("identity_provider").includes("password");
  if (!marked && !request.headers.has("x-dream-password-check")) return true;
  if (!marked || query.getAll("identity_provider").length !== 1) return false;
  if (consent && body.accept === false) return true;
  if (consent) {
    if (body.accept !== true) return false;
  } else if (body.postLogin !== true || "selected" in body || "created" in body) return false;
  const proof = await passwordCheck(request);
  if (!proof || query.get("client_id") !== proof.clientId || query.get("code_challenge_method") !== "S256"
    || query.get("response_type") !== "code" || !query.getAll("ba_param").length
    || ["prompt", "max_age", "error", "error_description"].some(key => query.has(key))
    || ["client_id", "redirect_uri", "state", "nonce", "response_type", "ba_iat", "exp", "code_challenge", "code_challenge_method"]
      .some(key => query.getAll(key).length !== 1 || !query.get(key))) return false;
  const now = Date.now(), signedAt = Number(query.get("ba_iat"));
  // A prior tab or login must not extend the provider's signed interaction lifetime.
  const lifetime = Number(query.get("exp")) * 1000 - signedAt;
  return Number.isSafeInteger(signedAt) && proof.issuedAt <= signedAt && signedAt <= now && now - proof.issuedAt < lifetime
    && !!registeredApp(query) && await validConsentQuery(query, authConfiguration().secret, now);
}
