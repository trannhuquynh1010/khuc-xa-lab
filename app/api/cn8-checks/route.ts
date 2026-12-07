import { NextResponse } from "next/server";
import { getCheckModule, isRollNumber, normalizeClassName, sanitizeItems, summarizeItems } from "@/lib/cn8-checks";
import { getCn8Attempt, saveCn8Attempt } from "@/lib/cn8-db";
import { getCurrentSchoolYear } from "@/lib/school-years";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0" };

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mod = getCheckModule(searchParams.get("module") ?? "");
  const className = normalizeClassName(searchParams.get("className"));
  const studentNumber = Number(searchParams.get("studentNumber"));
  if (!mod || !className || !isRollNumber(studentNumber)) {
    return NextResponse.json({ error: "Thông tin chưa hợp lệ." }, { status: 400 });
  }
  try {
    const row = await getCn8Attempt(getCurrentSchoolYear(), mod.key, className, studentNumber);
    return NextResponse.json({ items: row?.items ?? {}, studentName: row?.studentName ?? "" }, { headers: noStore });
  } catch (error) {
    console.error("CN8 check load error", error);
    return NextResponse.json({ error: "Chưa tải được bài làm." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (body?.website) return NextResponse.json({ ok: true });
    const mod = getCheckModule(String(body?.module ?? ""));
    const className = normalizeClassName(body?.className);
    if (!mod || !className || !isRollNumber(body?.studentNumber)) {
      return NextResponse.json({ error: "Hãy nhập đúng lớp và số thứ tự." }, { status: 400 });
    }
    if (JSON.stringify(body.items ?? {}).length > 40_000) {
      return NextResponse.json({ error: "Dữ liệu quá lớn." }, { status: 400 });
    }
    const items = sanitizeItems(mod, body.items);
    if (!items) return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
    const studentName = typeof body.studentName === "string" ? body.studentName.normalize("NFC").trim().slice(0, 60) : "";
    const sum = summarizeItems(mod, items);
    await saveCn8Attempt({ schoolYear: getCurrentSchoolYear(), moduleKey: mod.key, className, studentNumber: body.studentNumber, studentName, items, ...sum });
    return NextResponse.json({ ok: true, ...sum }, { headers: noStore });
  } catch (error) {
    console.error("CN8 check save error", error);
    return NextResponse.json({ error: "Chưa lưu được. Đang thử lại…" }, { status: 500 });
  }
}
