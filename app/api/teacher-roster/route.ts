import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getCurrentSchoolYear } from "@/lib/school-years";
import { deleteRosterClass, importRoster, isStudentLoginRequired, listRoster, resetStudentPin, setStudentLoginRequired } from "@/lib/student-db";
import { normalizeClassName, normalizeStudentCode, type RosterStudent } from "@/lib/student-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

function readStudents(value: unknown): RosterStudent[] | string {
  if (!Array.isArray(value) || !value.length) return "Danh sách đang trống.";
  if (value.length > 1500) return "Danh sách quá dài. Chỉ chọn các lớp cô dạy.";
  const students: RosterStudent[] = [];
  const codes = new Set<string>();
  const seats = new Set<string>();
  for (const item of value as Record<string, unknown>[]) {
    const code = normalizeStudentCode(item?.code);
    const className = normalizeClassName(item?.className);
    const name = typeof item?.name === "string" ? item.name.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 100) : "";
    const studentNumber = Number(item?.studentNumber);
    if (!code || !className || !name || !Number.isInteger(studentNumber) || studentNumber < 1 || studentNumber > 60) return `Dòng của “${name || String(item?.code ?? "?")}” chưa hợp lệ.`;
    if (codes.has(code)) return `Mã số ${code} xuất hiện hai lần.`;
    if (seats.has(`${className}:${studentNumber}`)) return `Lớp ${className} có hai học sinh cùng STT ${studentNumber}.`;
    codes.add(code);
    seats.add(`${className}:${studentNumber}`);
    students.push({ code, name, className, studentNumber });
  }
  return students;
}

async function snapshot() {
  const [required, students] = await Promise.all([isStudentLoginRequired(), listRoster(getCurrentSchoolYear())]);
  return { required, students, schoolYear: getCurrentSchoolYear() };
}

export async function GET() {
  if (!(await isTeacherAuthenticated())) return reply({ error: "Chưa đăng nhập." }, 401);
  try {
    return reply(await snapshot());
  } catch (error) {
    console.error("Roster load error", error);
    return reply({ error: "Chưa tải được danh sách." }, 500);
  }
}

export async function POST(request: Request) {
  if (!(await isTeacherAuthenticated())) return reply({ error: "Chưa đăng nhập." }, 401);
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const schoolYear = getCurrentSchoolYear();
    if (body?.action === "import") {
      const students = readStudents(body.students);
      if (typeof students === "string") return reply({ error: students }, 400);
      await importRoster(schoolYear, students);
    } else if (body?.action === "reset-pin") {
      const code = normalizeStudentCode(body.code);
      if (!code) return reply({ error: "Mã số chưa đúng." }, 400);
      await resetStudentPin(schoolYear, code);
    } else if (body?.action === "delete-class") {
      const className = normalizeClassName(body.className);
      if (!className) return reply({ error: "Lớp chưa đúng." }, 400);
      await deleteRosterClass(schoolYear, className);
    } else if (body?.action === "set-required") {
      if (body.required === true && !(await listRoster(schoolYear)).length) return reply({ error: "Cần tải danh sách học sinh lên trước." }, 400);
      await setStudentLoginRequired(body.required === true);
    } else return reply({ error: "Thao tác không hợp lệ." }, 400);
    return reply(await snapshot());
  } catch (error) {
    console.error("Roster update error", error);
    return reply({ error: "Chưa lưu được. Cô thử lại nhé." }, 500);
  }
}
