import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { isStudentCode } from "@/lib/cn-classbook";
import { isCn6Challenge } from "@/lib/cn6-challenges";
import { awardBonus, deleteResult, listChallenge, revokeBonus } from "@/lib/cn6-challenge-db";
import { getCurrentSchoolYear } from "@/lib/school-years";
import { listRoster } from "@/lib/student-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

export async function GET(request: Request) {
  if (!(await isTeacherAuthenticated())) return fail("Chưa đăng nhập.", 401);
  const challenge = new URL(request.url).searchParams.get("challenge");
  if (!isCn6Challenge(challenge)) return fail("Không có thử thách này.");
  try {
    const year = getCurrentSchoolYear();
    const [rows, roster] = await Promise.all([listChallenge(year, challenge), listRoster(year)]);
    // Học sinh khối 6 theo danh sách lớp, để cô thấy cả những em chưa vào bài.
    const students = roster.filter((s) => s.className.startsWith("6")).map((s) => ({ code: s.code, name: s.name, className: s.className, stt: s.studentNumber }));
    return NextResponse.json({ rows, students }, { headers: noStore });
  } catch (error) {
    console.error("CN6 challenge teacher load error", error);
    return fail("Chưa tải được kết quả.", 500);
  }
}

/** award: cộng điểm vào Sổ lớp · revoke: huỷ điểm đã cộng · delete: xoá kết quả của một em. */
export async function POST(request: Request) {
  if (!(await isTeacherAuthenticated())) return fail("Chưa đăng nhập.", 401);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const challenge = body?.challenge;
  if (!isCn6Challenge(challenge) || !isStudentCode(body?.code)) return fail("Thông tin chưa hợp lệ.");
  const year = getCurrentSchoolYear();
  try {
    if (body.action === "award") {
      const delta = Number(body.delta);
      if (delta !== 1 && delta !== 2) return fail("Chỉ cộng +1 hoặc +2.");
      return NextResponse.json({ ok: true, bonus: await awardBonus(year, challenge, body.code, delta) }, { headers: noStore });
    }
    if (body.action === "revoke") {
      await revokeBonus(year, challenge, body.code);
      return NextResponse.json({ ok: true }, { headers: noStore });
    }
    if (body.action === "delete") {
      await revokeBonus(year, challenge, body.code);
      await deleteResult(year, challenge, body.code);
      return NextResponse.json({ ok: true }, { headers: noStore });
    }
    return fail("Thao tác không hợp lệ.");
  } catch (error) {
    if (error instanceof Error && error.message === "already") return fail("Em này đã được cộng điểm rồi.", 409);
    if (error instanceof Error && error.message === "no-result") return fail("Em này chưa có kết quả.", 404);
    if (error instanceof Error && error.message === "not-on-roster") return fail("Học sinh không có trong danh sách lớp.");
    console.error("CN6 challenge teacher action error", error);
    return fail("Chưa thực hiện được. Cô thử lại nhé.", 500);
  }
}
