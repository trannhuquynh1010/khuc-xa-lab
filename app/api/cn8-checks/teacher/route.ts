import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getCheckModule } from "@/lib/cn8-modules";
import { countCn8Results, deleteCn8Results, listCn8Results } from "@/lib/cn8-db";
import { getCurrentSchoolYear, isSchoolYear } from "@/lib/school-years";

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
    const rows = mod ? await listCn8Results(schoolYear, mod.key) : [];
    return NextResponse.json({ schoolYear, counts, rows }, { headers: noStore });
  } catch (error) {
    console.error("CN8 teacher load error", error);
    return NextResponse.json({ error: "Chưa tải được kết quả." }, { status: 500 });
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
