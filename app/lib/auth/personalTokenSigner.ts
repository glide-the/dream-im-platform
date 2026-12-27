// [Input] An already verified, active personal token grant in an Admin transaction.
// [Output] Short-lived Dream resource token signed with the existing Better Auth JWT plugin.
// [Pos] Server-only plugin, with no HTTP endpoint or independent signing keys.
// [Sync] 2026-12-26: bind the exchange to an owner, audience and original delegated scopes.
import { randomUUID } from "node:crypto";
import { createAuthEndpoint } from "better-auth/api";
import { signJWT } from "better-auth/plugins";
import { z } from "zod";
import { accessTokenLifetimeSeconds, authConfiguration, AuthBoundaryError } from "./config";

export const personalTokenSigner = {
  id: "dream-personal-token",
  endpoints: {
    signDreamGrant: createAuthEndpoint.serverOnly({
      method: "POST",
      body: z.strictObject({
        subject: z.string().min(1), client: z.string().min(1),
        scopes: z.array(z.string()).nonempty(), expires: z.number().int().positive(),
      }),
    }, async ctx => {
      const { issuer, resource } = authConfiguration();
      const { subject, client, scopes, expires } = ctx.body;
      const now = Math.floor(Date.now() / 1000);
      if (expires <= now) throw new AuthBoundaryError("PERSONAL_TOKEN_INVALID", 401);
      const token = await signJWT(ctx, {
        options: { jwks: { keyPairConfig: { alg: "ES256" } } },
        header: { typ: "at+jwt" },
        signingAlgorithm: "ES256",
        payload: { sub: subject, client_id: client, azp: client,
          jti: "dpt:" + randomUUID(), scope: scopes.join(" "), aud: resource, iss: issuer,
          iat: now, exp: Math.min(expires, now + accessTokenLifetimeSeconds) },
      });
      return { access_token: token };
    }),
  },
} as const;
