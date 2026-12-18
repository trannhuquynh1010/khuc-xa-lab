import "server-only";

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import type { RosterRow, RosterStudent, StudentIdentity } from "@/lib/student-types";

// The roster lives only in the database: this repository is public, so names
// and student codes must never be committed to it.

const MAX_FAILED = 5;
const CACHE_MS = 20_000;

function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
}

let ready: Promise<void> | null = null;
async function ensureTables() {
  ready ??= (async () => {
    const sql = getSql();
    await sql`
      CREATE TABLE IF NOT EXISTS students (
        school_year VARCHAR(5) NOT NULL,
        student_code VARCHAR(32) NOT NULL,
        full_name TEXT NOT NULL,
        class_name VARCHAR(8) NOT NULL,
        student_number SMALLINT NOT NULL,
        active BOOLEAN NOT NULL DEFAULT TRUE,
        pin_hash TEXT,
        pin_version INTEGER NOT NULL DEFAULT 0,
        failed_attempts SMALLINT NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ,
        last_login_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (school_year, student_code)
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS students_year_class_idx ON students (school_year, class_name, student_number)`;
    await sql`CREATE TABLE IF NOT EXISTS site_settings (setting_key VARCHAR(60) PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
  })().catch((error) => {
    ready = null;
    throw error;
  });
  await ready;
}

/* ---------- login switch ---------- */

// Student pages poll every few seconds, so both lookups below are kept briefly
// in memory. A change reaches every server instance within CACHE_MS.
let requiredCache: { value: boolean; expires: number } | null = null;

export async function isStudentLoginRequired() {
  if (requiredCache && requiredCache.expires > Date.now()) return requiredCache.value;
  await ensureTables();
  const rows = await getSql()`SELECT value FROM site_settings WHERE setting_key = 'student_login_required'`;
  const value = rows[0]?.value === "true";
  requiredCache = { value, expires: Date.now() + CACHE_MS };
  return value;
}

export async function setStudentLoginRequired(required: boolean) {
  await ensureTables();
  await getSql()`
    INSERT INTO site_settings (setting_key, value) VALUES ('student_login_required', ${String(required)})
    ON CONFLICT (setting_key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
  `;
  requiredCache = null;
}

/* ---------- lookup ---------- */

type Account = StudentIdentity & { pinVersion: number; hasPin: boolean };
const accountCache = new Map<string, { account: Account | null; expires: number }>();
const cacheKey = (year: string, code: string) => `${year}:${code}`;

function toIdentity(row: Record<string, unknown>): StudentIdentity {
  return { code: String(row.student_code), name: String(row.full_name), className: String(row.class_name), studentNumber: Number(row.student_number) };
}

export async function getStudentAccount(schoolYear: string, code: string, fresh = false): Promise<Account | null> {
  const key = cacheKey(schoolYear, code);
  const cached = accountCache.get(key);
  if (!fresh && cached && cached.expires > Date.now()) return cached.account;
  await ensureTables();
  const rows = await getSql()`
    SELECT student_code, full_name, class_name, student_number, pin_version, pin_hash IS NOT NULL AS has_pin
    FROM students WHERE school_year = ${schoolYear} AND student_code = ${code} AND active
  `;
  const account = rows[0] ? { ...toIdentity(rows[0]), pinVersion: Number(rows[0].pin_version), hasPin: rows[0].has_pin === true } : null;
  if (accountCache.size > 2000) accountCache.clear();
  accountCache.set(key, { account, expires: Date.now() + CACHE_MS });
  return account;
}

/* ---------- PIN ---------- */

function derive(pin: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => scrypt(pin, salt, 32, (error, key) => (error ? reject(error) : resolve(key))));
}
async function hashPin(pin: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(pin, salt)).toString("base64url")}`;
}
async function matchesPin(pin: string, stored: string) {
  const [salt, key] = stored.split(".").map((part) => Buffer.from(part, "base64url"));
  const given = await derive(pin, salt);
  return given.length === key.length && timingSafeEqual(given, key);
}

/** First sign-in: succeeds only while no PIN exists, so two people cannot both claim a code. */
export async function claimStudentPin(schoolYear: string, code: string, pin: string) {
  await ensureTables();
  const hash = await hashPin(pin);
  const rows = await getSql()`
    UPDATE students SET pin_hash = ${hash}, pin_version = pin_version + 1, failed_attempts = 0, locked_until = NULL, last_login_at = NOW(), updated_at = NOW()
    WHERE school_year = ${schoolYear} AND student_code = ${code} AND active AND pin_hash IS NULL
    RETURNING pin_version
  `;
  accountCache.delete(cacheKey(schoolYear, code));
  return rows.length ? Number(rows[0].pin_version) : null;
}

export type PinCheck = { ok: true; pinVersion: number } | { ok: false; locked: boolean };

export async function checkStudentPin(schoolYear: string, code: string, pin: string): Promise<PinCheck> {
  await ensureTables();
  const sql = getSql();
  // Count the attempt before checking it, so parallel guesses cannot slip past the limit.
  const rows = await sql`
    UPDATE students SET
      failed_attempts = CASE WHEN failed_attempts + 1 > ${MAX_FAILED} THEN 1 ELSE failed_attempts + 1 END,
      locked_until = CASE WHEN failed_attempts + 1 = ${MAX_FAILED} THEN NOW() + INTERVAL '5 minutes' ELSE NULL END
    WHERE school_year = ${schoolYear} AND student_code = ${code} AND active AND pin_hash IS NOT NULL
      AND (locked_until IS NULL OR locked_until < NOW())
    RETURNING pin_hash, pin_version, failed_attempts
  `;
  if (!rows.length) return { ok: false, locked: true };
  if (!(await matchesPin(pin, String(rows[0].pin_hash)))) return { ok: false, locked: Number(rows[0].failed_attempts) >= MAX_FAILED };
  await sql`
    UPDATE students SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW()
    WHERE school_year = ${schoolYear} AND student_code = ${code}
  `;
  return { ok: true, pinVersion: Number(rows[0].pin_version) };
}

/** Clears the PIN and signs the student out everywhere (the version no longer matches). */
export async function resetStudentPin(schoolYear: string, code: string) {
  await ensureTables();
  await getSql()`
    UPDATE students SET pin_hash = NULL, pin_version = pin_version + 1, failed_attempts = 0, locked_until = NULL, updated_at = NOW()
    WHERE school_year = ${schoolYear} AND student_code = ${code}
  `;
  accountCache.delete(cacheKey(schoolYear, code));
}

/* ---------- roster ---------- */

export async function listRoster(schoolYear: string): Promise<RosterRow[]> {
  await ensureTables();
  const rows = await getSql()`
    SELECT student_code, full_name, class_name, student_number, pin_hash IS NOT NULL AS has_pin, last_login_at
    FROM students WHERE school_year = ${schoolYear} AND active
    ORDER BY class_name, student_number
  `;
  return rows.map((row) => ({ ...toIdentity(row), hasPin: row.has_pin === true, lastLoginAt: row.last_login_at ? new Date(String(row.last_login_at)).toISOString() : null }));
}

/**
 * Replaces the listed classes. Students who stay keep their PIN; students no
 * longer in those classes are deactivated rather than deleted.
 */
export async function importRoster(schoolYear: string, students: RosterStudent[]) {
  await ensureTables();
  const sql = getSql();
  const classNames = [...new Set(students.map((student) => student.className))];
  const payload = JSON.stringify(students);
  await sql.transaction([
    sql`UPDATE students SET active = FALSE, updated_at = NOW() WHERE school_year = ${schoolYear} AND class_name = ANY(${classNames})`,
    sql`
      INSERT INTO students (school_year, student_code, full_name, class_name, student_number)
      SELECT ${schoolYear}, item->>'code', item->>'name', item->>'className', (item->>'studentNumber')::smallint
      FROM jsonb_array_elements(${payload}::jsonb) AS item
      ON CONFLICT (school_year, student_code) DO UPDATE SET
        full_name = EXCLUDED.full_name, class_name = EXCLUDED.class_name,
        student_number = EXCLUDED.student_number, active = TRUE, updated_at = NOW()
    `,
  ]);
  accountCache.clear();
}

/** Erases a class from the roster, PINs included. Lesson results are kept. */
export async function deleteRosterClass(schoolYear: string, className: string) {
  await ensureTables();
  await getSql()`DELETE FROM students WHERE school_year = ${schoolYear} AND class_name = ${className}`;
  accountCache.clear();
}
