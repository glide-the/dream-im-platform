// [Input] Explicit throwaway PostgreSQL database, local OAuth test identity and installed Better Auth.
// [Output] Real digest persistence, short-lived JWT interoperability, expiry, renewal and revocation checks.
// [Pos] Isolated transaction test. Account linkage is injected, no real user or model is contacted.
// [Sync] 2026-12-26: exercise the Admin side of Dream personal credentials.
import { randomBytes, randomUUID } from "node:crypto";
import { adminAuditLogs } from "@ink-memory/db/schema";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, sql } from "drizzle-orm";
import { it, vi, expect } from "vitest";
import { personalTokens } from "@ink-memory/db/schema/auth";
import { jwks, user, oauthClient, oauthResource, oauthClientResource } from "@ink-memory/db/schema/auth-generated";
import { personalInput, personalOperation } from "./personalTokens";
import { adminPublicKeys, verifyAdminAccessToken } from "./accessToken";
import { SubjectRepository } from "./subjectRepository";
import type { DreamServiceClient } from "./config";

const dsn = process.env.DREAM_TOKEN_ISOLATED_DSN;
it.skipIf(!dsn)("handles the full grant lifecycle in an isolated PostgreSQL transaction", async () => {
  if (!dsn || !/^\/dream_token_isolated_[a-z0-9_]+$/.test(new URL(dsn).pathname)) throw Error("isolated database required");
  const pool = new Pool({connectionString: dsn});
  const resource = "https://dream.example.test/api", issuer = "https://admin.example.test/api/auth";
  const client = "browser-" + randomUUID(), subject = randomUUID(), second = randomUUID();
  const service: DreamServiceClient = {id:"test-service", oauthClientId:client, origin:"https://dream.example.test",
    redirectUri:"https://dream.example.test/callback", secret:randomBytes(32).toString("hex"), backgroundScopes:["capabilities:read"]};
  const scopes = ["dream:read","dream:write","messages:create","messages:count_tokens","models:list"];
  for (const [k,v] of Object.entries({BETTER_AUTH_URL:issuer, BETTER_AUTH_SECRET:randomBytes(32).toString("hex"),
    GOOGLE_CLIENT_ID:"isolated", GOOGLE_CLIENT_SECRET:randomBytes(32).toString("hex"),
    DREAM_API_RESOURCE:resource,AUTH_TRUSTED_ORIGINS:new URL(issuer).origin})) vi.stubEnv(k,v);
  const rollback = new Error("rollback fixture");
  try {
    await drizzle(pool).transaction(async tx => {
      const db = (await tx.execute(sql`select current_database() as name`)).rows[0];
      if (db.name !== new URL(dsn).pathname.slice(1)) throw Error("unexpected database");
      const now = new Date();
      await tx.insert(user).values([subject,second].map(id=>({id,name:"Isolated",email:id+"@example.test",createdAt:now,updatedAt:now})));
      await tx.insert(oauthClient).values({id:randomUUID(),clientId:client,redirectUris:[service.redirectUri],scopes});
      await tx.insert(oauthResource).values({id:randomUUID(),identifier:resource,name:"Isolated",allowedScopes:scopes});
      await tx.insert(oauthClientResource).values({id:randomUUID(),clientId:client,resourceId:resource});
      const actor = vi.spyOn(SubjectRepository.prototype,"findActive").mockImplementation(async id => ({
        canonicalUserId:1n,authUserId:id,platformUserId:"fixture",tier:"free",
      }));
      const fixture = await generateKeyPair("ES256");
      const kid=randomUUID();
      await tx.insert(jwks).values({id:kid,publicKey:JSON.stringify(await exportJWK(fixture.publicKey)),
        privateKey:"unused",createdAt:new Date(0),expiresAt:new Date(1),alg:"ES256"});
      const oauth = (id:string, s:string[]=scopes) => new SignJWT({client_id:client,scope:s.join(" ")})
        .setProtectedHeader({alg:"ES256",kid,typ:"at+jwt"}).setIssuer(issuer).setAudience(resource)
        .setSubject(id).setIssuedAt().setExpirationTime("5m").setJti(randomUUID()).sign(fixture.privateKey);
      const call = (bearer:string, body:object) => personalOperation(tx,service,bearer,personalInput.parse({request_id:randomUUID(),...body}));
      const login = await oauth(subject), other = await oauth(second);
      const create={action:"create",label:"Quest",permission:"read",days:7};
      const resolve={action:"resolve",write:false};
      const result=await call(login,create);
      if (!("token" in result)) throw Error("missing token");
      const {token,item}=result;
      expect(token).toMatch(/^dpt_[A-Za-z0-9_-]{43}$/);
      const stored=(await tx.select().from(personalTokens).where(eq(personalTokens.id,item.id)))[0];
      expect(stored.tokenHash).toHaveLength(64);
      expect(JSON.stringify(stored).includes(token)).toBe(false);
      expect(JSON.stringify(await call(login,{action:"list"})).includes(token)).toBe(false);
      expect(await call(other,{action:"list"})).toEqual({items:[]});
      await expect(call(other,{action:"revoke",id:item.id})).rejects.toMatchObject({status:404});
      await expect(call(token+"X",resolve)).rejects.toMatchObject({status:401});
      await expect(call(token,{...resolve,write:true})).rejects.toMatchObject({status:403});
      const read=await call(token,resolve);
      if (!("access_token" in read)) throw Error("missing grant");
      const verify = async (grant:string)=>verifyAdminAccessToken(new Headers({authorization:"Bearer "+grant}),"dream:read",{keys:await adminPublicKeys(tx)});
      expect(await verify(read.access_token)).toMatchObject({subject,scopes:["dream:read"],clientId:client});
      await expect(call(read.access_token,{action:"list"})).rejects.toMatchObject({status:403});
      const renewed=await call(login,{action:"renew",id:item.id,days:30});
      if (!("item" in renewed)) throw Error("missing renewal");
      expect(renewed.item.last_used_at).toBeTruthy();
      expect(renewed.item.expires_at.getTime()).toBeGreaterThan(item.expires_at.getTime());
      await call(login,{action:"revoke",id:item.id});
      await call(login,{action:"revoke",id:item.id});
      const records = await tx.select().from(adminAuditLogs).where(eq(adminAuditLogs.resource_id, item.id));
      expect(records.map(row => row.action).sort()).toEqual(["dream.personal-token.create", "dream.personal-token.renew",
        "dream.personal-token.revoke", "dream.personal-token.revoke"]);
      expect(JSON.stringify(records).includes(token)).toBe(false);
      expect(JSON.stringify(records).includes(stored.tokenHash)).toBe(false);
      await expect(call(token,resolve)).rejects.toMatchObject({status:401});
      await expect(call(login,{action:"renew",id:item.id,days:7})).rejects.toMatchObject({status:409});
      await expect(call(await oauth(subject,["dream:read","dream:write"]),{...create,permission:"agent"})).rejects.toMatchObject({status:403});
      const agent=await call(login,{...create,permission:"agent"});
      if (!("token" in agent)) throw Error("missing agent token");
      const run=await call(agent.token,{...resolve,write:true});
      if (!("access_token" in run)) throw Error("missing run grant");
      expect((await verify(run.access_token)).scopes).toEqual(scopes);
      const otherService = {...service, id: "separate-service"};
      await expect(personalOperation(tx,otherService,agent.token,
        personalInput.parse({...resolve,request_id:randomUUID()}))).rejects.toMatchObject({status:401});
      await tx.update(oauthClient).set({disabled:true}).where(eq(oauthClient.clientId,client));
      await expect(call(agent.token,resolve)).rejects.toMatchObject({status:403});
      await tx.update(oauthClient).set({disabled:false}).where(eq(oauthClient.clientId,client));
      actor.mockResolvedValueOnce(null);
      await expect(call(agent.token,resolve)).rejects.toMatchObject({status:401});
      await tx.update(personalTokens).set({createdAt:new Date(0),expiresAt:new Date(1)}).where(eq(personalTokens.id,agent.item.id));
      await expect(call(agent.token,resolve)).rejects.toMatchObject({status:401});
      throw rollback;
    }).catch(error=>{if (error!==rollback) throw error;});
  } finally {vi.restoreAllMocks();vi.unstubAllEnvs();await pool.end();}
});
