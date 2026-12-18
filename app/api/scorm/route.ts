import { isTeacherAuthenticated } from "@/lib/auth";
import { getLesson } from "@/lib/lessons";
import { buildScormPackage } from "@/lib/scorm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await isTeacherAuthenticated())) return Response.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const lesson = getLesson(new URL(request.url).searchParams.get("lesson"));
  if (!lesson || !lesson.canvas) return Response.json({ error: "Không có bài này." }, { status: 404 });
  return new Response(new Uint8Array(buildScormPackage(lesson)), {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="SCORM_${lesson.key}.zip"`, "Cache-Control": "private, no-store" },
  });
}
