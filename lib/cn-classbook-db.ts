import "server-only";

import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { listRoster } from "@/lib/student-db";
import { listAllCn8Results } from "@/lib/cn8-db";
import { BONUS_TOP, bonusReason, rankBest } from "@/lib/cn8-checks";
import { checkModules } from "@/lib/cn8-modules";
import {
  type AttendStatus,
  type CbQuick,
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
      // Số điểm tích cực cô đem đổi thành điểm chính thức (nhập tay, mỗi em một số).
      await sql`
        CREATE TABLE IF NOT EXISTS cn_redeem (
          school_year TEXT NOT NULL,
          class_name TEXT NOT NULL,
          student_code TEXT NOT NULL,
          points INTEGER NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (school_year, class_name, student_code)
        )
      `;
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
  const [attend, points, redeem, quick] = await Promise.all([
    sql`SELECT week, student_code, status FROM cn_attendance WHERE school_year = ${year} AND class_name = ${className}`,
    sql`SELECT id, week, student_code, delta, reason, kind, created_at FROM cn_points WHERE school_year = ${year} AND class_name = ${className} ORDER BY created_at`,
    sql`SELECT student_code, points FROM cn_redeem WHERE school_year = ${year} AND class_name = ${className}`,
    className.startsWith("8") ? quickBonuses(year, className, all) : Promise.resolve([] as CbQuick[]),
  ]);
  // +1 đã ghi tay trước đây (nút "Ghi +1 vào Sổ lớp") thì không cộng tự động thêm lần nữa.
  const manual = new Set(points.map((r) => `${r.student_code}|${r.reason}`));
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
      redeem: Object.fromEntries(redeem.map((r) => [String(r.student_code), Number(r.points)])) as Record<string, number>,
      quick: quick.filter((q) => !manual.has(`${q.code}|${bonusReason(q.order)}`)),
    },
  };
}

/** 10 bạn điểm cao nhất lớp ở mỗi bài Kiểm tra nhanh Công nghệ 8. */
async function quickBonuses(year: string, className: string, roster: { code: string; className: string }[]): Promise<CbQuick[]> {
  const results = await listAllCn8Results(year);
  const classOf = new Map(roster.map((s) => [s.code, s.className]));
  const out: CbQuick[] = [];
  for (const mod of checkModules) {
    const rows = results.filter((r) => r.moduleKey === mod.key).map((r) => ({ ...r, className: classOf.get(r.learnerId) ?? null }));
    for (const [code, rank] of rankBest(rows)) {
      if (rank <= BONUS_TOP && classOf.get(code) === className) out.push({ code, order: mod.order, title: mod.title, rank });
    }
  }
  return out;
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

/** Cô nhập số điểm tích cực đem đổi; lượt đổi kiểu cũ (nút đổi điểm) được thay bằng con số này. */
export async function setRedeem(year: string, className: string, code: string, points: number) {
  await ensureTables();
  if (!(await onRoster(year, className, [code]))) throw new Error("not-on-roster");
  const sql = getSql();
  await sql.transaction([
    points > 0
      ? sql`
          INSERT INTO cn_redeem (school_year, class_name, student_code, points) VALUES (${year}, ${className}, ${code}, ${points})
          ON CONFLICT (school_year, class_name, student_code) DO UPDATE SET points = EXCLUDED.points, updated_at = NOW()
        `
      : sql`
          INSERT INTO cn_redeem (school_year, class_name, student_code, points) VALUES (${year}, ${className}, ${code}, 0)
          ON CONFLICT (school_year, class_name, student_code) DO UPDATE SET points = 0, updated_at = NOW()
        `,
    sql`DELETE FROM cn_points WHERE school_year = ${year} AND class_name = ${className} AND student_code = ${code} AND kind = 'redeem'`,
  ]);
}

export async function deletePoint(year: string, className: string, id: string) {
  await ensureTables();
  const rows = await getSql()`DELETE FROM cn_points WHERE school_year = ${year} AND class_name = ${className} AND id = ${id} RETURNING id`;
  return rows.length > 0;
}
