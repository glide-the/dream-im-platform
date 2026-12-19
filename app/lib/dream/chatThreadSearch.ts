// [Input] Authenticated owner, optional Deck, normalized search terms and an exclusive cursor.
// [Output] Time-ordered PostgreSQL candidates with bounded excerpts or short fuzzy inputs.
// [Pos] ChatThreadRepository query fragments. Raw message parts stay inside PostgreSQL.
// [Sync] 2026-12-19: filter before keyset pagination and bound the legacy projection.
import { sql, type SQL } from "drizzle-orm";
import { chat_thread, chat_message } from "@ink-memory/db/schema/dream";
import type { z } from "zod";
import { threadSearchPolicy as policy, type threadSearchPageInputDto } from "./chatThreadDto";

type Page = z.infer<typeof threadSearchPageInputDto>;
export type SearchRow = {
  id: string; title: string | null; deck_id: string | null; voice_id: string | null;
  created_at: string | null; updated_at: string | null;
};
export type SearchPageRow = SearchRow & { messages_text: string; message_score: number | null; more_text: boolean };

// Keep sub-millisecond cursor precision even when the pg client decodes timestamps as Date.
const summary = sql`t.id, t.title, t.deck_id, t.voice_id,
  t.created_at::text AS created_at, t.updated_at::text AS updated_at`;
const order = sql`t.updated_at DESC NULLS LAST, t.id DESC`;

function ownedThreads(owner: string, deck: string | null, before: Page["before"]) {
  const cursor = !before ? sql`` : before.text_offset !== undefined
    ? sql`AND t.id = ${before.id} AND t.updated_at IS NOT DISTINCT FROM ${before.updated_at}::timestamptz`
    : before.updated_at === null
    ? sql`AND t.updated_at IS NULL AND t.id < ${before.id}`
    : sql`AND (t.updated_at IS NULL OR (t.updated_at, t.id) < (${before.updated_at}::timestamptz, ${before.id}))`;
  return sql`SELECT t.id, t.title, t.deck_id, t.voice_id, t.created_at, t.updated_at
    FROM ${chat_thread} t WHERE t.user_id = ${owner}::bigint
      ${deck === null ? sql`` : sql`AND t.deck_id = ${deck}`} ${cursor}
    ORDER BY ${order}`;
}

// Resolve only canonical text parts. A malformed historical envelope contributes no text.
// The lateral aggregate processes one owned thread at a time, preserving part and message order.
const messageText = sql`
  SELECT coalesce(string_agg(parts.content, E'\\n\\n' ORDER BY m.created_at, m.id), '') AS body
  FROM ${chat_message} m
  CROSS JOIN LATERAL (
    SELECT string_agg(nullif(btrim(p.value->>'text', E' \\t\\n\\r\\f'), ''), E'\\n' ORDER BY p.ordinality) AS content
    FROM jsonb_array_elements(CASE
      WHEN left(ltrim(m.parts, E' \\t\\n\\r'), 1) = '[' AND pg_input_is_valid(m.parts, 'jsonb')
      THEN m.parts::jsonb ELSE '[]'::jsonb END) WITH ORDINALITY p(value, ordinality)
    WHERE p.value->>'type' = 'text' AND jsonb_typeof(p.value->'text') = 'string'
  ) parts
  WHERE m.thread_id = t.id`;

// The legacy DTO has no cursor. Return an explicit error for oversized results, never a partial list.
export function legacySearchQuery(owner: string, deck: string | null) {
  return sql`
    SELECT t.id, t.deck_id, t.voice_id, t.created_at::text, t.updated_at::text,
      CASE WHEN fits THEN t.title END AS title, CASE WHEN fits THEN body END AS messages_text
    FROM (
      SELECT t.*, body, sum(octet_length(body)::bigint + octet_length(coalesce(t.title,''))) OVER ()
        <= ${policy.legacyMaxTextBytes} AS fits
      FROM (${ownedThreads(owner, deck, null)} LIMIT ${policy.legacyMaxThreads + 1}) t
      CROSS JOIN LATERAL (${messageText}) history
    ) t
    ORDER BY ${order}`;
}

// Match Python's split()/casefold() even when the database default locale is C.
function normalized(text: SQL) {
  return sql`btrim(regexp_replace(${text} COLLATE "pg_unicode_fast", '[[:space:]]+', ' ', 'g'))`;
}

