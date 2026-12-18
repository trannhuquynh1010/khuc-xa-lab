import { normalizeClassName, normalizeStudentCode, type RosterStudent } from "./student-types";

type Sheet = { name: string; rows: string[][] };
export type RosterColumns = { code: number; name: number; givenName: number; className: number; studentNumber: number };
export type RosterParse = {
  headers: string[];
  columns: RosterColumns;
  students: RosterStudent[];
  /** Rows that look like a student but cannot be used, with the reason. */
  skipped: { row: string; reason: string; className?: string }[];
  /** Classes whose roll numbers were taken from file order. */
  renumbered: string[];
};

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const patterns: Record<keyof RosterColumns, RegExp[]> = {
  code: [/^(ma|ma so|id|code) (hs|hoc sinh)\b/, /^(mshs|mahs|student (id|code|number|no))\b/, /^(ma so|ma|id|code)$/, /^ma so noi bo/, /^ma dinh danh/],
  name: [/^(ho va ten|ho ten|ten hoc sinh|full ?name|student name|name)\b/, /^(ho|ho va (ten )?(dem|lot)|ho (dem|lot)|ten (dem|lot)|last name)$/],
  givenName: [/^(ten|first name)$/],
  className: [/^(lop|class)\b/, /^(ten|ma) lop/],
  studentNumber: [/^(stt|so thu tu|no|roll)\b/, /^so tt$/],
};

function guessColumns(header: string[]): RosterColumns {
  const cells = header.map(plain);
  const find = (key: keyof RosterColumns) => {
    for (const pattern of patterns[key]) {
      const index = cells.findIndex((cell) => pattern.test(cell));
      if (index >= 0) return index;
    }
    return -1;
  };
  const columns = { code: find("code"), name: find("name"), givenName: find("givenName"), className: find("className"), studentNumber: find("studentNumber") };
  // With several plain "STT" columns the later one counts within the class.
  const plainNumbers = cells.flatMap((cell, index) => (/^(stt|so thu tu)$/.test(cell) ? [index] : []));
  if (plainNumbers.length > 1) columns.studentNumber = plainNumbers.at(-1)!;
  // "STT lớp" beats a running number for the whole school.
  const classNumber = cells.findIndex((cell) => /^(stt|so thu tu) (trong |theo )?lop/.test(cell));
  if (classNumber >= 0) columns.studentNumber = classNumber;
  // A full-name column already contains the given name.
  if (columns.name >= 0 && /^(ho va ten|ho ten|ten hoc sinh|full|student name|name)/.test(cells[columns.name]) && !/(dem|lot)/.test(cells[columns.name])) columns.givenName = -1;
  return columns;
}

function headerRow(rows: string[][]) {
  let best = { index: 0, hits: 0 };
  rows.slice(0, 25).forEach((row, index) => {
    const guess = guessColumns(row);
    const hits = [guess.code, guess.name, guess.className, guess.studentNumber].filter((column) => column >= 0).length;
    if (hits > best.hits) best = { index, hits };
  });
  return best.index;
}

export function parseRoster(sheets: Sheet[], override?: Partial<RosterColumns>): RosterParse {
  const result: RosterParse = { headers: [], columns: { code: -1, name: -1, givenName: -1, className: -1, studentNumber: -1 }, students: [], skipped: [], renumbered: [] };
  const numbers = new Map<string, number[]>();
  const codes = new Set<string>();
  let first = true;

  for (const sheet of sheets) {
    if (!sheet.rows.some((row) => row.some(Boolean))) continue;
    const start = headerRow(sheet.rows);
    const header = sheet.rows[start];
    const columns = { ...guessColumns(header), ...override };
    if (!override && (columns.code < 0 || columns.name < 0) && !first) continue;
    if (first || (result.columns.code < 0 && columns.code >= 0)) {
      result.headers = Array.from(header, (cell) => cell ?? "");
      result.columns = columns;
    }
    first = false;
    if (columns.code < 0 || columns.name < 0) continue;
    const sheetClass = normalizeClassName(sheet.name.replace(/^(lớp|lop|class)\s*/i, ""));

    for (const row of sheet.rows.slice(start + 1)) {
      const cell = (column: number) => (column >= 0 ? row[column] ?? "" : "");
      if (!cell(columns.code) && !cell(columns.name)) continue;
      const name = [cell(columns.name), cell(columns.givenName)].join(" ").normalize("NFC").replace(/\s+/g, " ").trim();
      const code = normalizeStudentCode(cell(columns.code));
      const className = normalizeClassName(cell(columns.className)) ?? (columns.className < 0 ? sheetClass : null);
      const label = [cell(columns.code), name, cell(columns.className)].filter(Boolean).join(" · ");
      const rowClass = className ?? undefined;
      if (!code) { result.skipped.push({ row: label, reason: "thiếu hoặc sai mã số", className: rowClass }); continue; }
      if (!name) { result.skipped.push({ row: label, reason: "thiếu tên", className: rowClass }); continue; }
      if (!className) { result.skipped.push({ row: label, reason: "không đọc được lớp" }); continue; }
      if (codes.has(code)) { result.skipped.push({ row: label, reason: "trùng mã số", className }); continue; }
      codes.add(code);
      const studentNumber = Number(cell(columns.studentNumber) || NaN);
      numbers.set(className, [...(numbers.get(className) ?? []), studentNumber]);
      result.students.push({ code, name, className, studentNumber });
    }
  }

  // A roll number must be 1-60 and unique in its class. A column that counts
  // through the whole school fails this, so fall back to the order in the file.
  for (const [className, list] of numbers) {
    const usable = list.every((n) => Number.isInteger(n) && n >= 1 && n <= 60) && new Set(list).size === list.length && Math.max(...list) <= list.length + 10;
    if (usable) continue;
    result.renumbered.push(className);
    let next = 1;
    for (const student of result.students) if (student.className === className) student.studentNumber = next++;
  }
  result.renumbered.sort();
  return result;
}
