// [Input] Dream browser form requests and bounded browser form fields.
// [Output] Better Auth email/register/Google navigation with request-origin CORS and safe redirects.
// [Pos] Admin-owned Dream login interaction; Dream renders the form but never receives credentials.
// [Sync] 2026-10-11: bind Session baseURL/cookie to the validated actual Admin browser request.
// [Sync] 2026-09-18: return each Dream browser login to its initiating origin across configured local/public deployment clients.
// [Sync] 2026-12-20: commit the native password session before navigating back to Dream PKCE.
import { randomBytes } from "node:crypto";
import { issuePasswordCheck, passwordCheck } from "./nativePassword";
import { APIError } from "better-auth/api";
import { z } from "zod";
import {
  AuthBoundaryError, dreamServiceClients, isAccountAppRedirectUri, serviceBrowserRedirect, serviceRedirectUris,
} from "./config";
import { createAdminAuth } from "./server";
import { withAuthTransaction } from "./database";
import { productPasswordMinimumLength } from "./password";

const returnLocationDto = z.string().min(1).max(2_048).transform(relativeDreamReturnLocation);
const passwordEntryDto = z.strictObject({
  mode: z.enum(["login", "register"]),
  email: z.email().max(320),
  password: z.string().min(1).max(256),
  name: z.string().max(120).optional(),
  return_to: returnLocationDto,
}).superRefine((input, context) => {
  if (input.mode === "register" && input.password.length < productPasswordMinimumLength) {
    context.addIssue({ code: "too_small", origin: "string", minimum: productPasswordMinimumLength, inclusive: true, path: ["password"], message: "Password is too short." });
  }
});
const googleEntryDto = z.strictObject({ return_to: returnLocationDto });

type PasswordEntry = z.output<typeof passwordEntryDto>;
type GoogleEntry = z.output<typeof googleEntryDto>;
export type DreamBrowserEntryProtocol = Readonly<{
  password(input: PasswordEntry, request: Request, callbackURL: string): Promise<Response>;
  google(input: GoogleEntry, request: Request, callbackURL: string, errorCallbackURL: string): Promise<Response>;
}>;

function hasControlCharacter(value: string) {
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

export function relativeDreamReturnLocation(raw: string): string {
  let decoded = raw;
  for (;;) {
    if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("\\") || hasControlCharacter(decoded)) {
      throw new AuthBoundaryError("AUTH_RETURN_LOCATION_INVALID", 400);
    }
    let next: string;
    try { next = decodeURIComponent(decoded); }
    catch { throw new AuthBoundaryError("AUTH_RETURN_LOCATION_INVALID", 400); }
    if (next === decoded) return raw;
    decoded = next;
  }
}

function requestContext(request: Request): { browserOrigin: string } {
  const services = dreamServiceClients();
  if (services.length < 1) throw new AuthBoundaryError("AUTH_NOT_CONFIGURED");
  const browserOrigin = request.headers.get("origin")?.trim();
  if (!browserOrigin) throw new AuthBoundaryError("INPUT_INVALID", 400);
  return { browserOrigin };
}

async function readForm<T extends z.ZodType>(request: Request, schema: T, allowed: ReadonlySet<string>): Promise<z.output<T>> {
  if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/x-www-form-urlencoded") {
    throw new AuthBoundaryError("FORM_REQUIRED", 415);
  }
  const maximum = Number(process.env.AUTH_MAX_BODY_BYTES ?? 16_384);
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new AuthBoundaryError("AUTH_REQUEST_POLICY_INVALID");
  const reader = request.body?.getReader();
  if (!reader) throw new AuthBoundaryError("INPUT_INVALID", 400);
  const chunks: Uint8Array[] = []; let bytes = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > maximum) { await reader.cancel(); throw new AuthBoundaryError("INPUT_TOO_LARGE", 413); }
      chunks.push(next.value);
    }
    const parameters = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
    for (const key of parameters.keys()) {
      if (!allowed.has(key) || parameters.getAll(key).length !== 1) throw new AuthBoundaryError("INPUT_INVALID", 400);
    }
    const parsed = schema.safeParse(Object.fromEntries(parameters));
    if (!parsed.success) throw new AuthBoundaryError("INPUT_INVALID", 400);
    return parsed.data;
  } finally { reader.releaseLock(); }
}

