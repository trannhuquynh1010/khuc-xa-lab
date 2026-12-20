import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { listOpenLessons, setLessonsOpen, switchableLessonKeys } from "@/lib/lesson-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!(await isTeacherAuthenticated())) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const body = await request.json().catch(() => null) as { keys?: unknown; open?: unknown } | null;
  const keys = Array.isArray(body?.keys) ? body.keys.filter((key): key is string => typeof key === "string" && switchableLessonKeys.includes(key)) : [];
  if (!keys.length || typeof body?.open !== "boolean") return NextResponse.json({ error: "Thao tác không hợp lệ." }, { status: 400 });
  try {
    await setLessonsOpen([...new Set(keys)], body.open);
    return NextResponse.json({ open: await listOpenLessons(true) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Lesson toggle error", error);
    return NextResponse.json({ error: "Chưa lưu được. Cô thử lại nhé." }, { status: 500 });
  }
}
