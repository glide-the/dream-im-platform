// [Input] Migrated disposable PostgreSQL owned by scripts/prepare-chat-continuation-contract.mjs.
// [Output] Search page ownership, keyset, filtering and bounded payload checks via the production service.
// [Pos] Admin Chat search integration tests. The harness owns cluster cleanup.
// [Sync] 2026-12-19: Exercise long text, non-text parts and the legacy search contract.
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chatThreadOperationContracts, threadSearchPolicy } from "./chatThreadDto";
import { runChatThreadOperation, type ChatThreadActor } from "./chatThreadService";

const url = process.env.CHAT_CONTINUATION_TEST_DATABASE_URL;
const name = url ? new URL(url).pathname.slice(1) : "";
const owned = process.env.CHAT_CONTINUATION_TEST_OWNED === "1" && /^ink_chat_continuation_test_[a-f0-9]+$/.test(name);

describe.skipIf(!owned)("Chat search pages in PostgreSQL", () => {
  const pool = new Pool({ connectionString: url, max: 1 });
  const db = drizzle(pool);
  const actor: ChatThreadActor = {
    principal: {
      subject: "search-owner", canonical_user_id: "9007199254740993", client_id: "search-fixture",
      scopes: ["dream:read"], status: "active",
    },
    threadScope: null,
  };
  const largeActor: ChatThreadActor = {
    ...actor,
    principal: { ...actor.principal, subject: "large-search-owner", canonical_user_id: "9007199254740994" },
  };
  const input = {
    deck_id: "search-page", query: "needle", search_scope: "messages", min_score: 0.35, limit: 2, before: null,
  };
  const page = async (overrides: Record<string, unknown> = {}, who = actor) =>
    chatThreadOperationContracts["chat-thread.search-page"].output.parse(await db.transaction(tx =>
      runChatThreadOperation("chat-thread.search-page", { ...input, ...overrides }, who, tx)));

  beforeAll(async () => {
    const identity = await pool.query("SELECT current_database() AS name, current_user AS actor");
    expect(identity.rows[0]).toEqual({ name, actor: "postgres" });
    await pool.query(`
      INSERT INTO users(id, email, password_hash) VALUES
        (9007199254740993, 'search@example.invalid', 'fixture'),
        (9007199254740994, 'large-search@example.invalid', 'fixture'),
        (9007199254740992, 'other-search@example.invalid', 'fixture');
      INSERT INTO decks(id, name, owner_id) VALUES
        ('search-page', 'Pages', 9007199254740993), ('search-text', 'Text', 9007199254740993),
        ('search-large', 'Large', 9007199254740994), ('search-legacy', 'Legacy', 9007199254740994);
      INSERT INTO chat_thread(id, user_id, title, deck_id, updated_at) VALUES
        ('other-owner', 9007199254740992, 'needle', 'search-page', now()),
        ('other-deck', 9007199254740993, 'needle', NULL, now()),
        ('too-long', 9007199254740993, NULL, 'search-page', '2026-12-03T00:00:00Z'),
        ('same-b', 9007199254740993, NULL, 'search-page', '2026-12-02T00:00:00.123457Z'),
        ('same-a', 9007199254740993, NULL, 'search-page', '2026-12-02T00:00:00.123457Z'),
        ('older', 9007199254740993, NULL, 'search-page', '2026-12-02T00:00:00.123456Z'),
        ('null-b', 9007199254740993, NULL, 'search-page', NULL),
        ('null-a', 9007199254740993, NULL, 'search-page', NULL),
        ('title-only', 9007199254740993, 'Needle', 'search-text', now()),
        ('parts', 9007199254740993, 'ordinary', 'search-text', now()),
        ('wildcard-decoy', 9007199254740993, NULL, 'search-text', now()),
        ('short', 9007199254740993, NULL, 'search-text', now()),
        ('oversized', 9007199254740994, NULL, 'search-legacy', now()),
        ('long', 9007199254740994, NULL, 'search-large', now());
      INSERT INTO chat_message(id, thread_id, role, parts)
        SELECT id, id, 'user', '[{"type":"text","text":"Needle"}]' FROM chat_thread
        WHERE id IN ('other-owner','other-deck','same-b','same-a','older','null-b','null-a');
      INSERT INTO chat_message(id, thread_id, role, parts) VALUES
        ('too-long', 'too-long', 'assistant', json_build_array(json_build_object('type','text','text',repeat('x',1000)))::text),
        ('malformed', 'parts', 'assistant', '[{"type":"text",'),
        ('non-array', 'parts', 'assistant', '{"type":"text","text":"hidden"}'),
        ('invalid-jsonb', 'parts', 'assistant', '[{"type":"text","text":"\\u0000"}]'),
        ('good', 'parts', 'assistant', '[{"type":"reasoning","text":"hidden"},{"type":"text","text":"  Alpha  "},{"type":"text","text":"%_中文"}]'),
        ('wildcard-decoy', 'wildcard-decoy', 'user', '[{"type":"text","text":"unrelated中文 Straße　ÄÖ"}]'),
        ('short', 'short', 'user', '[{"type":"text","text":"nedle"}]');
    `);
  });
  afterAll(async () => { await pool.end(); });

  it("filters before limiting and preserves time ties, microseconds and NULL cursors", async () => {
    let before: { id: string; updated_at: string | null } | null = null;
    for (const id of ["same-b", "same-a", "older", "null-b", "null-a"]) {
      const result = await page({ before, limit: 1 });
      expect(result.threads.map(row => row.id)).toEqual([id]);
      expect(result.has_more).toBe(id !== "null-a");
      const row = result.threads[0]!;
      if (id === "same-a") expect(row.updated_at).toContain(".123457");
      before = { id, updated_at: row.updated_at };
    }
    expect(await page({ before })).toEqual({ threads: [], has_more: false });
    const account = await page({ deck_id: null, limit: 100 });
    expect(account.threads.some(row => row.id === "other-deck")).toBe(true);
    expect(account.threads.some(row => row.id === "other-owner")).toBe(false);
  });

  it("uses titles without messages, retains short fuzzy candidates and omits text for empty queries", async () => {
    const deck_id = "search-text";
    const titles = await page({ deck_id, search_scope: "title", min_score: 1 });
    expect(titles.threads).toMatchObject([{ id: "title-only", messages_text: "" }]);
    const messages = await page({ deck_id, limit: 10 });
    expect(messages.threads).toContainEqual(expect.objectContaining({ id: "short", message_score: null, messages_text: "nedle" }));
    expect(messages.threads.some(row => row.id === "title-only")).toBe(false);
    const empty = await page({ deck_id, query: "", search_scope: "all", limit: 10 });
    expect(empty.threads).toHaveLength(4);
    expect(empty.threads.every(row => row.messages_text === "")).toBe(true);
  });

  it("matches literal wildcards and terms, excluding malformed and non-text parts from both contracts", async () => {
    const deck_id = "search-text";
    const exact = await page({ deck_id, query: "%_中文", min_score: 1 });
    expect(exact.threads).toMatchObject([{ id: "parts", message_score: 1 }]);
    const folded = await page({ deck_id, query: "strasse äö", min_score: 1 });
    expect(folded.threads).toMatchObject([{ id: "wildcard-decoy", message_score: 1 }]);
    const partial = await page({ deck_id, query: "alpha missing", limit: 10 });
    expect(partial.threads.find(row => row.id === "parts")?.message_score).toBeCloseTo(0.6);
    const hidden = await page({ deck_id, query: "hidden", min_score: 1 });
    expect(hidden.threads).toEqual([]);
    const legacy = chatThreadOperationContracts["chat-thread.search"].output.parse(await db.transaction(tx =>
      runChatThreadOperation("chat-thread.search", { deck_id }, actor, tx)));
    expect(legacy.threads.find(row => row.id === "parts")?.messages_text).toBe("Alpha\n%_中文");
  });

  it("rejects oversized pages, owner overrides and thread-scoped grants", async () => {
    for (const bad of [{ limit: 0 }, { limit: threadSearchPolicy.pageSize + 1 }, { user_id: "9007199254740992" }]) {
      await expect(page(bad)).rejects.toMatchObject({ code: "INPUT_INVALID" });
    }
    await expect(page({}, { ...actor, threadScope: "same-b" })).rejects.toMatchObject({ code: "DREAM_DELEGATION_ENTITY_DENIED" });
  });

  it("continues a long fuzzy input without advancing the thread cursor or crossing versions", async () => {
    const text = "a".repeat(8200);
    await pool.query("INSERT INTO chat_thread(id, user_id, deck_id) VALUES ('fuzzy',9007199254740994,'search-legacy')");
    await pool.query("INSERT INTO chat_message(id, thread_id, role, parts) VALUES ('fuzzy','fuzzy','user',$1)",
      [JSON.stringify([{ type: "text", text }])]);
    const args = { deck_id: "search-legacy", query: "a".repeat(2000) + "b", limit: 1 };
    const first = (await page(args, largeActor)).threads[0]!;
    expect(first).toMatchObject({ id: "fuzzy", message_score: null, more_text: true });
    const before = { id: first.id, updated_at: first.updated_at, text_offset: [...first.messages_text].length };
    const last = (await page({ ...args, before }, largeActor)).threads[0]!;
    expect(last.more_text).toBe(false);
    expect(first.messages_text + last.messages_text).toBe(text);
    expect((await page({ ...args, before }, actor)).threads).toEqual([]);
    expect((await page({ ...args, before: { ...before, updated_at: null } }, largeActor)).threads).toEqual([]);
  });

  it("rejects legacy responses that would exceed the text budget", async () => {
    await pool.query(`
      INSERT INTO chat_message(id, thread_id, role, parts)
      SELECT 'legacy-' || n, 'oversized', 'user',
             json_build_array(json_build_object('type','text','text',repeat('x', 65536)))::text
      FROM generate_series(1, $1::int) AS n
    `, [Math.floor(threadSearchPolicy.legacyMaxTextBytes / 65536) + 1]);
    await expect(db.transaction(tx => runChatThreadOperation(
      "chat-thread.search", { deck_id: "search-legacy" }, largeActor, tx,
    ))).rejects.toMatchObject({ code: "CHAT_SEARCH_PAGE_REQUIRED" });
  });

  it("finds a late hit without returning 130 MiB of text and tool data", async () => {
    const count = 476;
    await pool.query(`
      INSERT INTO chat_message(id, thread_id, role, parts, created_at)
      SELECT 'large-' || n, 'long', 'assistant', json_build_array(
        json_build_object('type','tool-invocation','text',repeat('private-tool-data', 16384)),
        json_build_object('type','text','text',repeat('x', 8192) || CASE WHEN n=$1 THEN '终点' ELSE '' END)
      )::text, now() + n * interval '1 second' FROM generate_series(1, $1::int) AS n
    `, [count]);
    const size = await pool.query("SELECT sum(octet_length(parts))::int AS bytes FROM chat_message WHERE thread_id='long'");
    const result = await page({ deck_id: "search-large", query: "终点", limit: 1 }, largeActor);
    expect(result.threads).toMatchObject([{ id: "long", message_score: 1 }]);
    expect(result.threads[0]!.messages_text).toContain("终点");
    expect([...result.threads[0]!.messages_text].length).toBeLessThanOrEqual(threadSearchPolicy.excerptCharacters);
    const responseBytes = Buffer.byteLength(JSON.stringify(result));
    expect(size.rows[0].bytes).toBeGreaterThan(130 * 1024 * 1024);
    expect(responseBytes).toBeLessThan(4096);
    console.info("Chat search bytes", { storedParts: size.rows[0].bytes, servicePage: responseBytes });
  }, 120_000);
});
