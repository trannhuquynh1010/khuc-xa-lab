import { NextResponse } from "next/server";
import { isClassName, isStudentNumber } from "@/lib/classes";
import { getOhmRaceReveal, getOhmRaceSnapshot } from "@/lib/db";
import { getCurrentSchoolYear, isSchoolYear } from "@/lib/school-years";
import { refuseOtherStudent } from "@/lib/student-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const className = searchParams.get("className");
    const requestedYear = searchParams.get("schoolYear");
    const schoolYear = requestedYear && isSchoolYear(requestedYear) ? requestedYear : getCurrentSchoolYear();
    if (!isClassName(className)) {
      return NextResponse.json({ error: "Lớp chưa hợp lệ." }, { status: 400 });
    }
    // Kết quả cá nhân cho học sinh (chỉ có chi tiết đúng/sai sau khi giáo viên công bố).
    const rawStudentNumber = searchParams.get("studentNumber");
    if (rawStudentNumber !== null) {
      const studentNumber = Number(rawStudentNumber);
      if (!isStudentNumber(studentNumber)) return NextResponse.json({ error: "STT chưa hợp lệ." }, { status: 400 });
      const refusal = await refuseOtherStudent(request, { className, studentNumber });
      if (refusal) return refusal;
      return NextResponse.json(await getOhmRaceReveal(schoolYear, className, studentNumber), { headers: { "Cache-Control": "no-store, max-age=0" } });
    }
    const snapshot = await getOhmRaceSnapshot(schoolYear, className);
    return NextResponse.json(snapshot, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Ohm race snapshot error", error);
    return NextResponse.json({ error: "Chưa thể tải đường đua." }, { status: 500 });
  }
}
