import { NextResponse } from "next/server";
import { rankBest, sanitizeItems, summarizeItems } from "@/lib/cn8-checks";
import { getCheckModule } from "@/lib/cn8-modules";
import { getCn8Result, isCollected, listCn8Results, saveCn8Result } from "@/lib/cn8-db";
import { listRoster } from "@/lib/student-db";
import { getCurrentSchoolYear } from "@/lib/school-years";
import { isLessonOpen } from "@/lib/lesson-settings";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getSignedInStudent, refuseOtherStudent } from "@/lib/student-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0" };
const learnerOk = (v: unknown): v is string => typeof v === "string" && /^[\w.@:-]{1,64}$/.test(v);

/** Lớp của em đang đăng nhập bằng mã số (bài làm trong Canvas không có lớp). */
async function classOfLearner(request: Request, learnerId: string) {
  const student = await getSignedInStudent(request);
  return student && student.code === learnerId ? student.className : null;
}

/** Em đang đứng thứ mấy trong lớp theo điểm cao nhất. */
async function classRank(moduleKey: string, learnerId: string) {
  const year = getCurrentSchoolYear();
  const [rows, roster] = await Promise.all([listCn8Results(year, moduleKey), listRoster(year)]);
  const classOf = new Map(roster.map((s) => [s.code, s.className]));
  return rankBest(rows.map((r) => ({ ...r, className: classOf.get(r.learnerId) ?? null }))).get(learnerId) ?? null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mod = getCheckModule(searchParams.get("module") ?? "");
  const learnerId = searchParams.get("learnerId");
  if (!mod || !learnerOk(learnerId)) return NextResponse.json({ error: "Thông tin chưa hợp lệ." }, { status: 400 });
  try {
    const refusal = await refuseOtherStudent(request, { code: learnerId });
    if (refusal) return refusal;
    const year = getCurrentSchoolYear();
    const className = await classOfLearner(request, learnerId);
    const [row, collected] = await Promise.all([getCn8Result(year, mod.key, learnerId), className ? isCollected(year, mod.key, className) : false]);
    const rank = row && row.best > 0 && className ? await classRank(mod.key, learnerId) : null;
    // "?status=1": trang làm bài hỏi định kì xem cô đã thu bài chưa.
    if (searchParams.has("status")) return NextResponse.json({ collected, rank, best: row?.best ?? 0 }, { headers: noStore });
    if (!row) return NextResponse.json({ seed: 0, collected }, { headers: noStore });
    return NextResponse.json({ seed: row.seed, attempt: row.attempt, items: row.items, best: row.best, passed: Boolean(row.passedAt), rank, collected }, { headers: noStore });
  } catch (error) {
    console.error("CN8 check load error", error);
    return NextResponse.json({ error: "Chưa tải được bài làm." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const mod = getCheckModule(String(body?.module ?? ""));
    const seed = Number(body?.seed), attempt = Number(body?.attempt);
    if (!mod || !learnerOk(body?.learnerId) || !Number.isInteger(seed) || seed <= 0 || !Number.isInteger(attempt) || attempt < 1 || attempt > 10000) {
      return NextResponse.json({ error: "Dữ liệu chưa hợp lệ." }, { status: 400 });
    }
    const refusal = await refuseOtherStudent(request, { code: body.learnerId });
    if (refusal) return refusal;
    if (!(await isLessonOpen(`cn8-${mod.key}`)) && !(await isTeacherAuthenticated())) return NextResponse.json({ error: "Cô đã đóng bài này." }, { status: 403 });
    const year = getCurrentSchoolYear();
    const className = await classOfLearner(request, body.learnerId);
    if (className && (await isCollected(year, mod.key, className))) return NextResponse.json({ error: "Cô đã thu bài.", collected: true }, { status: 403, headers: noStore });
    if (JSON.stringify(body.items ?? {}).length > 40_000) return NextResponse.json({ error: "Dữ liệu quá lớn." }, { status: 400 });
    const items = sanitizeItems(mod, body.items);
    if (!items) return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
    const learnerName = typeof body.learnerName === "string" ? body.learnerName.normalize("NFC").trim().slice(0, 80) : "";
    const sum = summarizeItems(mod, items);
    const saved = await saveCn8Result({
      schoolYear: year, moduleKey: mod.key, learnerId: body.learnerId, learnerName,
      attempt, seed, items, score: sum.score, complete: sum.complete, perfect: sum.complete && sum.perfect,
    });
    const rank = saved && saved.best > 0 && className ? await classRank(mod.key, body.learnerId) : null;
    return NextResponse.json({ ok: true, score: sum.score, best: saved?.best ?? 0, rank }, { headers: noStore });
  } catch (error) {
    console.error("CN8 check save error", error);
    return NextResponse.json({ error: "Chưa lưu được. Đang thử lại…" }, { status: 500 });
  }
}
