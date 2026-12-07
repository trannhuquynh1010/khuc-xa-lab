import "server-only";

import { neon } from "@neondatabase/serverless";
import type { AttemptItems } from "@/lib/cn8-checks";

// Lưu bài "Kiểm tra nhanh" Công nghệ 8: mỗi học sinh một dòng cho mỗi module, mỗi năm học.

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
        CREATE TABLE IF NOT EXISTS cn8_check_attempts (
          school_year TEXT NOT NULL,
          module_key TEXT NOT NULL,
          class_name TEXT NOT NULL,
          student_number INTEGER NOT NULL,
          student_name TEXT NOT NULL DEFAULT '',
          items JSONB NOT NULL DEFAULT '{}'::jsonb,
          answered INTEGER NOT NULL DEFAULT 0,
          first_correct INTEGER NOT NULL DEFAULT 0,
          solved INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (school_year, module_key, class_name, student_number)
        )
      `;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  await ready;
}

export type Cn8AttemptRow = {
  className: string;
  studentNumber: number;
  studentName: string;
  items: AttemptItems;
  answered: number;
  firstCorrect: number;
  solved: number;
  updatedAt: string;
};

function toRow(r: Record<string, unknown>): Cn8AttemptRow {
  return {
    className: String(r.class_name),
    studentNumber: Number(r.student_number),
    studentName: String(r.student_name ?? ""),
    items: (typeof r.items === "string" ? JSON.parse(r.items) : r.items ?? {}) as AttemptItems,
    answered: Number(r.answered),
    firstCorrect: Number(r.first_correct),
    solved: Number(r.solved),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

export async function getCn8Attempt(schoolYear: string, moduleKey: string, className: string, studentNumber: number) {
  await ensureTable();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM cn8_check_attempts
    WHERE school_year = ${schoolYear} AND module_key = ${moduleKey} AND class_name = ${className} AND student_number = ${studentNumber}
  `;
  return rows[0] ? toRow(rows[0]) : null;
}

export async function saveCn8Attempt(input: {
  schoolYear: string; moduleKey: string; className: string; studentNumber: number; studentName: string;
  items: AttemptItems; answered: number; firstCorrect: number; solved: number;
}) {
  await ensureTable();
  const sql = getSql();
  const rows = await sql`
    INSERT INTO cn8_check_attempts (school_year, module_key, class_name, student_number, student_name, items, answered, first_correct, solved)
    VALUES (${input.schoolYear}, ${input.moduleKey}, ${input.className}, ${input.studentNumber}, ${input.studentName},
      ${JSON.stringify(input.items)}::jsonb, ${input.answered}, ${input.firstCorrect}, ${input.solved})
    ON CONFLICT (school_year, module_key, class_name, student_number) DO UPDATE SET
      student_name = EXCLUDED.student_name,
      items = EXCLUDED.items,
      answered = EXCLUDED.answered,
      first_correct = EXCLUDED.first_correct,
      solved = EXCLUDED.solved,
      updated_at = NOW()
    RETURNING *
  `;
  return toRow(rows[0]);
}

export async function listCn8Attempts(schoolYear: string, moduleKey: string, className: string) {
  await ensureTable();
  const sql = getSql();
  const rows = await sql`
    SELECT * FROM cn8_check_attempts
    WHERE school_year = ${schoolYear} AND module_key = ${moduleKey} AND class_name = ${className}
    ORDER BY student_number
  `;
  return rows.map(toRow);
}

/** Các lớp đã có học sinh làm bài trong năm học, kèm số bài theo từng module. */
export async function listCn8Classes(schoolYear: string) {
  await ensureTable();
  const sql = getSql();
  const rows = await sql`
    SELECT class_name, module_key, COUNT(*)::int AS n FROM cn8_check_attempts
    WHERE school_year = ${schoolYear}
    GROUP BY class_name, module_key
    ORDER BY class_name
  `;
  return rows.map((r) => ({ className: String(r.class_name), moduleKey: String(r.module_key), count: Number(r.n) }));
}

export async function resetCn8Class(schoolYear: string, moduleKey: string, className: string) {
  await ensureTable();
  const sql = getSql();
  await sql`
    DELETE FROM cn8_check_attempts
    WHERE school_year = ${schoolYear} AND module_key = ${moduleKey} AND class_name = ${className}
  `;
}
