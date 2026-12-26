import "server-only";

import { neon } from "@neondatabase/serverless";
import { addPoint, deletePoint } from "@/lib/cn-classbook-db";
import { defaultWeek } from "@/lib/cn-classbook";
import { CN6_CHALLENGES, MAX_RUNS, summarizeRuns, type Cn6ChallengeKey, type Cn6Run } from "@/lib/cn6-challenges";
import type { StudentIdentity } from "@/lib/student-types";

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
}

let ready: Promise<void> | null = null;

async function ensureTable() {
  if (!ready) {
    ready = (async () => {
      await getSql()`
        CREATE TABLE IF NOT EXISTS cn6_challenge (
          school_year TEXT NOT NULL,
          challenge TEXT NOT NULL,
          student_code TEXT NOT NULL,
          class_name TEXT NOT NULL,
          runs JSONB NOT NULL DEFAULT '{}'::jsonb,
          point_id TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (school_year, challenge, student_code)
        )
      `;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  await ready;
}

type Stored = { runs: Record<string, Cn6Run>; pointId: string | null; className: string };

async function readRow(year: string, challenge: string, code: string): Promise<Stored | null> {
  const rows = await getSql()`SELECT runs, point_id, class_name FROM cn6_challenge WHERE school_year = ${year} AND challenge = ${challenge} AND student_code = ${code}`;
  if (!rows.length) return null;
  return { runs: (rows[0].runs ?? {}) as Record<string, Cn6Run>, pointId: rows[0].point_id ? String(rows[0].point_id) : null, className: String(rows[0].class_name) };
}

/** Điểm cô đã cộng (còn trong Sổ lớp: cô xoá ở Sổ lớp thì coi như chưa cộng). */
async function bonusOf(pointId: string | null) {
  if (!pointId) return null;
  const rows = await getSql()`SELECT delta, created_at FROM cn_points WHERE id = ${pointId}`;
  return rows.length ? { delta: Number(rows[0].delta), at: new Date(rows[0].created_at as string).toISOString() } : null;
}

export async function saveRun(year: string, challenge: Cn6ChallengeKey, student: StudentIdentity, runId: string, done: number, misses: number) {
  await ensureTable();
  const parts = CN6_CHALLENGES[challenge].parts;
  const row = await readRow(year, challenge, student.code);
  const runs = { ...(row?.runs ?? {}) };
  const now = new Date().toISOString();
  const old = runs[runId];
  if (!old && Object.keys(runs).length >= MAX_RUNS) return getMine(year, challenge, student.code);
  // Gửi trễ hoặc gửi lặp không được làm giảm kết quả của lượt.
  const next: Cn6Run = {
    done: Math.max(old?.done ?? 0, done),
    misses: Math.max(old?.misses ?? 0, misses),
    startedAt: old?.startedAt ?? now,
    finishedAt: old?.finishedAt ?? (done >= parts ? now : null),
  };
  runs[runId] = next;
  await getSql()`
    INSERT INTO cn6_challenge (school_year, challenge, student_code, class_name, runs)
    VALUES (${year}, ${challenge}, ${student.code}, ${student.className}, ${JSON.stringify(runs)}::jsonb)
    ON CONFLICT (school_year, challenge, student_code)
    DO UPDATE SET runs = EXCLUDED.runs, class_name = EXCLUDED.class_name, updated_at = NOW()
  `;
  return { summary: summarizeRuns(runs, parts), bonus: await bonusOf(row?.pointId ?? null) };
}

export async function getMine(year: string, challenge: Cn6ChallengeKey, code: string) {
  await ensureTable();
  const row = await readRow(year, challenge, code);
  return { summary: summarizeRuns(row?.runs ?? {}, CN6_CHALLENGES[challenge].parts), bonus: await bonusOf(row?.pointId ?? null) };
}

export type Cn6TeacherRow = { code: string; className: string; runs: Record<string, Cn6Run>; bonus: { delta: number; at: string } | null; updatedAt: string };

export async function listChallenge(year: string, challenge: Cn6ChallengeKey): Promise<Cn6TeacherRow[]> {
  await ensureTable();
  const rows = await getSql()`
    SELECT c.student_code, c.class_name, c.runs, c.updated_at, p.delta, p.created_at AS bonus_at
    FROM cn6_challenge c LEFT JOIN cn_points p ON p.id = c.point_id
    WHERE c.school_year = ${year} AND c.challenge = ${challenge}
  `;
  return rows.map((r) => ({
    code: String(r.student_code),
    className: String(r.class_name),
    runs: (r.runs ?? {}) as Record<string, Cn6Run>,
    bonus: r.delta === null || r.delta === undefined ? null : { delta: Number(r.delta), at: new Date(r.bonus_at as string).toISOString() },
    updatedAt: new Date(r.updated_at as string).toISOString(),
  }));
}

/** Cô bấm cộng điểm: ghi một dòng vào Sổ lớp (điểm tích cực) của tuần hiện tại. */
export async function awardBonus(year: string, challenge: Cn6ChallengeKey, code: string, delta: number) {
  await ensureTable();
  const row = await readRow(year, challenge, code);
  if (!row) throw new Error("no-result");
  if (await bonusOf(row.pointId)) throw new Error("already");
  const point = await addPoint(year, row.className, defaultWeek(), code, delta, CN6_CHALLENGES[challenge].title);
  await getSql()`UPDATE cn6_challenge SET point_id = ${point.id} WHERE school_year = ${year} AND challenge = ${challenge} AND student_code = ${code}`;
  return { delta: point.delta, at: point.createdAt };
}

export async function revokeBonus(year: string, challenge: Cn6ChallengeKey, code: string) {
  await ensureTable();
  const row = await readRow(year, challenge, code);
  if (row?.pointId) await deletePoint(year, row.className, row.pointId);
  await getSql()`UPDATE cn6_challenge SET point_id = NULL WHERE school_year = ${year} AND challenge = ${challenge} AND student_code = ${code}`;
}

export async function deleteResult(year: string, challenge: Cn6ChallengeKey, code: string) {
  await ensureTable();
  await getSql()`DELETE FROM cn6_challenge WHERE school_year = ${year} AND challenge = ${challenge} AND student_code = ${code}`;
}
