import { NextResponse } from "next/server";
import { isTeacherAuthenticated } from "@/lib/auth";
import { listOpenLessons } from "@/lib/lesson-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ open: await listOpenLessons(), teacher: await isTeacherAuthenticated() }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Lesson status error", error);
    return NextResponse.json({ error: "Chưa tải được danh sách bài." }, { status: 500 });
  }
}
