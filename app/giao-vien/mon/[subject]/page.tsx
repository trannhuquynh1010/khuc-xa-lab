import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isTeacherAuthenticated } from "@/lib/auth";
import { cn6Lessons } from "@/lib/cn6-lessons";
import { listActivitySettings } from "@/lib/db";
import { lessons, SITE_ORIGIN, teacherLessonHref } from "@/lib/lessons";
import { taughtClasses } from "@/lib/student-types";
import { subjects } from "@/lib/subjects";
import CopyLink from "../../bai-hoc/CopyLink";
import "../../hoc-sinh/roster.css";
import "../../teacher-lessons.css";

export function generateStaticParams() {
  return subjects.map((subject) => ({ subject: subject.key }));
}

export async function generateMetadata({ params }: { params: Promise<{ subject: string }> }): Promise<Metadata> {
  const key = (await params).subject;
  return { title: `${subjects.find((item) => item.key === key)?.label ?? "Môn học"} | Giáo viên` };
}

export default async function SubjectPage({ params }: { params: Promise<{ subject: string }> }) {
  if (!(await isTeacherAuthenticated())) redirect("/giao-vien");
  const key = (await params).subject;
  const subject = subjects.find((item) => item.key === key);
  if (!subject) notFound();
  const list = lessons.filter((lesson) => lesson.subject === subject.key);
  const settings = subject.key === "ly9" ? await listActivitySettings().catch(() => []) : [];
  return (
    <main className="teacher-shell">
      <header className="teacher-header">
        <div className="teacher-header-copy"><p className="eyebrow">GIÁO VIÊN · {taughtClasses[subject.key].join(", ")}</p><h1>{subject.label}</h1></div>
        <div className="teacher-actions"><Link className="secondary-button" href="/giao-vien">← Các môn</Link><a className="secondary-button" href={subject.href} target="_blank" rel="noopener">Trang học sinh ↗</a></div>
      </header>
      <section className="rs-panel">
        <p>Bấm vào tên bài để xem chi tiết. <strong>Canvas</strong>: học sinh vào từ Canvas không cần đăng nhập, kết quả lưu ở Canvas. <strong>Chỉ dùng trên web</strong>: bài có nộp câu trả lời, học sinh đăng nhập trên web và kết quả lưu ở web.</p>
      </section>
      <section className="rs-panel">
        <div className="rs-table-wrap">
          <table className="rs-table">
            <thead><tr><th>Bài</th>{subject.key === "ly9" ? <th>Trạng thái</th> : null}<th>Link</th><th>Canvas</th></tr></thead>
            <tbody>
              {list.map((lesson) => {
                const open = settings.find((item) => `ly9-${item.key}` === lesson.key)?.isOpen;
                return (
                  <tr key={lesson.key}>
                    <td className="rs-title"><Link href={teacherLessonHref(lesson)}>{lesson.title}</Link><small>{lesson.note}</small></td>
                    {subject.key === "ly9" ? <td className={open ? "tl-open" : "tl-muted"}>{open ? "● Đang mở" : "○ Đang đóng"}</td> : null}
                    <td><CopyLink url={`${SITE_ORIGIN}${lesson.path}`} /></td>
                    <td>{lesson.canvas ? <a href={`/api/scorm?lesson=${lesson.key}`} download>Tải gói SCORM</a> : <span className="tl-muted">Chỉ dùng trên web</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {subject.key === "cn6" ? cn6Lessons.filter((lesson) => lesson.teacherTool).map((tool) => <p key={tool.slug}>Công cụ của cô: <a href={`/cong-nghe-6/${tool.slug}.html`} target="_blank" rel="noopener">{tool.title}</a>. {tool.text}</p>) : null}
      </section>
    </main>
  );
}
