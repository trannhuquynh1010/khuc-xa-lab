"use client";

import type { ReactNode } from "react";
import LessonActive from "./LessonActive";
import useLessonStatus from "./useLessonStatus";

/** Shows a Công nghệ lesson only while the teacher has it open (teachers always see it). */
export default function LessonGuard({ lessonKey, active = true, children }: { lessonKey: string; active?: boolean; children: ReactNode }) {
  const { status, failed } = useLessonStatus();
  if (!status) {
    return <div className="waiting-card"><span className="loading-dot" /><div><h2>{failed ? "Mất kết nối" : "Đang mở bài"}</h2><p>{failed ? "Đang thử kết nối lại…" : "Chỉ mất một chút thời gian."}</p></div></div>;
  }
  const open = status.open.has(lessonKey);
  if (!open && !status.teacher) {
    return <div className="waiting-card"><span className="lock-symbol">⌁</span><div><h2>Cô chưa mở bài này</h2><p>Em giữ nguyên trang, bài sẽ tự hiện khi cô mở.</p></div></div>;
  }
  return (
    <>
      {!open ? <p className="lg-closed">Bài đang đóng: học sinh chưa thấy bài này. Cô mở bài ở trang giáo viên.</p> : null}
      {active ? <LessonActive /> : null}
      {children}
    </>
  );
}
