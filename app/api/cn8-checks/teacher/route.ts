import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getCheckModule } from "@/lib/cn8-modules";
import { countCn8Results, deleteCn8Results, listCn8Results, listCollected, setCollected } from "@/lib/cn8-db";
import { getCurrentSchoolYear, isSchoolYear } from "@/lib/school-years";
import { listRoster } from "@/lib/student-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  if (!(await isTeacherAuthenticated())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const year = searchParams.get("schoolYear");
  const schoolYear = isSchoolYear(year) ? year : getCurrentSchoolYear();
  try {
    const counts = await countCn8Results(schoolYear);
    const mod = getCheckModule(searchParams.get("module") ?? "");
    const [rows, roster, collected] = await Promise.all([mod ? listCn8Results(schoolYear, mod.key) : [], listRoster(schoolYear), mod ? listCollected(schoolYear, mod.key) : {}]);
    // Học sinh khối 8 (theo danh sách lớp) để cô thấy cả những em chưa vào bài.
    const students = roster.filter((s) => s.className.startsWith("8")).map((s) => ({ code: s.code, name: s.name, className: s.className, stt: s.studentNumber }));
    return NextResponse.json({ schoolYear, counts, rows, students, collected }, { headers: noStore });
  } catch (error) {
    console.error("CN8 teacher load error", error);
    return NextResponse.json({ error: "Chưa tải được kết quả." }, { status: 500 });
  }
}

/**
 * "collect": thu bài / mở lại một lớp.
 * (+1 cho 10 bạn đầu bảng được Sổ lớp tự tính từ kết quả, không cần ghi.)
 */
export async function POST(request: Request) {
  if (!(await isTeacherAuthenticated())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const mod = getCheckModule(String(body?.module ?? ""));
    const className = body?.className;
    if (!mod || typeof className !== "string" || !/^[0-9A-Z]{2,8}$/.test(className)) return NextResponse.json({ error: "Thông tin chưa hợp lệ." }, { status: 400 });
    const schoolYear = getCurrentSchoolYear();
    if (body?.action === "collect") {
      await setCollected(schoolYear, mod.key, className, body.on === true);
      return NextResponse.json({ ok: true, collected: await listCollected(schoolYear, mod.key) }, { headers: noStore });
    }
    return NextResponse.json({ error: "Thao tác không hợp lệ." }, { status: 400 });
  } catch (error) {
    console.error("CN8 teacher action error", error);
    return NextResponse.json({ error: "Chưa thực hiện được. Cô thử lại nhé." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isTeacherAuthenticated())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const mod = getCheckModule(searchParams.get("module") ?? "");
  const learnerId = searchParams.get("learnerId") ?? undefined;
  if (!mod) return NextResponse.json({ error: "Thiếu module." }, { status: 400 });
  try {
    await deleteCn8Results(getCurrentSchoolYear(), mod.key, learnerId || undefined);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    console.error("CN8 teacher reset error", error);
    return NextResponse.json({ error: "Chưa xoá được." }, { status: 500 });
  }
}
