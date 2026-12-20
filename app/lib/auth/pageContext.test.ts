// [Input] Installed-provider compatible signed query and controlled clock.
// [Output] Context forgery/expiry refusal and restricted login return verification.
// [Pos] Provider-free auth UI context tests.
// [Sync] 2026-12-20: cover signed Google error recovery, expiry and server-rendered entry states.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AuthSignIn from "../../auth/sign-in/AuthSignIn";
import { makeSignature } from "better-auth/crypto";
import { describe, expect, it } from "vitest";
import { validConsentQuery, localLoginReturn, selectedGoogleLogin, googleLoginContext } from "./pageContext";
describe("auth page context", () => {
  it("continues only an exact unexpired signed Google selection", async () => {
    const secret = "fixture-signing-secret-longer-than-32-bytes", now = 1_000_000;
    const query = new URLSearchParams({ client_id: "original-browser", exp: "1100", identity_provider: "google" }); query.sort();
    query.set("sig", await makeSignature(query.toString(), secret));
    expect(await selectedGoogleLogin(query, secret, now)).toBe(true);
    expect(await selectedGoogleLogin(query, secret, now + 100_001)).toBe(false);
    for (const provider of ["github", "", "Google"]) {
      const changed = new URLSearchParams(query); changed.set("identity_provider", provider);
      expect(await selectedGoogleLogin(changed, secret, now)).toBe(false);
    }
    const duplicate = new URLSearchParams(query); duplicate.append("identity_provider", "google");
    expect(await selectedGoogleLogin(duplicate, secret, now)).toBe(false);
    query.set("client_id", "other-client"); expect(await selectedGoogleLogin(query, secret, now)).toBe(false);
    expect(await selectedGoogleLogin(new URLSearchParams({ identity_provider: "google" }), secret, now)).toBe(false);
  });
  it("accepts only the unexpired exact signed OAuth query", async () => {
    const secret = "fixture-signing-secret-longer-than-32-bytes", now = 1_000_000;
    const query = new URLSearchParams({ client_id: "browser", exp: "1100", scope: "openid dream:read" }); query.sort();
    query.set("sig", await makeSignature(query.toString(), secret));
    expect(await validConsentQuery(query, secret, now)).toBe(true);
    expect(await validConsentQuery(query, secret, now + 100_001)).toBe(false);
    query.set("scope", "openid dream:write"); expect(await validConsentQuery(query, secret, now)).toBe(false);
  });
  it("rejects duplicate signature and external/encoded local returns", async () => {
    const query = new URLSearchParams("sig=x&sig=x&exp=1000"); expect(await validConsentQuery(query, "secret", 1)).toBe(false);
    for (const candidate of ["//evil.example", "https://evil.example", "/auth/device?user_code=x&return_to=evil", "/%2f%2fevil"]) expect(localLoginReturn(new URLSearchParams({ return_to: candidate }))).toBe("/admin");
    expect(localLoginReturn(new URLSearchParams({ return_to: "/auth/device?user_code=ABCD-EFGH" }))).toBe("/auth/device?user_code=ABCD-EFGH");
  });
});

describe("iPhone Google login recovery", () => {
  const secret = "isolated-google-entry-secret-for-render-tests";
  const deadline = 1_100_000;
  async function signed() {
    const query = new URLSearchParams({
      client_id: "fixture", redirect_uri: "com.example.mobile.auth:/auth/callback", state: "original",
      identity_provider: "google", exp: String(deadline / 1000), code_challenge: "challenge", code_challenge_method: "S256",
    });
    query.sort();
    query.set("sig", await makeSignature(query.toString(), secret));
    return query;
  }
  async function render(query: URLSearchParams, now: number) {
    const googleContext = await googleLoginContext(query, secret, now);
    const html = renderToStaticMarkup(createElement(AuthSignIn, { returnTo: "/admin", googleContext }));
    return { googleContext, html };
  }
  it("opens Google directly and retries a returned provider error only by user action", async () => {
    const query = await signed();
    const entry = await render(query, deadline - 585_000);
    expect(entry.googleContext?.mode).toBe("open");
    expect(entry.html).not.toMatch(/<form|<input|<button/);
    query.append("error", "invalid_code");
    query.append("error_description", "untrusted detail");
    const error = await render(query, deadline - 585_000);
    expect(error.googleContext).toEqual({ mode: "retry", expiresAt: deadline });
    expect(error.html).toContain("重试 Google 登录");
    expect(error.html).not.toMatch(/<form|<input|创建账号|untrusted detail/);
    expect(query.get("error")).toBe("invalid_code");
    expect(await validConsentQuery(query, secret, deadline - 585_000)).toBe(false);
  });
  it("directs an expired request back to the app without a stale retry", async () => {
    const query = await signed();
    query.append("error", "state_mismatch");
    for (const now of [deadline, deadline + 8_000]) {
      const { googleContext, html } = await render(query, now);
      expect(googleContext).toEqual({ mode: "restart" });
      expect(html).toContain("返回应用");
      expect(html).not.toMatch(/<form|<input|<button|state_mismatch/);
    }
  });
  it("never uses changed, ambiguous or missing signed fields to restart Google", async () => {
    const original = await signed();
    original.append("error", "invalid_code");
    for (const key of ["state", "sig", "exp", "identity_provider", "error", "client_id", "code_challenge", "redirect_uri"]) {
      const duplicate = new URLSearchParams(original); duplicate.append(key, original.get(key)!);
      expect((await render(duplicate, deadline - 10_000)).googleContext?.mode).toBe("restart");
    }
    const missing = new URLSearchParams(original); missing.delete("redirect_uri");
    expect((await render(missing, deadline - 10_000)).googleContext?.mode).toBe("restart");
    for (const key of ["state", "client_id", "code_challenge", "sig", "exp", "redirect_uri"]) {
      const changed = new URLSearchParams(original); changed.set(key, "changed");
      expect((await render(changed, deadline - 10_000)).googleContext?.mode).toBe("restart");
    }
  });
  it("keeps the ordinary sign-in and registration controls", async () => {
    for (const query of ["", "return_to=%2Fauth%2Fdevice%3Fuser_code%3DABCD-EFGH", "identity_provider=google"]) {
      const { googleContext, html } = await render(new URLSearchParams(query), deadline);
      expect(googleContext).toBeNull();
      expect(html).toContain('type="password"');
      expect(html).toContain("创建账号");
    }
  });
});
