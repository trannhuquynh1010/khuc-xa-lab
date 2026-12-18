import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getCurrentSchoolYear } from "@/lib/school-years";
import { clearStudentCookie, getSignedInStudent, issueStudentToken, setStudentCookie } from "@/lib/student-auth";
import { checkStudentPin, claimStudentPin, getStudentAccount, isStudentLoginRequired } from "@/lib/student-db";
import { isPin, isWeakPin, normalizeStudentCode, type StudentSessionInfo } from "@/lib/student-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });

export async function GET(request: Request) {
  try {
    const required = await isStudentLoginRequired();
    const info: StudentSessionInfo = {
      required,
      student: required ? await getSignedInStudent(request) : null,
      teacher: await isTeacherAuthenticated(),
    };
    return reply(info);
  } catch (error) {
    console.error("Student session error", error);
    return reply({ error: "Chưa kết nối được lớp học." }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const code = normalizeStudentCode(body?.code);
    if (!body || !code) return reply({ error: "Mã số học sinh chưa đúng." }, 400);
    const schoolYear = getCurrentSchoolYear();
    const account = await getStudentAccount(schoolYear, code, true);
    if (!account) return reply({ error: "Không tìm thấy mã số này. Em kiểm tra lại, hoặc báo cô nếu mã đã đúng." }, 404);

    if (body.action === "lookup") {
      // Only a given name and class, and only before a PIN exists: enough to
      // notice a typo without turning the form into a school directory.
      return reply(account.hasPin ? { hasPin: true } : { hasPin: false, hint: `${account.name.split(" ").at(-1)} · ${account.className}` });
    }

    const pin = body.pin;
    if (!isPin(pin)) return reply({ error: "Mã PIN gồm đúng 6 chữ số." }, 400);
    let pinVersion: number | null;
    if (body.action === "create") {
      if (isWeakPin(pin, code)) return reply({ error: "Mã PIN này dễ đoán quá. Em chọn số khác nhé." }, 400);
      pinVersion = await claimStudentPin(schoolYear, code, pin);
      if (pinVersion === null) return reply({ error: "Mã số này đã có PIN. Nếu không phải em đặt, hãy báo cô đặt lại." }, 409);
    } else {
      if (!account.hasPin) return reply({ error: "Mã số này chưa có PIN. Em hãy đặt PIN mới." }, 409);
      const check = await checkStudentPin(schoolYear, code, pin);
      if (!check.ok) {
        return check.locked
          ? reply({ error: "Sai PIN quá nhiều lần. Em chờ 5 phút, hoặc nhờ cô đặt lại PIN." }, 429)
          : reply({ error: "Sai PIN. Em thử lại nhé." }, 401);
      }
      pinVersion = check.pinVersion;
    }
    const token = issueStudentToken(code, pinVersion);
    const student = { code: account.code, name: account.name, className: account.className, studentNumber: account.studentNumber };
    // In a Canvas frame the cookie would be dropped, so the page keeps the token itself.
    if (body.embedded === true) return reply({ student, token });
    await setStudentCookie(token);
    return reply({ student });
  } catch (error) {
    console.error("Student sign-in error", error);
    return reply({ error: "Chưa đăng nhập được. Em thử lại nhé." }, 500);
  }
}

export async function DELETE() {
  await clearStudentCookie();
  return reply({ ok: true });
}
