import "server-only";

import { cookies } from "next/headers";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getCurrentSchoolYear } from "@/lib/school-years";
import { getStudentAccount, isStudentLoginRequired } from "@/lib/student-db";
import { createStudentToken, readStudentToken, STUDENT_SESSION_SECONDS } from "@/lib/student-token";
import type { StudentIdentity } from "@/lib/student-types";

export const STUDENT_TOKEN_HEADER = "X-Student-Token";
const COOKIE_NAME = "lop_hoc_student";

export function issueStudentToken(code: string, pinVersion: number) {
  return createStudentToken({ schoolYear: getCurrentSchoolYear(), code, pinVersion }, process.env.AUTH_SECRET ?? "");
}

export async function setStudentCookie(token: string) {
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STUDENT_SESSION_SECONDS,
  });
}

export async function clearStudentCookie() {
  (await cookies()).delete(COOKIE_NAME);
}

/**
 * Who is asking? Inside Canvas the page runs in a third-party frame where
 * browsers drop cookies, so it sends the token in a header instead.
 */
export async function getSignedInStudent(request: Request): Promise<StudentIdentity | null> {
  const token = request.headers.get(STUDENT_TOKEN_HEADER) || (await cookies()).get(COOKIE_NAME)?.value;
  const session = token ? readStudentToken(token, process.env.AUTH_SECRET ?? "") : null;
  const schoolYear = getCurrentSchoolYear();
  if (!session || session.schoolYear !== schoolYear) return null;
  const account = await getStudentAccount(schoolYear, session.code);
  if (!account || !account.hasPin || account.pinVersion !== session.pinVersion) return null;
  return { code: account.code, name: account.name, className: account.className, studentNumber: account.studentNumber };
}

/**
 * Stops a student from reading or writing as somebody else. Pass only what the
 * route needs: group experiments check the class, personal work also the roll
 * number. Returns the refusal to send back, or null when the request may go on.
 */
export async function refuseOtherStudent(request: Request, claim: { className?: unknown; studentNumber?: unknown; code?: unknown }): Promise<Response | null> {
  if (!(await isStudentLoginRequired())) return null;
  const student = await getSignedInStudent(request);
  if (!student) {
    if (await isTeacherAuthenticated()) return null;
    return Response.json({ error: "Em cần đăng nhập bằng mã số học sinh.", needsLogin: true }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const matches = (claim.className === undefined || claim.className === student.className)
    && (claim.studentNumber === undefined || Number(claim.studentNumber) === student.studentNumber)
    && (claim.code === undefined || claim.code === student.code);
  return matches ? null : Response.json({ error: "Thông tin bài làm không khớp với tài khoản đang đăng nhập. Em tải lại trang nhé." }, { status: 403, headers: { "Cache-Control": "no-store" } });
}
