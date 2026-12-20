// [Input] Dream browser form requests and an injected Better Auth protocol boundary.
// [Output] Origin, DTO, redirect and credential-containment contract evidence.
// [Pos] Provider-free tests for the Admin-owned Dream browser login ingress.
// [Sync] 2026-09-18: cover initiating-origin redirects for local and public Dream browser entry.
// [Sync] 2026-12-20: cover first-party app login, registration, exact session receipt and legacy forms.
import { makeSignature } from "better-auth/crypto";
import { allowPasswordContinuation, passwordAuthorization } from "./nativePassword";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  handleDreamGoogleEntry,
  handleDreamPasswordCheck,
  handleDreamPasswordEntry,
  relativeDreamReturnLocation,
  type DreamBrowserEntryProtocol,
} from "./dreamBrowserEntry";

const dreamOrigin = "https://dream.example";
const service = {
  id: "dream",
  secret: "s".repeat(32),
  origin: dreamOrigin,
  oauthClientId: "dream-browser",
  redirectUri: `${dreamOrigin}/auth/callback`,
  backgroundScopes: ["capabilities:read"],
};

function form(path: string, fields: Record<string, string>, origin = dreamOrigin) {
  return new Request(`https://admin.example${path}`, {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
}

function protocol(overrides: Partial<DreamBrowserEntryProtocol> = {}): DreamBrowserEntryProtocol {
  return {
    password: vi.fn(async () => new Response(JSON.stringify({ user: { id: "private" } }), {
      headers: [["content-type", "application/json"], ["set-cookie", "better-auth.session=opaque; HttpOnly; SameSite=Lax"]],
    })),
    google: vi.fn(async () => new Response(JSON.stringify({ redirect: true }), {
      headers: [["location", "https://accounts.google.com/o/oauth2/v2/auth?state=opaque"], ["set-cookie", "better-auth.state=opaque; HttpOnly; SameSite=Lax"]],
    })),
    ...overrides,
  };
}

beforeEach(() => vi.stubEnv("DREAM_DATA_SERVICE_CLIENTS", JSON.stringify([service])));
afterEach(() => vi.unstubAllEnvs());

describe("Dream browser entry", () => {
  it("creates the Admin session then enters the existing Dream PKCE flow", async () => {
    const auth = protocol();
    const response = await handleDreamPasswordEntry(form("/auth/dream/password", {
      mode: "login", email: "member@example.com", password: "private-value", return_to: "/story-workspace/chat?deck=1",
    }), auth);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${dreamOrigin}/auth/start?return_to=%2Fstory-workspace%2Fchat%3Fdeck%3D1`);
    expect(response.headers.getSetCookie()).toContain("better-auth.session=opaque; HttpOnly; SameSite=Lax");
    expect(await response.text()).toBe("");
    expect(response.headers.get("location")).not.toContain("member%40example.com");
    expect(response.headers.get("location")).not.toContain("private-value");
    expect(auth.password).toHaveBeenCalledWith(expect.objectContaining({ mode: "login", email: "member@example.com" }), expect.any(Request), `${dreamOrigin}/auth/start?return_to=%2Fstory-workspace%2Fchat%3Fdeck%3D1`);
  });

  it("accepts any browser origin but rejects duplicate fields and non-relative returns before authentication", async () => {
    const auth = protocol();
    const otherOriginRequest = form("/auth/dream/password", {
      mode: "login", email: "member@example.com", password: "private-value", return_to: "/",
    }, "https://other.example");
    otherOriginRequest.headers.set("accept", "application/json");
    const otherOriginResponse = await handleDreamPasswordEntry(otherOriginRequest, auth);
    expect(otherOriginResponse.status).toBe(200);
    expect(otherOriginResponse.headers.get("access-control-allow-origin")).toBe("https://other.example");
    expect(await otherOriginResponse.json()).toEqual({ next_url: "https://other.example/auth/start?return_to=%2F" });

    const duplicate = new URLSearchParams({ mode: "login", email: "member@example.com", password: "private-value", return_to: "/" });
    duplicate.append("email", "second@example.com");
    await expect(handleDreamPasswordEntry(new Request("https://admin.example/auth/dream/password", {
      method: "POST", headers: { origin: dreamOrigin, "content-type": "application/x-www-form-urlencoded" }, body: duplicate,
    }), auth)).rejects.toMatchObject({ code: "INPUT_INVALID", status: 400 });

    expect(() => relativeDreamReturnLocation("https://other.example/")).toThrow("AUTH_RETURN_LOCATION_INVALID");
    expect(() => relativeDreamReturnLocation("/%2fother.example/")).toThrow("AUTH_RETURN_LOCATION_INVALID");
    expect(auth.password).toHaveBeenCalledTimes(1);
  });

  it("returns a localhost Dream login to the same localhost origin", async () => {
    const localhostOrigin = "http://localhost:5173";
    vi.stubEnv("DREAM_DATA_SERVICE_CLIENTS", JSON.stringify([
      service,
      { ...service, id: "dream-local", origin: localhostOrigin, oauthClientId: "dream-browser-local", redirectUri: `${localhostOrigin}/auth/callback` },
    ]));
    const request = form("/auth/dream/google", { return_to: "/story-workspace/chat?deck=local" }, localhostOrigin);
    request.headers.set("accept", "application/json");
    const auth = protocol();

    const response = await handleDreamGoogleEntry(request, auth);

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(localhostOrigin);
    expect(auth.google).toHaveBeenCalledWith(
      expect.objectContaining({ return_to: "/story-workspace/chat?deck=local" }),
      expect.any(Request),
      "http://localhost:5173/auth/start?return_to=%2Fstory-workspace%2Fchat%3Fdeck%3Dlocal",
      "http://localhost:5173/story-workspace/chat?deck=local&auth_error=google",
    );
  });

  it("returns only a safe product error when credentials are rejected", async () => {
    const auth = protocol({ password: vi.fn(async () => Response.json({ detail: "private upstream reason" }, { status: 401 })) });
    const response = await handleDreamPasswordEntry(form("/auth/dream/password", {
      mode: "login", email: "member@example.com", password: "private-value", return_to: "/story-workspace/chat?deck=1",
    }), auth);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${dreamOrigin}/story-workspace/chat?deck=1&auth_error=credentials`);
    expect(await response.text()).toBe("");
  });

  it("supports exact-origin credentialed browser fetch without exposing the Better Auth response", async () => {
    const auth = protocol();
    const request = form("/auth/dream/password", {
      mode: "login", email: "member@example.com", password: "private-value", return_to: "/story-workspace/chat",
    });
    request.headers.set("accept", "application/json");
    const response = await handleDreamPasswordEntry(request, auth);
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(dreamOrigin);
    expect(response.headers.get("access-control-allow-credentials")).toBe("true");
    expect(response.headers.getSetCookie()).toContain("better-auth.session=opaque; HttpOnly; SameSite=Lax");
    expect(await response.json()).toEqual({ next_url: `${dreamOrigin}/auth/start?return_to=%2Fstory-workspace%2Fchat` });
  });

  it("enforces the product registration password policy before Better Auth", async () => {
    const auth = protocol();
    await expect(handleDreamPasswordEntry(form("/auth/dream/password", {
      mode: "register", name: "Member", email: "member@example.com", password: "short", return_to: "/",
    }), auth)).rejects.toMatchObject({ code: "INPUT_INVALID", status: 400 });
    expect(auth.password).not.toHaveBeenCalled();
  });

  it("forwards only a validated HTTPS Google authorization destination", async () => {
    const auth = protocol();
    const response = await handleDreamGoogleEntry(form("/auth/dream/google", { return_to: "/story-workspace/chat" }), auth);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://accounts.google.com/o/oauth2/v2/auth?state=opaque");
    expect(response.headers.getSetCookie()).toContain("better-auth.state=opaque; HttpOnly; SameSite=Lax");

    const unsafe = protocol({ google: vi.fn(async () => new Response(null, { headers: { location: "http://accounts.google.com/" } })) });
    await expect(handleDreamGoogleEntry(form("/auth/dream/google", { return_to: "/" }), unsafe)).rejects.toMatchObject({ code: "AUTH_PROVIDER_RESPONSE_INVALID" });
  });

  it("returns the Google destination as a bounded CORS DTO for the Dream product card", async () => {
    const request = form("/auth/dream/google", { return_to: "/story-workspace/chat" });
    request.headers.set("accept", "application/json");
    const response = await handleDreamGoogleEntry(request, protocol());
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(dreamOrigin);
    expect(await response.json()).toEqual({ next_url: "https://accounts.google.com/o/oauth2/v2/auth?state=opaque" });
  });
});

describe("app password handoff", () => {
  const appOrigin = "http://localhost:5173";
  const path = "/auth/dream/password";
  const session = "__Secure-better-auth.session_token=fixture-value%2Bencoded%3D";
  const issued = session + "; Path=/; Secure; HttpOnly; SameSite=Lax";
  const fields = { mode: "login", email: "fixture@example.test", password: "private-value", return_to: "/auth/sign-in" };
  beforeEach(() => {
    vi.stubEnv("DREAM_DATA_SERVICE_CLIENTS", JSON.stringify([{
      ...service, origin: appOrigin, redirectUri: appOrigin + "/auth/callback",
      redirectUris: ["com.example.mobile.auth:/auth/callback"],
    }]));
    vi.stubEnv("BETTER_AUTH_SECRET", "fixture-signing-secret-for-password-return");
    vi.stubEnv("BETTER_AUTH_URL", "https://admin.example/api/auth");
    vi.stubEnv("AUTH_TRUSTED_ORIGINS", "https://admin.example," + appOrigin);
    vi.stubEnv("DREAM_API_RESOURCE", appOrigin + "/api");
    vi.stubEnv("GOOGLE_CLIENT_ID", "fixture");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "fixture");
  });
  function entry(mode = "login", origin = appOrigin) {
    const request = form(path, { ...fields, mode }, origin);
    request.headers.set("accept", "text/html,application/xhtml+xml");
    request.headers.set("sec-fetch-dest", "document");
    return request;
  }
  function cookies(...lines: string[]) {
    return protocol({ password: async () => {
      const headers = new Headers();
      for (const line of lines) headers.append("set-cookie", line);
      return new Response(null, { headers });
    } });
  }
  function authorization() {
    return new URLSearchParams({
      client_id: service.oauthClientId, redirect_uri: "com.example.mobile.auth:/auth/callback", nonce: "from-app",
      state: "original", response_type: "code", code_challenge: "challenge", code_challenge_method: "S256",
    });
  }
  it("resolves the registered app password session only in the signed continuation", () => {
    const url = new URL("https://admin.example/api/auth/oauth2/authorize");
    url.search = authorization().toString();
    const original = new Request(url, { headers: { cookie: session, accept: "text/html" } });
    const next = passwordAuthorization(original);
    expect(original.headers.get("cookie")).toBe(session);
    expect(next.headers.has("cookie")).toBe(false);
    expect(next.headers.get("accept")).toBe("text/html");
    const expected = authorization(); expected.set("identity_provider", "password");
    expect(new URL(next.url).searchParams).toEqual(expected);
    for (const [name, value] of [
      ["prompt", "login"], ["identity_provider", "google"], ["max_age", "0"], ["redirect_uri", appOrigin + "/auth/callback"],
      ["redirect_uri", "com.example.other.auth:/auth/callback"], ["client_id", "other"], ["code_challenge_method", "plain"],
    ]) {
      const unchanged = new URL(url); unchanged.searchParams.set(name, value);
      const request = new Request(unchanged, { headers: original.headers });
      expect(passwordAuthorization(request)).toBe(request);
    }
  });
  it("checks the same account, signed transaction and registered client at continuation and approval", async () => {
    const result = await handleDreamPasswordEntry(entry(), cookies(issued));
    const proof = /"x-dream-password-check": "([^"]+)"/.exec(await result.text())![1];
    const now = Date.now();
    const signed = async (overrides: Record<string, string> = {}) => {
      const query = authorization();
      query.set("identity_provider", "password");
      query.set("ba_iat", String(now)); query.set("exp", String(Math.floor(now / 1000) + 600));
      for (const [key, value] of Object.entries(overrides)) query.set(key, value);
      query.set("ba_param", "identity_provider"); query.sort();
      query.set("sig", await makeSignature(query.toString(), process.env.BETTER_AUTH_SECRET!));
      return query.toString();
    };
    const web = new Request("https://admin.example/api/auth/oauth2/consent", { method: "POST" });
    expect(await allowPasswordContinuation(web, {
      oauth_query: await signed({ redirect_uri: appOrigin + "/auth/callback" }), accept: true,
    })).toBe(true);
    const oauth_query = await signed();
    for (const step of ["continue", "consent"]) {
      const request = (cookie = session, check = proof) => new Request("https://admin.example/api/auth/oauth2/" + step, {
        method: "POST", headers: { cookie, "x-dream-password-check": check },
      });
      const decision = step === "continue" ? { postLogin: true } : { accept: true };
      const body = { oauth_query, ...decision };
      expect(await allowPasswordContinuation(request(), body)).toBe(true);
      for (const invalid of [request(""), request(session + ";" + session), request(session.replace("fixture", "old")),
        request(session, ""), request(session, proof + "a")]) {
        expect(await allowPasswordContinuation(invalid, body)).toBe(false);
      }
      for (const changed of [
        oauth_query + "&extra=1", await signed({ client_id: "other" }), await signed({ prompt: "login" }),
        await signed({ redirect_uri: "com.example.other.auth:/auth/callback" }), await signed({ ba_iat: "1" }),
        await signed({ exp: "1" }), await signed({ code_challenge_method: "plain" }),
      ]) expect(await allowPasswordContinuation(request(), { ...decision, oauth_query: changed })).toBe(false);
      if (step === "consent") {
        expect(await allowPasswordContinuation(request("", ""), { oauth_query, accept: false })).toBe(true);
      } else {
        expect(await allowPasswordContinuation(request(), { oauth_query, selected: true })).toBe(false);
      }
    }
  });
  function verify(cookie: string, proof: string) {
    return handleDreamPasswordCheck(new Request("https://admin.example" + path, {
      headers: { cookie, "x-dream-password-check": proof },
    }));
  }
  it.each(["login", "register"])("commits %s before starting PKCE, checking the exact issued cookie", async mode => {
    const response = await handleDreamPasswordEntry(entry(mode), cookies(issued, "other=1; HttpOnly"));
    expect(response.status).toBe(200);
    expect(response.headers.has("location")).toBe(false);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.getSetCookie()).toEqual([issued, "other=1; HttpOnly"]);
    const html = await response.text();
    const nonce = /<script nonce="([^"]+)"/.exec(html)![1];
    expect(response.headers.get("content-security-policy")).toContain("script-src 'nonce-" + nonce + "'");
    expect(html).toContain('location.replace("http://localhost:5173/auth/start?return_to=%2Fauth%2Fsign-in")');
    expect(html).toContain('redirect: "error"');
    expect(html).not.toMatch(/<form|fixture-value|private-value|fixture@example|session_token|\/admin/);
    const proof = /"x-dream-password-check": "([^"]+)"/.exec(html)![1];
    const ok = await verify("other=1; " + session, proof);
    expect(ok.status).toBe(204);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(ok.headers.has("access-control-allow-origin")).toBe(false);
    expect(await ok.text()).toBe("");
    for (const wrong of ["", session.replace("fixture-value", "previous-account"), session + "; " + session,
      session.replace("__Secure-", ""), session.replace("session_token", "session-token")]) {
      expect((await verify(wrong, proof)).status).toBe(409);
    }
    expect((await verify(session, "")).status).toBe(409);
    expect((await verify(session, proof + "x")).status).toBe(409);
  });

  it("does not continue with no session, duplicate, cleared, insecure or script-readable cookies", async () => {
    for (const invalid of [[], [issued, issued], [issued + "; Max-Age=0"], [issued + "; Expires=Thu, 01 Jan 1970 00:00:00 GMT"],
      [issued.replace("; Secure", "")], [issued.replace("; HttpOnly", "")], [issued.replace("__Secure-", "")]]) {
      const stopped = await handleDreamPasswordEntry(entry(), cookies(...invalid));
      expect(stopped.status).toBe(409);
      expect(stopped.headers.getSetCookie()).toEqual([]);
      expect(await stopped.text()).not.toMatch(/<form|location.replace|fixture-value/);
    }
  });
  it("keeps ordinary web, JSON, errors and Google on the existing paths", async () => {
    const web = entry("login", "https://dream.example");
    const framed = entry(); framed.headers.set("sec-fetch-dest", "iframe");
    const ordinary = entry("login", "http://localhost:5174");
    for (const request of [web, framed, ordinary]) {
      const result = await handleDreamPasswordEntry(request, cookies(issued));
      expect(result.status).toBe(303);
      expect(result.headers.get("location")).toContain("/auth/start?");
    }
    const json = entry(); json.headers.set("accept", "application/json");
    expect(await (await handleDreamPasswordEntry(json, cookies(issued))).json()).toEqual({
      next_url: appOrigin + "/auth/start?return_to=%2Fauth%2Fsign-in",
    });
    for (const mode of ["login", "register"]) {
      const denied = await handleDreamPasswordEntry(entry(mode), protocol({ password: async () => new Response(null, { status: 401 }) }));
      expect(denied.status).toBe(303);
      expect(denied.headers.get("location")).toBe(appOrigin + "/auth/sign-in?auth_error=" + (mode === "login" ? "credentials" : "registration"));
    }
    const google = form("/auth/dream/google", { return_to: fields.return_to }, appOrigin);
    google.headers.set("accept", "text/html");
    const response = await handleDreamGoogleEntry(google, protocol());
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toMatch(/^https:\/\/accounts\.google\.com\//);
  });
});
