import { NextResponse } from "next/server";
import { isCn6Challenge } from "@/lib/cn6-challenges";
import { getMine, saveRun } from "@/lib/cn6-challenge-db";
import { getCurrentSchoolYear } from "@/lib/school-years";
import { getSignedInStudent } from "@/lib/student-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store, max-age=0" };
const needLogin = () => NextResponse.json({ error: "Em chưa đăng nhập.", needsLogin: true }, { status: 401, headers: noStore });

/** Kết quả của em đang đăng nhập và điểm cô đã cộng (nếu có). */
export async function GET(request: Request) {
  const challenge = new URL(request.url).searchParams.get("challenge");
  if (!isCn6Challenge(challenge)) return NextResponse.json({ error: "Không có thử thách này." }, { status: 400 });
  try {
    const student = await getSignedInStudent(request);
    if (!student) return needLogin();
    return NextResponse.json(await getMine(getCurrentSchoolYear(), challenge, student.code), { headers: noStore });
  } catch (error) {
    console.error("CN6 challenge load error", error);
    return NextResponse.json({ error: "Chưa tải được." }, { status: 500 });
  }
}

/** { challenge, run, done, misses }: tiến độ của một lượt làm. */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const challenge = body?.challenge;
    const run = body?.run, done = Number(body?.done), misses = Number(body?.misses);
    if (!isCn6Challenge(challenge) || typeof run !== "string" || !/^[a-z0-9]{6,24}$/.test(run)
      || !Number.isInteger(done) || done < 0 || done > 20 || !Number.isInteger(misses) || misses < 0 || misses > 9999) {
      return NextResponse.json({ error: "Dữ liệu chưa hợp lệ." }, { status: 400 });
    }
    const student = await getSignedInStudent(request);
    if (!student) return needLogin();
    return NextResponse.json(await saveRun(getCurrentSchoolYear(), challenge, student, run, done, misses), { headers: noStore });
  } catch (error) {
    console.error("CN6 challenge save error", error);
    return NextResponse.json({ error: "Chưa lưu được." }, { status: 500 });
  }
}
