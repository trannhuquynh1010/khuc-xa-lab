import "server-only";

import { neon } from "@neondatabase/serverless";
import { lessons } from "@/lib/lessons";
import { defaultClosedKeys, magnetismPartKeys } from "@/lib/magnetism-parts";

// Open/closed switch for the Công nghệ lessons (physics keeps activity_settings).
// Also the parts of the physics lesson "Từ trường trực quan".
// A key with no row takes its default: lessons open (so they stay visible), later magnetism parts closed.

export const switchableLessonKeys = [...lessons.filter((lesson) => lesson.subject !== "ly9").map((lesson) => lesson.key), ...magnetismPartKeys];

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
}

let ready: Promise<void> | null = null;
async function ensureTable() {
  ready ??= getSql()`
    CREATE TABLE IF NOT EXISTS lesson_settings (
      lesson_key VARCHAR(80) PRIMARY KEY,
      is_open BOOLEAN NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `.then(() => undefined).catch((error) => {
    ready = null;
    throw error;
  });
  await ready;
}

// Students poll this; a change reaches every server instance within a few seconds.
let cache: { closed: Set<string>; expires: number } | null = null;

/** `fresh` skips the short cache: teacher pages must show a change at once. */
async function closedLessons(fresh = false) {
  if (!fresh && cache && cache.expires > Date.now()) return cache.closed;
  await ensureTable();
  const rows = await getSql()`SELECT lesson_key, is_open FROM lesson_settings`;
  const saved = new Map(rows.map((row) => [String(row.lesson_key), Boolean(row.is_open)]));
  const closed = new Set(switchableLessonKeys.filter((key) => !(saved.get(key) ?? !defaultClosedKeys.includes(key))));
  cache = { closed, expires: Date.now() + 4000 };
  return closed;
}

export async function listOpenLessons(fresh = false) {
  const closed = await closedLessons(fresh);
  return switchableLessonKeys.filter((key) => !closed.has(key));
}

export async function isLessonOpen(key: string, fresh = false) {
  return !(await closedLessons(fresh)).has(key);
}

export async function setLessonsOpen(keys: string[], open: boolean) {
  await ensureTable();
  await getSql()`
    INSERT INTO lesson_settings (lesson_key, is_open)
    SELECT key, ${open} FROM unnest(${keys}::text[]) AS key
    ON CONFLICT (lesson_key) DO UPDATE SET is_open = EXCLUDED.is_open, updated_at = NOW()
  `;
  cache = null;
}
