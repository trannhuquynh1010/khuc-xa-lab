import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getCheckModule, normalizeClassName } from "@/lib/cn8-checks";
import { listCn8Attempts, listCn8Classes, resetCn8Class } from "@/lib/cn8-db";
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
    const classes = await listCn8Classes(schoolYear);
    const mod = getCheckModule(searchParams.get("module") ?? "");
    const className = normalizeClassName(searchParams.get("className"));
    const rows = mod && className ? await listCn8Attempts(schoolYear, mod.key, className) : [];
    return NextResponse.json({ schoolYear, classes, rows }, { headers: noStore });
  } catch (error) {
    console.error("CN8 teacher load error", error);
    return NextResponse.json({ error: "Chưa tải được kết quả." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isTeacherAuthenticated())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const mod = getCheckModule(searchParams.get("module") ?? "");
  const className = normalizeClassName(searchParams.get("className"));
  if (!mod || !className) return NextResponse.json({ error: "Thiếu lớp hoặc module." }, { status: 400 });
  try {
    await resetCn8Class(getCurrentSchoolYear(), mod.key, className);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch (error) {
    console.error("CN8 teacher reset error", error);
    return NextResponse.json({ error: "Chưa xoá được." }, { status: 500 });
  }
}
