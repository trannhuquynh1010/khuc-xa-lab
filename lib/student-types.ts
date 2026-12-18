/** What the browser knows about the signed-in student. */
export type StudentIdentity = {
  code: string;
  name: string;
  className: string;
  studentNumber: number;
};

export type StudentSessionInfo = {
  /** The teacher has switched on "must sign in". */
  required: boolean;
  student: StudentIdentity | null;
  /** A teacher is signed in on this browser, so the student gate stays open. */
  teacher: boolean;
};

export type RosterStudent = StudentIdentity;
export type RosterRow = RosterStudent & { hasPin: boolean; lastLoginAt: string | null };

/** "9h4", "9 H04" and "9H04" are all the same class; anything else is not a class. */
/** The classes taught this year, written the way the school writes them. */
export const taughtClasses = {
  ly9: ["9H04", "9H05", "9H08", "9H09"],
  cn8: ["8A1", "8A2", "8A3", "8A4", "8A5"],
  cn6: ["6A6", "6A7", "6A8", "6A9", "6A10"],
} as const;
export const allTaughtClasses: string[] = Object.values(taughtClasses).flat();

/**
 * "9h4", "9 H04" and "9H04" are the same class. A taught class keeps the
 * school's spelling (6A6, 9H04); any other class is written with two digits.
 */
export function normalizeClassName(value: unknown): string | null {
  const match = /^([6-9])\s*\.?\s*([A-Za-z])\s*\.?\s*0*(\d{1,2})$/.exec(String(value ?? "").trim());
  if (!match || Number(match[3]) === 0) return null;
  const grade = match[1], letter = match[2].toUpperCase(), number = Number(match[3]);
  const known = allTaughtClasses.find((name) => name.startsWith(grade + letter) && Number(name.slice(2)) === number);
  return known ?? `${grade}${letter}${String(number).padStart(2, "0")}`;
}

/** Accepts the bare code or the school account "code@lsts.edu.vn". */
export function normalizeStudentCode(value: unknown): string | null {
  const code = String(value ?? "").trim().split("@")[0].toUpperCase().replace(/\s+/g, "");
  return /^[A-Z0-9._-]{2,32}$/.test(code) ? code : null;
}

export function isPin(value: unknown): value is string {
  return typeof value === "string" && /^\d{6}$/.test(value);
}

/** PINs a classmate would try first. */
export function isWeakPin(pin: string, code = "") {
  if (/^(\d)\1{5}$/.test(pin) || "01234567890".includes(pin) || "09876543210".includes(pin)) return true;
  return code.length >= 6 && code.endsWith(pin);
}
