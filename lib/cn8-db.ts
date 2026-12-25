import "server-only";

import { neon } from "@neondatabase/serverless";
import type { AttemptItems } from "@/lib/cn8-checks";

// Lưu bài "Kiểm tra nhanh" Công nghệ 8 làm qua gói SCORM trên Canvas:
// mỗi học sinh (theo mã người học Canvas) một dòng cho mỗi module, mỗi năm học.

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
}

let ready: Promise<void> | null = null;

async function ensureTable() {
  if (!ready) {
    ready = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS cn8_scorm_results (
          school_year TEXT NOT NULL,
          module_key TEXT NOT NULL,
          learner_id TEXT NOT NULL,
          learner_name TEXT NOT NULL DEFAULT '',
          attempt INTEGER NOT NULL DEFAULT 1,
          seed BIGINT NOT NULL DEFAULT 0,
          items JSONB NOT NULL DEFAULT '{}'::jsonb,
          score INTEGER NOT NULL DEFAULT 0,
          complete BOOLEAN NOT NULL DEFAULT FALSE,
          best INTEGER NOT NULL DEFAULT 0,
          passed_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (school_year, module_key, learner_id)
        )
      `;
      // Lúc đạt điểm cao nhất: bằng điểm thì ai đạt sớm hơn xếp trên.
      await sql`ALTER TABLE cn8_scorm_results ADD COLUMN IF NOT EXISTS best_at TIMESTAMPTZ`;
      // Cô thu bài theo từng lớp: sau thời điểm này học sinh lớp đó không nộp thêm được.
      await sql`
        CREATE TABLE IF NOT EXISTS cn8_collect (
          school_year TEXT NOT NULL,
          module_key TEXT NOT NULL,
          class_name TEXT NOT NULL,
          collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (school_year, module_key, class_name)
        )
      `;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  await ready;
}

export type Cn8ResultRow = {
  learnerId: string;
  learnerName: string;
  attempt: number;
  seed: number;
  items: AttemptItems;
  score: number;
  complete: boolean;
  best: number;
  passedAt: string | null;
  bestAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function toRow(r: Record<string, unknown>): Cn8ResultRow {
  return {
    learnerId: String(r.learner_id),
    learnerName: String(r.learner_name ?? ""),
    attempt: Number(r.attempt),
    seed: Number(r.seed),
    items: (typeof r.items === "string" ? JSON.parse(r.items) : r.items ?? {}) as AttemptItems,
    score: Number(r.score),
    complete: r.complete === true,
    best: Number(r.best),
    passedAt: r.passed_at ? new Date(String(r.passed_at)).toISOString() : null,
    bestAt: r.best_at ? new Date(String(r.best_at)).toISOString() : null,
    createdAt: new Date(String(r.created_at)).toISOString(),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

export async function getCn8Result(schoolYear: string, moduleKey: string, learnerId: string) {
  await ensureTable();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM cn8_scorm_results
    WHERE school_year = ${schoolYear} AND module_key = ${moduleKey} AND learner_id = ${learnerId}
  `;
  return rows[0] ? toRow(rows[0]) : null;
}

export async function saveCn8Result(input: {
  schoolYear: string; moduleKey: string; learnerId: string; learnerName: string;
  attempt: number; seed: number; items: AttemptItems; score: number; complete: boolean; perfect: boolean;
}) {
  await ensureTable();
  const sql = getSql();
  const best = input.complete ? input.score : 0;
  const rows = await sql`
    INSERT INTO cn8_scorm_results (school_year, module_key, learner_id, learner_name, attempt, seed, items, score, complete, best, passed_at, best_at)
    VALUES (${input.schoolYear}, ${input.moduleKey}, ${input.learnerId}, ${input.learnerName}, ${input.attempt}, ${input.seed},
      ${JSON.stringify(input.items)}::jsonb, ${input.score}, ${input.complete}, ${best}, ${input.perfect ? new Date().toISOString() : null},
      ${best > 0 ? new Date().toISOString() : null})
    ON CONFLICT (school_year, module_key, learner_id) DO UPDATE SET
      learner_name = CASE WHEN EXCLUDED.learner_name <> '' THEN EXCLUDED.learner_name ELSE cn8_scorm_results.learner_name END,
      attempt = EXCLUDED.attempt,
      seed = EXCLUDED.seed,
      items = EXCLUDED.items,
      score = EXCLUDED.score,
      complete = EXCLUDED.complete,
      best = GREATEST(cn8_scorm_results.best, EXCLUDED.best),
      best_at = CASE WHEN EXCLUDED.best > cn8_scorm_results.best THEN NOW() ELSE cn8_scorm_results.best_at END,
      passed_at = COALESCE(cn8_scorm_results.passed_at, EXCLUDED.passed_at),
      updated_at = NOW()
    WHERE EXCLUDED.attempt >= cn8_scorm_results.attempt
    RETURNING *
  `;
  return rows[0] ? toRow(rows[0]) : null;
}

export async function listCn8Results(schoolYear: string, moduleKey: string) {
  await ensureTable();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM cn8_scorm_results
    WHERE school_year = ${schoolYear} AND module_key = ${moduleKey}
    ORDER BY learner_name, learner_id
  `;
  return rows.map(toRow);
}

/** Mọi kết quả trong năm (mọi module) – Sổ lớp dùng để tính +1 Kiểm tra nhanh. */
export async function listAllCn8Results(schoolYear: string) {
  await ensureTable();
  const rows = await getSql()`SELECT * FROM cn8_scorm_results WHERE school_year = ${schoolYear}`;
  return rows.map((r) => ({ moduleKey: String(r.module_key), ...toRow(r) }));
}

/** Số học sinh đã làm theo từng module. */
export async function countCn8Results(schoolYear: string) {
  await ensureTable();
  const sql = getSql();
  const rows = await sql`
    SELECT module_key, COUNT(*)::int AS n, COUNT(passed_at)::int AS passed FROM cn8_scorm_results
    WHERE school_year = ${schoolYear}
    GROUP BY module_key
  `;
  return rows.map((r) => ({ moduleKey: String(r.module_key), count: Number(r.n), passed: Number(r.passed) }));
}

export async function deleteCn8Results(schoolYear: string, moduleKey: string, learnerId?: string) {
  await ensureTable();
  const sql = getSql();
  if (learnerId) {
    await sql`DELETE FROM cn8_scorm_results WHERE school_year = ${schoolYear} AND module_key = ${moduleKey} AND learner_id = ${learnerId}`;
  } else {
    await sql`DELETE FROM cn8_scorm_results WHERE school_year = ${schoolYear} AND module_key = ${moduleKey}`;
  }
}

/* ---------- thu bài theo lớp ---------- */

/** Lớp nào đã bị thu bài module này, lúc nào. */
export async function listCollected(schoolYear: string, moduleKey: string) {
  await ensureTable();
  const rows = await getSql()`SELECT class_name, collected_at FROM cn8_collect WHERE school_year = ${schoolYear} AND module_key = ${moduleKey}`;
  return Object.fromEntries(rows.map((r) => [String(r.class_name), new Date(String(r.collected_at)).toISOString()])) as Record<string, string>;
}

export async function isCollected(schoolYear: string, moduleKey: string, className: string) {
  await ensureTable();
  const rows = await getSql()`SELECT 1 FROM cn8_collect WHERE school_year = ${schoolYear} AND module_key = ${moduleKey} AND class_name = ${className}`;
  return rows.length > 0;
}

/**
 * Thu bài: chốt đề đang làm của cả lớp (câu chưa làm tính 0 điểm), điểm đề
 * này cao hơn thì thành điểm cao nhất. Mở lại thì học sinh làm tiếp được.
 */
export async function setCollected(schoolYear: string, moduleKey: string, className: string, on: boolean) {
  await ensureTable();
  const sql = getSql();
  if (!on) {
    await sql`DELETE FROM cn8_collect WHERE school_year = ${schoolYear} AND module_key = ${moduleKey} AND class_name = ${className}`;
    return;
  }
  await sql.transaction([
    sql`
      INSERT INTO cn8_collect (school_year, module_key, class_name) VALUES (${schoolYear}, ${moduleKey}, ${className})
      ON CONFLICT (school_year, module_key, class_name) DO UPDATE SET collected_at = NOW()
    `,
    sql`
      UPDATE cn8_scorm_results SET
        complete = TRUE,
        best = GREATEST(best, score),
        best_at = CASE WHEN score > best THEN NOW() ELSE best_at END,
        updated_at = NOW()
      WHERE school_year = ${schoolYear} AND module_key = ${moduleKey} AND NOT complete
        AND learner_id IN (SELECT student_code FROM students WHERE school_year = ${schoolYear} AND class_name = ${className})
    `,
  ]);
}
