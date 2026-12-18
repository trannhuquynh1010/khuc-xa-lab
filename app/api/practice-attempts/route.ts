import { NextResponse } from "next/server";
import { groupNames, isClassName, isRefractionQuizClassName, isStudentNumber } from "@/lib/classes";
import { createRefractionQuizSubmission, DuplicateRefractionQuizSubmissionError, getPracticeAttemptStatus, getRefractionQuizSubmissionStatus, listActivitySettings, savePracticeDraft, submitPracticeAttempt } from "@/lib/db";
import { scorePracticeAttempt } from "@/lib/practice-attempt-score";
import { getPracticeDefinition, isPracticeKey, type PracticeKey } from "@/lib/practice-attempt-types";
import { isRefractionQuizAnswers, scoreRefractionQuiz } from "@/lib/refraction-quiz-score";
import { refuseOtherStudent } from "@/lib/student-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAllowedClass(practiceKey: PracticeKey, className: unknown): className is string {
  return practiceKey === "refraction-application" ? isRefractionQuizClassName(className) : isClassName(className);
}

async function isPracticeOpen(practiceKey: PracticeKey) {
  const setting = (await listActivitySettings()).find((item) => item.key === getPracticeDefinition(practiceKey).activityKey);
  if (!setting?.isOpen) return false;
  if (practiceKey === "refraction-application") return setting.applicationOpen;
  if (practiceKey === "current-voltage-practice") return setting.iuPracticeOpen;
  if (practiceKey === "ohm-law-practice") return setting.ohmLawPracticeOpen;
  if (practiceKey === "ohm-race") return setting.ohmRaceOpen;
  if (practiceKey === "optics-quest") return setting.isOpen;
  if (practiceKey === "optics-review") return setting.isOpen;
  if (practiceKey === "hk1-review") return setting.isOpen;
  return setting.resistanceFactorsPracticeOpen;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const practiceKey = searchParams.get("practiceKey");
    const className = searchParams.get("className");
    const studentNumber = Number(searchParams.get("studentNumber"));
    if (!isPracticeKey(practiceKey) || !isAllowedClass(practiceKey, className) || !isStudentNumber(studentNumber)) {
      return NextResponse.json({ error: "Thông tin bài làm chưa hợp lệ." }, { status: 400 });
    }
    const refusal = await refuseOtherStudent(request, { className, studentNumber });
    if (refusal) return refusal;
    const status = await getPracticeAttemptStatus(practiceKey, className, studentNumber);
    if (status.submitted) {
      return NextResponse.json(status, { headers: { "Cache-Control": "no-store, max-age=0" } });
    }
    if (practiceKey === "refraction-application") {
      const existingQuiz = await getRefractionQuizSubmissionStatus(className, studentNumber);
      if (existingQuiz.submitted) {
        return NextResponse.json({ ...existingQuiz, forced: false, completedCount: 16, totalItems: 16, completionState: "complete" }, { headers: { "Cache-Control": "no-store, max-age=0" } });
      }
    }
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Practice attempt status error", error);
    return NextResponse.json({ error: "Chưa thể kiểm tra trạng thái bài làm." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (body.website) return NextResponse.json({ ok: true });
    if (!isPracticeKey(body.practiceKey) || !isAllowedClass(body.practiceKey, body.className) || !isStudentNumber(body.studentNumber)) {
      return NextResponse.json({ error: "Hãy chọn đúng lớp và STT." }, { status: 400 });
    }
    const refusal = await refuseOtherStudent(request, { className: body.className, studentNumber: body.studentNumber });
    if (refusal) return refusal;
    if (body.mode !== "draft" && body.mode !== "submit") {
      return NextResponse.json({ error: "Thao tác không hợp lệ." }, { status: 400 });
    }
    if (!body.answers || typeof body.answers !== "object" || JSON.stringify(body.answers).length > 100_000) {
      return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
    }
    if (!(await isPracticeOpen(body.practiceKey))) {
      return NextResponse.json({ error: "Giáo viên đang đóng bài này." }, { status: 403 });
    }
    if (body.practiceKey === "ohm-race") {
      const raceSetting = (await listActivitySettings()).find((item) => item.key === "ohm");
      if (Number(body.answers.round) !== raceSetting?.ohmRaceRound) {
        return NextResponse.json({ error: "Cuộc đua đã chuyển sang vòng mới. Hãy tải lại trang." }, { status: 409 });
      }
      if (typeof body.answers.groupName !== "string" || !groupNames.includes(body.answers.groupName)) {
        return NextResponse.json({ error: "Hãy chọn nhóm trước khi chơi." }, { status: 400 });
      }
      if (raceSetting?.ohmRaceEndedAt) {
        return NextResponse.json({ error: "Cuộc đua đã kết thúc và công bố kết quả." }, { status: 403 });
      }
      if (body.mode === "submit" && !raceSetting?.ohmRaceRunning) {
        return NextResponse.json({ error: "Cuộc đua đang tạm dừng." }, { status: 403 });
      }
    }
    if (body.practiceKey === "optics-quest") {
      const gameSetting = (await listActivitySettings()).find((item) => item.key === "optics-game");
      if (Number(body.answers.round) !== gameSetting?.opticsGameRound) {
        return NextResponse.json({ error: "Trò chơi đã chuyển sang vòng mới. Hãy tải lại trang." }, { status: 409 });
      }
      if (typeof body.answers.groupName !== "string" || !groupNames.includes(body.answers.groupName)) {
        return NextResponse.json({ error: "Hãy chọn nhóm trước khi chơi." }, { status: 400 });
      }
      if (gameSetting?.opticsGameEndedAt) {
        return NextResponse.json({ error: "Trò chơi đã kết thúc và công bố kết quả." }, { status: 403 });
      }
      if (body.mode === "submit" && !gameSetting?.opticsGameRunning) {
        return NextResponse.json({ error: "Trò chơi đang tạm dừng." }, { status: 403 });
      }
    }
    const evaluation = scorePracticeAttempt(body.practiceKey, body.answers);
    // Photon Quest và Đường đua Điện học cho phép nộp sớm với số câu bất kỳ (câu bỏ trống tính sai khi chấm).
    if (body.mode === "submit" && body.practiceKey !== "optics-quest" && body.practiceKey !== "ohm-race" && evaluation.completedCount < evaluation.totalItems) {
      return NextResponse.json({ error: `Còn ${evaluation.totalItems - evaluation.completedCount} ý chưa hoàn thành.` }, { status: 400 });
    }
    const input = { practiceKey: body.practiceKey, className: body.className, studentNumber: body.studentNumber, answers: body.answers };
    if (body.mode === "submit" && body.practiceKey === "refraction-application") {
      if (!isRefractionQuizAnswers(body.answers)) {
        return NextResponse.json({ error: "Hãy hoàn thành tất cả câu hỏi trước khi nộp bài." }, { status: 400 });
      }
      await createRefractionQuizSubmission({
        className: body.className,
        studentNumber: body.studentNumber,
        answers: body.answers,
        evaluation: scoreRefractionQuiz(body.answers),
      });
    }
    const status = body.mode === "submit" ? await submitPracticeAttempt(input) : await savePracticeDraft(input);
    return NextResponse.json({ ok: true, ...status }, { status: body.mode === "submit" ? 201 : 200 });
  } catch (error) {
    if (error instanceof DuplicateRefractionQuizSubmissionError) {
      return NextResponse.json({ error: "Lớp và STT này đã nộp bài. Mỗi học sinh chỉ được nộp một lần." }, { status: 409 });
    }
    console.error("Practice attempt save error", error);
    return NextResponse.json({ error: "Chưa thể lưu bài. Hãy thử lại." }, { status: 500 });
  }
}
