CREATE TABLE "identity"."dream_personal_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"owner_id" text NOT NULL,
	"service_id" text NOT NULL,
	"client_id" text NOT NULL,
	"label" text NOT NULL,
	"permission" text NOT NULL,
	"scopes" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "dream_personal_tokens_permission" CHECK ("identity"."dream_personal_tokens"."permission" IN ('read','agent')),
	CONSTRAINT "dream_personal_tokens_expiry" CHECK ("identity"."dream_personal_tokens"."expires_at" > "identity"."dream_personal_tokens"."created_at")
);
--> statement-breakpoint
ALTER TABLE "identity"."dream_personal_tokens" ADD CONSTRAINT "dream_personal_tokens_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "identity"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dream_personal_tokens_hash_uidx" ON "identity"."dream_personal_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "dream_personal_tokens_owner_idx" ON "identity"."dream_personal_tokens" USING btree ("owner_id","service_id","created_at");
--> statement-breakpoint
DO $personal_token_acl$
DECLARE
  auth_role name;
  matching_roles integer;
BEGIN
  SELECT count(*)::integer, min(r.rolname)
    INTO matching_roles, auth_role
    FROM pg_roles r
    WHERE r.rolcanlogin AND NOT r.rolsuper AND NOT r.rolcreatedb AND NOT r.rolcreaterole
      AND NOT r.rolreplication AND NOT r.rolbypassrls AND NOT r.rolinherit
      AND NOT EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member=r.oid)
      AND has_table_privilege(r.oid, 'identity.browser_sessions', 'SELECT')
      AND has_table_privilege(r.oid, 'identity.browser_sessions', 'INSERT')
      AND has_table_privilege(r.oid, 'identity.browser_sessions', 'UPDATE')
      AND has_table_privilege(r.oid, 'drizzle.schema_capabilities', 'SELECT');
  IF matching_roles > 1 THEN
    RAISE EXCEPTION 'PERSONAL_TOKEN_AUTH_ROLE_AMBIGUOUS' USING ERRCODE = '55000';
  END IF;
  IF matching_roles = 1 THEN
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE identity.dream_personal_tokens TO %I', auth_role);
  END IF;
END
$personal_token_acl$;
--> statement-breakpoint
INSERT INTO drizzle.schema_capabilities (capability,version,contract_sha256,adopted_from,metadata)
VALUES ('identity.dream-personal-token.v1',1,'1a8797ac3698fb8af117fa22394cbc9a20ff2c9e7a29f5a82879f1b9de0c5680','0088_foamy_tana_nile','{"phase":"expand","stored":"digest","revoke":"terminal"}'::jsonb);