// A SequenceMatcher ratio cannot exceed twice the shorter length divided by both lengths.
// Test character overlap only for plausible lengths. Dream computes the exact ratio.
function canMatchFuzzy(target: SQL, query: string, threshold: number) {
  const length = Array.from(query).length;
  return sql`(${threshold}::float8 < 1
    AND 2.0::float8 * least(length(${target}), ${length}::int) /
        (length(${target}) + ${length}::int) >= ${threshold}::float8
    AND translate(${target}, ${query}, '') <> ${target})`;
}

export function searchPageQuery(owner: string, input: Page) {
  const { deck_id, before, search_scope, min_score, limit } = input;
  const query = input.query.trim().toLowerCase().replace(/\s+/gu, " ");
  const terms = query.split(/[\s,，;；|]+/u).filter(Boolean);
  const threads = ownedThreads(owner, deck_id, before);
  const readMessages = query && search_scope !== "title";
  const title = sql`casefold(${normalized(sql`t.title`)})`;
  const eligibleTitle = search_scope === "messages" ? sql`false` : sql`(
    strpos(${title}, ${query}) > 0 OR
    EXISTS (SELECT 1 FROM unnest(${sql.param(terms)}::text[]) term WHERE strpos(${title}, term) > 0) OR
    ${canMatchFuzzy(title, query, min_score)})`;
  const always = !query || min_score === 0;
  if (!readMessages) {
    return sql`SELECT ${summary}, '' AS messages_text, 0::float8 AS message_score, false AS more_text
      FROM (${threads}) t WHERE ${always ? sql`true` : eligibleTitle}
      ORDER BY ${order} LIMIT ${limit + 1}`;
  }

  // Long fuzzy candidates continue one owned, unchanged thread at a time. Exact and
  // token hits are always excerpts, regardless of the total thread length.
  const offset = before?.text_offset ?? 0;
  const width = offset ? policy.continuationCharacters : policy.fuzzyCharacters;
  // OFFSET 0 keeps PostgreSQL from inlining expensive per-thread expressions at every use.
  // Only the bounded projection crosses the driver boundary, including the lookahead row.
  return sql`
    SELECT ${summary}, scored.message_score,
      scored.message_score IS NULL AND length(original) > ${offset}::bigint + ${width}::int AS more_text,
      CASE WHEN scored.message_score IS NULL THEN substr(original, least(length(original), ${offset}::bigint)::int + 1, ${width}::int)
           WHEN hit IS NULL THEN ''
           ELSE concat(CASE WHEN start_at > 1 THEN '...' END,
              btrim(substr(original, start_at, stop_at - start_at)),
              CASE WHEN stop_at <= length(original) THEN '...' END) END AS messages_text
    FROM (${threads}) t
    CROSS JOIN LATERAL (${messageText}) history
    CROSS JOIN LATERAL (SELECT ${normalized(sql`history.body`)} AS original OFFSET 0) cleaned
    CROSS JOIN LATERAL (SELECT casefold(original) AS folded OFFSET 0) normalized
    CROSS JOIN LATERAL (SELECT nullif(strpos(folded, ${query}), 0) AS exact OFFSET 0) phrase
    CROSS JOIN LATERAL (
      SELECT count(*) AS hits, (array_agg(pos ORDER BY ord))[1] AS first_hit
      FROM (
        SELECT strpos(folded, term) AS pos, ord
        FROM unnest(${sql.param(terms)}::text[]) WITH ORDINALITY words(term, ord)
        WHERE exact IS NULL OFFSET 0
      ) positions WHERE pos > 0
    ) tokens
    CROSS JOIN LATERAL (
      SELECT coalesce(exact, first_hit) AS hit,
        CASE WHEN exact IS NOT NULL THEN 1::float8
             WHEN hits > 0 THEN greatest(0.6, hits::float8 / nullif(${terms.length}::int, 0))
             WHEN ${canMatchFuzzy(sql`folded`, query, min_score)}
             THEN NULL ELSE 0 END AS message_score OFFSET 0
    ) scored
    CROSS JOIN LATERAL (SELECT greatest(1, hit - ${policy.excerptBefore}::int) AS start_at) prefix
    CROSS JOIN LATERAL (SELECT least(hit + ${Array.from(query).length + policy.excerptAfter}::int,
      start_at + ${policy.excerptCharacters - 6}::int) AS stop_at) suffix
    WHERE ${always ? sql`true` : sql`message_score >= ${min_score} OR message_score IS NULL OR ${eligibleTitle}`}
    ORDER BY ${order} LIMIT ${limit + 1}`;
}
