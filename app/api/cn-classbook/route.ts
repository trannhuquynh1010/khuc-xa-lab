import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { isAttendStatus, isCbClass, isCbWeek, isStudentCode, REDEEM_LIMIT } from "@/lib/cn-classbook";
import { addPoint, deletePoint, getClassBook, setAttendance, setRedeem } from "@/lib/cn-classbook-db";
import { getCurrentSchoolYear } from "@/lib/school-years";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status, headers: noStore });
}

export async function GET(request: Request) {
  if (!(await isTeacherAuthenticated())) return fail("Chưa đăng nhập.", 401);
  const className = new URL(request.url).searchParams.get("class");
  const year = getCurrentSchoolYear();
  try {
    const { counts, book } = await getClassBook(year, isCbClass(className) ? className : null);
    return NextResponse.json({ schoolYear: year, counts, book }, { headers: noStore });
  } catch (error) {
    console.error("CN classbook load error", error);
    return fail("Chưa tải được sổ lớp.", 500);
  }
}

export async function POST(request: Request) {
  if (!(await isTeacherAuthenticated())) return fail("Chưa đăng nhập.", 401);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Dữ liệu không hợp lệ.");
  }
  const year = getCurrentSchoolYear();
  const { action, className, week } = body;

  try {
    if (!isCbClass(className)) return fail("Thiếu lớp.");

    if (action === "unpoint") {
      if (typeof body.id !== "string" || body.id.length > 64) return fail("Thiếu mã điểm.");
      const ok = await deletePoint(year, className, body.id);
      return ok ? NextResponse.json({ ok: true }, { headers: noStore }) : fail("Không tìm thấy.", 404);
    }

    if (action === "set-redeem") {
      const points = Number(body.points);
      if (!isStudentCode(body.code)) return fail("Thiếu học sinh.");
      if (!Number.isInteger(points) || points < 0 || points > REDEEM_LIMIT) return fail("Số điểm đổi phải là số nguyên từ 0.");
      await setRedeem(year, className, body.code, points);
      return NextResponse.json({ ok: true }, { headers: noStore });
    }

    if (!isCbWeek(week)) return fail("Tuần không hợp lệ.");

    if (action === "attend") {
      const codes = Array.isArray(body.codes) ? body.codes : [];
      if (!codes.length || codes.length > 60 || !codes.every(isStudentCode)) return fail("Thiếu học sinh.");
      const status = body.status === null ? null : isAttendStatus(body.status) ? body.status : undefined;
      if (status === undefined) return fail("Trạng thái không hợp lệ.");
      await setAttendance(year, className, week, codes as string[], status);
      return NextResponse.json({ ok: true }, { headers: noStore });
    }

    if (!isStudentCode(body.code)) return fail("Thiếu học sinh.");

    if (action === "point") {
      const delta = Number(body.delta);
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 120) : "";
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10) return fail("Số điểm từ −10 đến 10.");
      const point = await addPoint(year, className, week, body.code, delta, reason);
      return NextResponse.json({ ok: true, point }, { headers: noStore });
    }

    return fail("Thao tác không hợp lệ.");
  } catch (error) {
    if (error instanceof Error && error.message === "not-on-roster") return fail("Học sinh không có trong danh sách lớp.");
    console.error("CN classbook save error", error);
    return fail("Chưa lưu được, thử lại.", 500);
  }
}
