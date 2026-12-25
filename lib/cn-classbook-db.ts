import "server-only";

import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { listRoster } from "@/lib/student-db";
import {
  REDEEM_COST,
  REDEEM_MAX,
  REDEEM_REASON,
  type AttendStatus,
  type CbAttend,
  type CbPoint,
  type CbStudent,
  type PointKind,
} from "@/lib/cn-classbook";

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
}

let ready: Promise<void> | null = null;

async function ensureTables() {
  if (!ready) {
    ready = (async () => {
      const sql = getSql();
      await sql`
        CREATE TABLE IF NOT EXISTS cn_attendance (
          school_year TEXT NOT NULL,
          class_name TEXT NOT NULL,
          week INTEGER NOT NULL,
          student_code TEXT NOT NULL,
          status TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (school_year, class_name, week, student_code)
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS cn_points (
          id TEXT PRIMARY KEY,
          school_year TEXT NOT NULL,
          class_name TEXT NOT NULL,
          student_code TEXT NOT NULL,
          week INTEGER NOT NULL,
          delta INTEGER NOT NULL,
          reason TEXT NOT NULL DEFAULT '',
          kind TEXT NOT NULL DEFAULT 'award',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS cn_points_class_idx ON cn_points (school_year, class_name)`;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  await ready;
}

/** Danh sách học sinh lấy từ bảng students chung (nhập ở /giao-vien/hoc-sinh). */
export async function getClassBook(year: string, className: string | null) {
  await ensureTables();
  const sql = getSql();
  const all = await listRoster(year);
  const counts: Record<string, number> = {};
  for (const s of all) counts[s.className] = (counts[s.className] ?? 0) + 1;
  if (!className) return { counts, book: null };
  const roster = all.filter((s) => s.className === className);
  const [attend, points] = await Promise.all([
    sql`SELECT week, student_code, status FROM cn_attendance WHERE school_year = ${year} AND class_name = ${className}`,
    sql`SELECT id, week, student_code, delta, reason, kind, created_at FROM cn_points WHERE school_year = ${year} AND class_name = ${className} ORDER BY created_at`,
  ]);
  return {
    counts,
    book: {
      students: roster.map((r): CbStudent => ({ code: r.code, stt: r.studentNumber, name: r.name, active: true })),
      attendance: attend.map((r): CbAttend => ({ week: Number(r.week), code: String(r.student_code), status: (r.status === "E" ? "A" : r.status) as AttendStatus })),
      points: points.map((r): CbPoint => ({
        id: String(r.id),
        week: Number(r.week),
        code: String(r.student_code),
        delta: Number(r.delta),
        reason: String(r.reason),
        kind: r.kind as PointKind,
        createdAt: new Date(r.created_at as string).toISOString(),
      })),
    },
  };
}

async function onRoster(year: string, className: string, codes: string[]) {
  const rows = await getSql()`SELECT student_code FROM students WHERE school_year = ${year} AND class_name = ${className} AND active AND student_code = ANY(${codes})`;
  return rows.length === new Set(codes).size;
}

export async function setAttendance(year: string, className: string, week: number, codes: string[], status: AttendStatus | null) {
  await ensureTables();
  if (!(await onRoster(year, className, codes))) throw new Error("not-on-roster");
  const sql = getSql();
  if (status === null) {
    await sql`DELETE FROM cn_attendance WHERE school_year = ${year} AND class_name = ${className} AND week = ${week} AND student_code = ANY(${codes})`;
    return;
  }
  await sql`
    INSERT INTO cn_attendance (school_year, class_name, week, student_code, status)
    SELECT ${year}, ${className}, ${week}, code, ${status} FROM UNNEST(${codes}::text[]) AS code
    ON CONFLICT (school_year, class_name, week, student_code)
    DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()
  `;
}

export async function addPoint(year: string, className: string, week: number, code: string, delta: number, reason: string): Promise<CbPoint> {
  await ensureTables();
  if (!(await onRoster(year, className, [code]))) throw new Error("not-on-roster");
  const id = randomUUID();
  const rows = await getSql()`
    INSERT INTO cn_points (id, school_year, class_name, student_code, week, delta, reason, kind)
    VALUES (${id}, ${year}, ${className}, ${code}, ${week}, ${delta}, ${reason}, 'award')
    RETURNING created_at
  `;
  return { id, week, code, delta, reason, kind: "award", createdAt: new Date(rows[0].created_at as string).toISOString() };
}

/** Đổi REDEEM_COST (10) điểm thành 1 điểm chính thức; trả về null nếu chưa đủ điểm hoặc đã đổi tối đa. */
/** +delta cho các em chưa có lượt điểm cùng lí do (bấm lại không cộng trùng). Trả về số em vừa được cộng. */
export async function addPointOnce(year: string, className: string, week: number, codes: string[], delta: number, reason: string) {
  await ensureTables();
  if (!codes.length) return 0;
  if (!(await onRoster(year, className, codes))) throw new Error("not-on-roster");
  const rows = await getSql()`
    INSERT INTO cn_points (id, school_year, class_name, student_code, week, delta, reason, kind)
    SELECT gen_random_uuid()::text, ${year}, ${className}, code, ${week}, ${delta}, ${reason}, 'award'
    FROM UNNEST(${codes}::text[]) AS code
    WHERE NOT EXISTS (
      SELECT 1 FROM cn_points p
      WHERE p.school_year = ${year} AND p.class_name = ${className} AND p.student_code = code AND p.reason = ${reason}
    )
    RETURNING student_code
  `;
  return rows.length;
}

export async function redeemPoint(year: string, className: string, week: number, code: string): Promise<CbPoint | null> {
  await ensureTables();
  const id = randomUUID();
  const rows = await getSql()`
    INSERT INTO cn_points (id, school_year, class_name, student_code, week, delta, reason, kind)
    SELECT ${id}, ${year}, ${className}, ${code}, ${week}, ${-REDEEM_COST}, ${REDEEM_REASON}, 'redeem'
    WHERE EXISTS (SELECT 1 FROM students WHERE school_year = ${year} AND class_name = ${className} AND active AND student_code = ${code})
      AND (SELECT COALESCE(SUM(delta), 0) FROM cn_points WHERE school_year = ${year} AND class_name = ${className} AND student_code = ${code}) >= ${REDEEM_COST}
      AND (SELECT COUNT(*) FROM cn_points WHERE school_year = ${year} AND class_name = ${className} AND student_code = ${code} AND kind = 'redeem') < ${REDEEM_MAX}
    RETURNING created_at
  `;
  if (!rows.length) return null;
  return { id, week, code, delta: -REDEEM_COST, reason: REDEEM_REASON, kind: "redeem", createdAt: new Date(rows[0].created_at as string).toISOString() };
}

export async function deletePoint(year: string, className: string, id: string) {
  await ensureTables();
  const rows = await getSql()`DELETE FROM cn_points WHERE school_year = ${year} AND class_name = ${className} AND id = ${id} RETURNING id`;
  return rows.length > 0;
}
