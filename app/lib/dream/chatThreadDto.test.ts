// [Sync] 2026-12-19: require bounded search, literal parameters and summary-only title and empty searches.
// [Sync] 2026-09-27: task-session navigation DTO rejects identity leakage and invalid link states.
// [Sync] 2026-09-26: queue DTO rejects invalid statuses, revisions and claim payloads.
// [Input] Legacy immutable envelope/projection and exact timestamp/identity requirements.
// [Output] Provider-free strict DTO, malformed-data and precision regression evidence.
// [Pos] Primary-owned deterministic Thread/message contract tests.
// [Sync] 2026-09-14: protect original CAS JSON identity, final projection and microsecond/null semantics.
import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { searchPageQuery } from "./chatThreadSearch";
import { canonicalMessageJson, chatThreadDto, decodeChatMessage, messagePersistInputDto, messagePageInputDto, pgTimestampToIso, queueEntryDto, queueTransitionInputDto, taskSessionLinksResultDto, threadCreateInputDto, threadSearchPageInputDto, threadSearchPolicy } from "./chatThreadDto";
import { validateChatThreadActor } from "./chatThreadService";
import { principalDto } from "../auth/dto";
const projection = {
  thread_id: "thread-a", message_id: "message-a", role: "assistant",
  parts: [{ type: "reasoning", text: "process" }, { type: "text", text: "answer" }],
  metadata: { turnId: "turn-a", turnStatus: "completed", finalPartIndex: 1 },
  history_final_text: "answer", history_process_available: true, history_projection_version: 1,
};
const principal = principalDto.parse({ subject: "subject-a", canonical_user_id: "9007199254740993", client_id: "browser-a", scopes: ["dream:read", "dream:write"], status: "active" });
describe("Thread/message DTO compatibility", () => {
  it("keeps title and empty searches off the message table and binds user input", () => {
    const input = threadSearchPageInputDto.parse({
      deck_id: "private-deck", query: "x'%_中文", search_scope: "title", min_score: 0.35, limit: 2, before: null,
    });
    const dialect = new PgDialect();
    const title = dialect.sqlToQuery(searchPageQuery(principal.canonical_user_id, input));
    expect(title.sql).not.toContain("chat_message");
    expect(title.sql).not.toContain(input.query);
    expect(title.params).toEqual(expect.arrayContaining([input.query, input.deck_id, principal.canonical_user_id]));
    const empty = dialect.sqlToQuery(searchPageQuery(principal.canonical_user_id, { ...input, query: "", search_scope: "all" }));
    expect(empty.sql).not.toContain("chat_message");
    for (const change of [{ limit: threadSearchPolicy.pageSize + 1 }, { limit: 0 }, { query: "\0" }, { user_id: "1" }]) {
      expect(threadSearchPageInputDto.safeParse({ ...input, ...change }).success).toBe(false);
    }
  });
  it("requires a revisioned queue state and an explicit claim turn", () => {
    const entry = { message_id: "message-a", thread_id: "thread-a", queue_sequence: "1", status: "queued", revision: 1, dispatch_turn_id: null, created_at: "2026-09-26T00:00:00Z", text: "hello" };
    expect(queueEntryDto.safeParse(entry).success).toBe(true);
    expect(queueEntryDto.safeParse({ ...entry, status: "running" }).success).toBe(false);
    expect(queueEntryDto.safeParse({ ...entry, revision: 0 }).success).toBe(false);
    expect(queueTransitionInputDto.safeParse({ thread_id: "thread-a", message_id: "message-a", expected_revision: 1, action: "claim", dispatch_turn_id: "turn-a" }).success).toBe(true);
    expect(queueTransitionInputDto.safeParse({ thread_id: "thread-a", message_id: "message-a", expected_revision: 0, action: "claim", dispatch_turn_id: "turn-a" }).success).toBe(false);
  });
  it("canonicalizes semantic JSON replay independently of key order/whitespace", () => {
    expect(canonicalMessageJson(JSON.parse('{"b":2,"nested":{"z":1,"a":"你好"}}'))).toBe(canonicalMessageJson({ nested: { a: "你好", z: 1 }, b: 2 }));
    expect(canonicalMessageJson({ parts: ["one", "two"] })).not.toBe(canonicalMessageJson({ parts: ["two", "one"] }));
  });
  it("preserves canonical bigint strings beyond JS number precision", () => {
    const v = chatThreadDto.parse({ id: "thread-a", user_id: principal.canonical_user_id, title: null, deck_id: null, voice_id: null, claude_session_id: null, agent_contract_version: null, created_at: null, updated_at: null });
    expect(v.user_id).toBe("9007199254740993");
  });
  it("retains six-digit PostgreSQL timestamp precision and legacy NULL", () => {
    expect(pgTimestampToIso("2026-09-14 11:12:13.123456+00")).toBe("2026-09-14T11:12:13.123456+00:00");
    expect(pgTimestampToIso("2026-09-14 11:12:13.123457+0800")).toBe("2026-09-14T11:12:13.123457+08:00");
    expect(pgTimestampToIso(null)).toBeNull();
    expect(() => pgTimestampToIso("infinity")).toThrow("CHAT_STORED_TIME_INVALID");
  });
  it("validates the completed assistant projection against canonical parts", () => {
    expect(messagePersistInputDto.safeParse(projection).success).toBe(true);
    expect(messagePersistInputDto.safeParse({ ...projection, history_final_text: "different" }).success).toBe(false);
    expect(messagePersistInputDto.safeParse({ ...projection, history_process_available: false }).success).toBe(false);
    expect(messagePersistInputDto.safeParse({ ...projection, metadata: { ...projection.metadata, turnStatus: "cancelled" } }).success).toBe(false);
  });
  it("rejects ambiguous finals, incomplete projections and boolean final indexes", () => {
    expect(messagePersistInputDto.safeParse({ ...projection, parts: [...projection.parts, { type: "text", text: "extra" }] }).success).toBe(false);
    expect(messagePersistInputDto.safeParse({ ...projection, history_projection_version: null }).success).toBe(false);
    expect(messagePersistInputDto.safeParse({ ...projection, metadata: { ...projection.metadata, finalPartIndex: true } }).success).toBe(false);
    expect(messagePersistInputDto.safeParse({ ...projection, role: "user" }).success).toBe(false);
  });
  it("permits ordinary user envelopes without a projection and nullable metadata", () => {
    expect(messagePersistInputDto.safeParse({ ...projection, role: "user", metadata: null, history_final_text: null, history_process_available: false, history_projection_version: null }).success).toBe(true);
  });
  it("rejects externally supplied identity fields and voice without Deck", () => {
    expect(threadCreateInputDto.safeParse({ deck_id: null, voice_id: null, title: null, user_id: "1" }).success).toBe(false);
    expect(threadCreateInputDto.safeParse({ deck_id: null, voice_id: "voice-a", title: null }).success).toBe(false);
    expect(messagePersistInputDto.safeParse({ ...projection, actor_id: "1" }).success).toBe(false);
  });
  it("represents timestamp and NULL cursors explicitly and preserves existing page bounds", () => {
    expect(messagePageInputDto.safeParse({ thread_id: "thread-a", limit: 100, before: { id: "message-a", created_at: null } }).success).toBe(true);
    expect(messagePageInputDto.safeParse({ thread_id: "thread-a", limit: 1, before: { id: "message-a", created_at: "2026-09-14T11:12:13.123456Z" } }).success).toBe(true);
    expect(messagePageInputDto.safeParse({ thread_id: "thread-a", limit: 101, before: null }).success).toBe(false);
    expect(messagePageInputDto.safeParse({ thread_id: "thread-a", limit: 0, before: null }).success).toBe(false);
  });
  it("distinguishes SQL NULL metadata from corrupt JSON scalar/array/null", () => {
    const row = { id: "m", role: "user", parts: '[{"type":"text","text":"hello"}]', created_at: null };
    expect(decodeChatMessage({ ...row, metadata: null }).metadata_decode_error).toBe(false);
    for (const metadata of ["null", "[]", "1", "{bad"]) expect(decodeChatMessage({ ...row, metadata }).metadata_decode_error).toBe(true);
    expect(decodeChatMessage({ ...row, metadata: '{"turnId":"turn-a"}' }).metadata).toEqual({ turnId: "turn-a" });
  });
  it("uses final-only projection while retaining corrupt-envelope diagnostic", () => {
    const v = decodeChatMessage({ id: "m", role: "assistant", parts: null, metadata: "{bad", created_at: null, history_final_text: "answer", history_process_available: true, history_projection_version: 1 });
    expect(v.parts).toEqual([{ type: "text", text: "answer" }]);
    expect(v.metadata_decode_error).toBe(true);
    expect(decodeChatMessage({ id: "m", role: "user", parts: "{bad", metadata: null, created_at: null }).parts).toEqual([]);
  });
  it("canonical process decoding retains reasoning/tool parts even with projection metadata", () => {
    const row = { id: "m", role: "assistant", parts: JSON.stringify(projection.parts), metadata: JSON.stringify(projection.metadata), created_at: null, history_final_text: "answer", history_process_available: true, history_projection_version: 1 };
    expect(decodeChatMessage(row, "canonical").parts).toEqual(projection.parts);
    expect(decodeChatMessage(row, "final").parts).toEqual([{ type: "text", text: "answer" }]);
  });
  it("requires exact user scope and thread-bound runtime identity", () => {
    expect(validateChatThreadActor({ principal, threadScope: null }, "chat-thread.list", { deck_id: null, limit: null, offset: 0 }).canonical_user_id).toBe("9007199254740993");
    expect(() => validateChatThreadActor({ principal: { ...principal, scopes: ["dream:read"] }, threadScope: null }, "chat-message.persist", projection)).toThrow("DREAM_SCOPE_REQUIRED");
    expect(() => validateChatThreadActor({ principal, threadScope: "thread-b" }, "chat-message.persist", projection)).toThrow("DREAM_DELEGATION_ENTITY_DENIED");
    expect(() => validateChatThreadActor({ principal, threadScope: "thread-a" }, "chat-thread.list", {})).toThrow("DREAM_DELEGATION_ENTITY_DENIED");
    expect(() => validateChatThreadActor({ principal, threadScope: "thread-a" }, "chat-thread.delete", { thread_id: "thread-a" })).toThrow("DREAM_DELEGATION_SCOPE_REQUIRED");
  });
  it("projects only owner-safe task-session navigation fields", () => {
    const link = { task_id: "task-a", source_thread_id: "thread-a", thread_id: "thread-b", title: "Child task", launch_status: "starting", launch_error_code: null, created_at: "2026-09-27T00:00:00Z" };
    expect(taskSessionLinksResultDto.parse({ source: { ...link, source_title: "Source" }, created: [link] })).toEqual({ source: { ...link, source_title: "Source" }, created: [link] });
    expect(taskSessionLinksResultDto.safeParse({ source: null, created: [{ ...link, user_id: "42" }] }).success).toBe(false);
    expect(taskSessionLinksResultDto.safeParse({ source: null, created: [{ ...link, launch_status: "running" }] }).success).toBe(false);
    expect(validateChatThreadActor({ principal: { ...principal, scopes: ["dream:read"] }, threadScope: "thread-a" }, "task-session.links", { thread_id: "thread-a" }).canonical_user_id).toBe(principal.canonical_user_id);
    expect(() => validateChatThreadActor({ principal, threadScope: "thread-a" }, "task-session.links", { thread_id: "thread-b" })).toThrow("DREAM_DELEGATION_ENTITY_DENIED");
  });
});
