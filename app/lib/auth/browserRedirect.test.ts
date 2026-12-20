// [Input] Installed provider's fetch redirect and browser login continuation.
// [Output] Google/device context survives callback; malformed response cannot execute script navigation.
// [Pos] Provider-free interaction contract tests.
// [Sync] 2026-12-20: distinguish a native provider handoff from a manual Web navigation.
import { describe, expect, it } from "vitest";
import { authResponseRedirect, googleLoginCallback, isNativeConsentReturn } from "./browserRedirect";
describe("authentication continuation", () => {
  it("uses installed OAuth response url for consent success and denial", () => {
    expect(authResponseRedirect({ redirect: true, url: "https://dream.example/callback?code=opaque&state=s" })).toBe("https://dream.example/callback?code=opaque&state=s");
    expect(authResponseRedirect({ redirect: true, url: "https://dream.example/callback?error=access_denied&state=s" })).toContain("access_denied");
    for (const data of [null, {}, { url: "javascript:alert(1)" }, { url: "https://user:pass@host.example" }]) expect(authResponseRedirect(data)).toBeNull();
  });
  it("preserves the entire signed OAuth query across Google callback", () => {
    const query = "?client_id=browser&scope=openid+dream%3Aread&state=s&sig=signed&exp=1800000000&ba_iat=1&ba_param=client_id";
    expect(googleLoginCallback("https://admin.example", "/admin", query)).toBe(`https://admin.example/auth/sign-in${query}`);
    expect(googleLoginCallback("https://admin.example", "/auth/device?user_code=ABCD-EFGH", "")).toBe("https://admin.example/auth/device?user_code=ABCD-EFGH");
  });
});

describe("native consent handoff", () => {
  const target = { uri: "com.example.mobile.auth:/auth/callback", state: "original", issuer: "https://auth.example/api/auth" };
  function result(params: string) {
    return { redirect: true, url: target.uri + "?state=original&iss=" + encodeURIComponent(target.issuer) + "&" + params };
  }
  it("recognizes one accepted or declined redirect without allowing manual scheme navigation", () => {
    expect(isNativeConsentReturn(result("code=receipt"), target, true)).toBe(true);
    expect(isNativeConsentReturn(result("error=access_denied"), target, false)).toBe(true);
    expect(authResponseRedirect(result("code=receipt"))).toBeNull();
  });
  it("rejects mismatched target, state, issuer and ambiguous outcomes", () => {
    for (const expected of [{ ...target, uri: target.uri + "x" }, { ...target, state: "other" }, { ...target, issuer: "https://other.example" }]) {
      expect(isNativeConsentReturn(result("code=receipt"), expected, true)).toBe(false);
    }
    for (const suffix of ["", "&state=other", "&iss=other", "&error=access_denied", "&code=other", "#data"]) {
      expect(isNativeConsentReturn(result(suffix ? "code=receipt" + suffix : "code="), target, true)).toBe(false);
    }
    expect(isNativeConsentReturn(result("code=a&error=access_denied"), target, false)).toBe(false);
    expect(isNativeConsentReturn({ ...result("code=a"), redirect: false }, target, true)).toBe(false);
  });
});