function startURL(browserOrigin: string, returnTo: string) {
  const target = new URL("/auth/start", browserOrigin);
  target.searchParams.set("return_to", returnTo);
  return target.href;
}

function failureURL(browserOrigin: string, returnTo: string, code: "credentials" | "registration" | "google") {
  const target = new URL(returnTo, browserOrigin);
  target.searchParams.set("auth_error", code);
  return target.href;
}

function copyProtocolCookies(source: Response, destination: Headers) {
  for (const cookie of source.headers.getSetCookie()) destination.append("set-cookie", cookie);
}

function requestsJson(request: Request) {
  return request.headers.get("accept")?.split(",").some(value => value.trim().split(";", 1)[0] === "application/json") ?? false;
}

function navigationResponse(request: Request, browserOrigin: string, location: string, protocol?: Response, status = 200) {
  if (requestsJson(request)) {
    const headers = new Headers({
      "access-control-allow-credentials": "true",
      "access-control-allow-origin": browserOrigin,
      "cache-control": "no-store",
      pragma: "no-cache",
      vary: "Origin",
    });
    if (protocol) copyProtocolCookies(protocol, headers);
    return Response.json(status < 400 ? { next_url: location } : { error: { code: new URL(location).searchParams.get("auth_error") } }, { status, headers });
  }
  const headers = new Headers({ location, "cache-control": "no-store", pragma: "no-cache", "referrer-policy": "no-referrer" });
  if (protocol) copyProtocolCookies(protocol, headers);
  return new Response(null, { status: 303, headers });
}

function defaultProtocol(): DreamBrowserEntryProtocol {
  return {
    async password(input, request, callbackURL) {
      return withAuthTransaction(async tx => {
        const auth = createAdminAuth(tx, request);
        const headers = new Headers(request.headers);
        return input.mode === "register"
          ? auth.api.signUpEmail({ body: { email: input.email, password: input.password, name: input.name?.trim() ?? "", callbackURL }, headers, asResponse: true })
          : auth.api.signInEmail({ body: { email: input.email, password: input.password, rememberMe: true, callbackURL }, headers, asResponse: true });
      });
    },
    async google(_input, request, callbackURL, errorCallbackURL) {
      return withAuthTransaction(tx => createAdminAuth(tx, request).api.signInSocial({
        body: { provider: "google", callbackURL, errorCallbackURL }, headers: new Headers(request.headers), asResponse: true,
      }));
    },
  };
}

// Only the registered loopback login document uses this transition. A normal
// Web form, JSON client or Google request keeps its existing navigation.
function nativePasswordClient(request: Request, origin: string, returnTo: string) {
  if (returnTo !== "/auth/sign-in" || requestsJson(request) || !request.headers.get("accept")?.includes("text/html")) return null;
  const destination = request.headers.get("sec-fetch-dest");
  if (destination && destination !== "document") return null;
  const clients = dreamServiceClients().filter(client => serviceBrowserRedirect(client, origin));
  return clients.length === 1 && serviceRedirectUris(clients[0]).some(isAccountAppRedirectUri)
    ? clients[0].oauthClientId : null;
}

export async function handleDreamPasswordCheck(request: Request) {
  const matched = await passwordCheck(request);
  return new Response(null, { status: matched ? 204 : 409, headers: { "cache-control": "no-store" } });
}

