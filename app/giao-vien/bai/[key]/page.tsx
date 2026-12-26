import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getLesson, lessons, SITE_ORIGIN, teacherLessonHref } from "@/lib/lessons";
import { subjects } from "@/lib/subjects";
import CheckDashboard from "@/app/cong-nghe-8/giao-vien/CheckDashboard";
import Cn6ChallengeDashboard from "../../Cn6ChallengeDashboard";
import { isCn6Challenge } from "@/lib/cn6-challenges";
import CopyLink from "../../bai-hoc/CopyLink";
import LessonToggle from "../../LessonToggle";
import { isLessonOpen } from "@/lib/lesson-settings";
import "../../hoc-sinh/roster.css";
import "../../teacher-lessons.css";
import "@/app/cong-nghe-8/projection.css";
import "@/app/cong-nghe-8/checks.css";

export function generateStaticParams() {
  return lessons.filter((lesson) => lesson.subject !== "ly9").map((lesson) => ({ key: lesson.key }));
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  return { title: `${getLesson((await params).key)?.title ?? "Bài học"} | Giáo viên` };
}

export default async function LessonDetail({ params }: { params: Promise<{ key: string }> }) {
  if (!(await isTeacherAuthenticated())) redirect("/giao-vien");
  const lesson = getLesson((await params).key);
  if (!lesson) notFound();
  if (lesson.subject === "ly9") redirect(teacherLessonHref(lesson));
  const subject = subjects.find((item) => item.key === lesson.subject)!;
  const open = await isLessonOpen(lesson.key, true);
  const checkModule = lesson.key.startsWith("cn8-") && lesson.scored ? lesson.key.slice(4) : null;
  const challenge = lesson.key.startsWith("cn6-") ? lesson.key.slice(4) : null;
  return (
    <main className="teacher-shell">
      <nav className="tl-crumbs" aria-label="Đường dẫn"><Link href="/giao-vien">Bảng điều khiển</Link><span aria-hidden="true">›</span><Link href={`/giao-vien/mon/${subject.key}`}>{subject.label}</Link><span aria-hidden="true">›</span><strong>{lesson.title}</strong></nav>
      <header className="teacher-header">
        <div className="teacher-header-copy"><p className="eyebrow">{subject.label.toUpperCase()} · {lesson.note.toUpperCase()}</p><h1>{lesson.title}</h1></div>
        <div className="teacher-actions"><span className={`status-badge ${open ? "open" : "closed"}`}>{open ? "● Đang mở" : "○ Đang đóng"}</span><LessonToggle keys={[lesson.key]} open={open} /><a className="secondary-button" href={lesson.path} target="_blank" rel="noopener">Mở như học sinh ↗</a></div>
      </header>
      <section className="tl-share">
        <span>Học sinh vào bài: <CopyLink url={`${SITE_ORIGIN}${lesson.path}`} /></span>
        <a href={`/api/scorm?lesson=${lesson.key}`} download>Tải gói SCORM cho Canvas</a>
        <span className="tl-muted">{lesson.scored ? "Trong Canvas: điểm cao nhất và đạt/chưa đạt lưu ở Canvas." : "Trong Canvas: báo hoàn thành sau 1 phút mở bài."}</span>
      </section>
      {checkModule ? (
        <>
          <p className="tl-muted tl-note">Bảng dưới là kết quả học sinh làm khi đăng nhập trên web. Kết quả làm trong Canvas xem ở sổ điểm Canvas.</p>
          <CheckDashboard initialModule={checkModule} />
        </>
      ) : isCn6Challenge(challenge) ? (
        <>
          <p className="tl-muted tl-note">Kết quả của học sinh đăng nhập trên web, cập nhật mỗi 5 giây. Cô xem rồi bấm cộng điểm cho những em làm tốt.</p>
          <Cn6ChallengeDashboard challenge={challenge} />
        </>
      ) : (
        <iframe className="tl-preview" src={lesson.path} title={`Xem trước: ${lesson.title}`} />
      )}
    </main>
  );
}
