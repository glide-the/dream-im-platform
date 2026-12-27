// [Input] Authenticated Dream service with a current user or a personal bearer.
// [Output] Owner metadata, a one-time secret, or an internal short-lived OAuth credential.
// [Pos] Admin owns digests, privileges, expiry, renewal, and revocation.
// [Sync] 2026-12-26: first-party personal tokens for Dream settings and Agent clients.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { adminAuditLogs } from "@ink-memory/db/schema";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { personalTokens as tokens } from "@ink-memory/db/schema/auth";
import { schemaCapabilities } from "@ink-memory/db/schema/capabilities";
import { oauthClient, oauthClientResource, oauthResource } from "@ink-memory/db/schema/auth-generated";
import capability from "../../../drizzle/contracts/identity-dream-personal-token-v1.json";
import { authConfiguration, AuthBoundaryError, type DreamServiceClient } from "./config";
import { adminPublicKeys, verifyAdminAccessToken } from "./accessToken";
import { SubjectRepository } from "./subjectRepository";
import { createAdminAuth } from "./server";
import { withAuthTransaction, type AuthTransaction } from "./database";
import { requestIdDto } from "./dto";
import { handleInternalAuthRequest, parseAuthDto } from "./internalHandler";
import { hasDelegatedUserBearer } from "./serviceIdentity";

const privileges = {
  read: ["dream:read"],
  agent: ["dream:read", "dream:write", "messages:create", "messages:count_tokens", "models:list"],
};
const base = { request_id: requestIdDto };
const lifetime = z.union([z.literal(7), z.literal(30), z.literal(90)]);
export const personalInput = z.discriminatedUnion("action", [
  z.strictObject({ ...base, action: z.literal("create"), label: z.string().trim().min(1).max(64).regex(/^[^\p{Cc}\p{Cf}]+$/u),
    permission: z.enum(["read", "agent"]), days: lifetime }),
  z.strictObject({ ...base, action: z.literal("list") }),
  z.strictObject({ ...base, action: z.literal("renew"), id: z.uuid(), days: lifetime }),
  z.strictObject({ ...base, action: z.literal("revoke"), id: z.uuid() }),
  z.strictObject({ ...base, action: z.literal("resolve"), write: z.boolean() }),
]);
type Input = z.infer<typeof personalInput>;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const metadataFields = { id: tokens.id, label: tokens.label, permission: tokens.permission,
  expires_at: tokens.expiresAt, created_at: tokens.createdAt, last_used_at: tokens.lastUsedAt, revoked_at: tokens.revokedAt };
const invalid = () => new AuthBoundaryError("PERSONAL_TOKEN_INVALID", 401);
const denied = () => new AuthBoundaryError("PERSONAL_TOKEN_DENIED", 403);
function scopesFor(permission: string) {
  if (permission !== "agent" && permission !== "read") throw denied();
  return privileges[permission];
}
async function allowed(tx: AuthTransaction, client: string, scopes: string[]) {
  const [policy] = await tx.select({ scopes: oauthClient.scopes, allowed: oauthResource.allowedScopes })
    .from(oauthClient).innerJoin(oauthClientResource, eq(oauthClient.clientId, oauthClientResource.clientId))
    .innerJoin(oauthResource, eq(oauthResource.identifier, oauthClientResource.resourceId))
    .where(and(eq(oauthClient.clientId, client), eq(oauthResource.identifier, authConfiguration().resource),
      eq(oauthClient.disabled, false), eq(oauthResource.disabled, false),
      eq(oauthClient.dpopBoundAccessTokens, false), eq(oauthResource.dpopBoundAccessTokensRequired, false)));
  if (!policy || !scopes.every(s => policy.scopes?.includes(s) && policy.allowed?.includes(s))) throw denied();
}