async function nativePasswordReturn(request: Request, issued: Response, location: string, clientId: string) {
  const nonce = randomBytes(18).toString("base64url");
  const proof = await issuePasswordCheck(request, issued, nonce, clientId);
  const headers = new Headers({
    "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer",
    "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
  });
  const failure = "登录未完成，请关闭此窗口并返回应用重试。";
  const head = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>登录</title>';
  if (!proof) return new Response(`${head}<p role="alert">${failure}</p></html>`, { status: 409, headers });
  copyProtocolCookies(issued, headers);
  // Commit the first-party document before starting a new top-level PKCE
  // navigation. Only server-selected loopback origins and the fixed path reach here.
  return new Response(`${head}<p role="status">正在完成登录…</p>
<script nonce="${nonce}">
  try { sessionStorage.removeItem("ink.password-return"); } catch { /* The write below must succeed before navigation. */ }
  fetch("/auth/dream/password", {
    mode: "same-origin", credentials: "same-origin", cache: "no-store", redirect: "error",
    headers: { "x-dream-password-check": "${proof}" }
  }).then(response => {
    if (response.status !== 204) throw new Error();
    sessionStorage.setItem("ink.password-return", "${proof}");
    location.replace(${JSON.stringify(location).replaceAll("<", "\\u003c")});
  }).catch(() => { document.querySelector("p").textContent = "${failure}"; });
</script><noscript>${failure}</noscript></html>`, { headers });
}

export async function handleDreamPasswordEntry(request: Request, protocol: DreamBrowserEntryProtocol = defaultProtocol()) {
  const { browserOrigin } = requestContext(request);
  let input: PasswordEntry;
  try { input = await readForm(request, passwordEntryDto, new Set(["mode", "email", "password", "name", "return_to"])); }
  catch (error) {
    if (error instanceof AuthBoundaryError) throw error;
    throw new AuthBoundaryError("INPUT_INVALID", 400);
  }
  const callbackURL = startURL(browserOrigin, input.return_to);
  try {
    const response = await protocol.password(input, request, callbackURL);
    if (!response.ok) return navigationResponse(request, browserOrigin, failureURL(browserOrigin, input.return_to, input.mode === "register" ? "registration" : "credentials"), undefined, 401);
    const clientId = nativePasswordClient(request, browserOrigin, input.return_to);
    if (clientId) return nativePasswordReturn(request, response, callbackURL, clientId);
    return navigationResponse(request, browserOrigin, callbackURL, response);
  } catch (error) {
    if (error instanceof APIError) return navigationResponse(request, browserOrigin, failureURL(browserOrigin, input.return_to, input.mode === "register" ? "registration" : "credentials"), undefined, 401);
    throw error;
  }
}

export async function handleDreamGoogleEntry(request: Request, protocol: DreamBrowserEntryProtocol = defaultProtocol()) {
  const { browserOrigin } = requestContext(request);
  const input = await readForm(request, googleEntryDto, new Set(["return_to"]));
  const callbackURL = startURL(browserOrigin, input.return_to);
  const errorCallbackURL = failureURL(browserOrigin, input.return_to, "google");
  try {
    const response = await protocol.google(input, request, callbackURL, errorCallbackURL);
    const destination = response.headers.get("location");
    if (!response.ok || !destination) return navigationResponse(request, browserOrigin, errorCallbackURL, undefined, 400);
    const parsed = new URL(destination);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new AuthBoundaryError("AUTH_PROVIDER_RESPONSE_INVALID");
    return navigationResponse(request, browserOrigin, parsed.href, response);
  } catch (error) {
    if (error instanceof APIError) return navigationResponse(request, browserOrigin, errorCallbackURL, undefined, 400);
    throw error;
  }
}

export function dreamBrowserEntryFailure(error: unknown) {
  const boundary = error instanceof AuthBoundaryError ? error : new AuthBoundaryError("AUTH_SERVICE_UNAVAILABLE");
  return Response.json({ error: { code: boundary.code, message: boundary.status >= 500 ? "Authentication is unavailable." : "This request could not be completed." } }, { status: boundary.status, headers: { "cache-control": "no-store" } });
}