export async function personalOperation(tx: AuthTransaction, service: DreamServiceClient, bearer: string, input: Input) {
  const [ready] = await tx.select({ version: schemaCapabilities.version }).from(schemaCapabilities)
    .where(and(eq(schemaCapabilities.capability, capability.capability), eq(schemaCapabilities.version, capability.version),
      eq(schemaCapabilities.contractSha256, capability.contract_sha256)));
  if (!ready) throw new AuthBoundaryError("PERSONAL_TOKEN_SCHEMA_NOT_READY");
  const client = service.oauthClientId;
  const binding = and(eq(tokens.serviceId, service.id), eq(tokens.clientId, client));
  const active = and(isNull(tokens.revokedAt), gt(tokens.expiresAt, sql`clock_timestamp()`));
  const subjects = new SubjectRepository(tx);
  if (input.action === "resolve") {
    if (!/^dpt_[A-Za-z0-9_-]{43}$/.test(bearer)) throw invalid();
    const [row] = await tx.update(tokens).set({ lastUsedAt: sql`clock_timestamp()` })
      .where(and(binding, active, eq(tokens.tokenHash, digest(bearer))))
      .returning({ owner: tokens.ownerId, permission: tokens.permission, scopes: tokens.scopes, expires: tokens.expiresAt });
    if (!row || !await subjects.findActive(row.owner)) throw invalid();
    const scopes = scopesFor(row.permission);
    if ((input.write && row.permission !== "agent") || !scopes.every(scope => row.scopes.includes(scope))) throw denied();
    await allowed(tx, client, scopes);
    return createAdminAuth(tx).api.signDreamGrant({ body: { subject: row.owner, client, scopes,
      expires: Math.floor(row.expires.getTime() / 1000) } });
  }

  const verified = await verifyAdminAccessToken(new Headers({ authorization: "Bearer " + bearer }),
    input.action === "list" ? "dream:read" : "dream:write", { keys: await adminPublicKeys(tx) });
  if (verified.clientId !== client || verified.tokenId.startsWith("dpt:") ||
      !await subjects.findActive(verified.subject)) throw denied();
  const owner = and(binding, eq(tokens.ownerId, verified.subject));
  if (input.action === "list") {
    const items = await tx.select(metadataFields).from(tokens).where(owner).orderBy(desc(tokens.createdAt));
    return { items };
  }
  const audit = async (item: { id: string; permission: string; expires_at: Date }) => {
    await tx.insert(adminAuditLogs).values({
      id: "audit_" + randomUUID().replaceAll("-", ""),
      actor_type: "service", actor_id: service.id, request_id: input.request_id,
      action: "dream.personal-token." + input.action, resource_type: "dream_personal_token", resource_id: item.id,
      metadata: { subject: verified.subject, permission: item.permission, expires_at: item.expires_at.toISOString() },
    });
  };
  if (input.action === "create") {
    const scopes = scopesFor(input.permission);
    if (!scopes.every(scope => verified.scopes.includes(scope))) throw denied();
    await allowed(tx, client, scopes);
    const token = "dpt_" + randomBytes(32).toString("base64url");
    const [item] = await tx.insert(tokens).values({
      id: randomUUID(), label: input.label, ownerId: verified.subject, tokenHash: digest(token),
      serviceId: service.id, clientId: client, permission: input.permission, scopes,
      expiresAt: sql`now() + ${input.days} * interval '1 day'`,
    }).returning(metadataFields);
    await audit(item);
    return { item, token };
  }
  const target = and(owner, eq(tokens.id, input.id));
  if (input.action === "revoke") {
    const [item] = await tx.update(tokens).set({ revokedAt: sql`coalesce(${tokens.revokedAt}, clock_timestamp())` })
      .where(target).returning(metadataFields);
    if (!item) throw new AuthBoundaryError("PERSONAL_TOKEN_NOT_FOUND", 404);
    await audit(item);
    return { item };
  }
  const [current] = await tx.select({ permission: tokens.permission }).from(tokens).where(target).for("update");
  if (!current) throw new AuthBoundaryError("PERSONAL_TOKEN_NOT_FOUND", 404);
  const scopes = scopesFor(current.permission);
  if (!scopes.every(scope => verified.scopes.includes(scope))) throw denied();
  await allowed(tx, client, scopes);
  const [item] = await tx.update(tokens).set({ expiresAt: sql`${tokens.expiresAt} + ${input.days} * interval '1 day'` })
    .where(and(target, active)).returning(metadataFields);
  if (!item) throw new AuthBoundaryError("PERSONAL_TOKEN_INACTIVE", 409);
  await audit(item);
  return { item };
}

export async function handlePersonalTokens(request: Request) {
  return handleInternalAuthRequest(request, async (service, setId) => {
    const bearer = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9._~-]+)$/)?.[1];
    if (!hasDelegatedUserBearer(request) || !bearer) throw invalid();
    const input = await parseAuthDto(request, personalInput);
    setId(input.request_id);
    return withAuthTransaction(tx => personalOperation(tx, service, bearer, input));
  });
}
