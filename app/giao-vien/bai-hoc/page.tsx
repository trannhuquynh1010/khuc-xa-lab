import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isTeacherAuthenticated } from "@/lib/auth";
import { cn6Lessons } from "@/lib/cn6-lessons";
import { lessons, SITE_ORIGIN } from "@/lib/lessons";
import { subjects } from "@/lib/subjects";
import CopyLink from "./CopyLink";
import "../hoc-sinh/roster.css";

export const metadata: Metadata = { title: "Bài học & SCORM | Giáo viên" };

export default async function LessonsPage() {
  if (!(await isTeacherAuthenticated())) redirect("/giao-vien");
  return (
    <main className="teacher-shell">
      <header className="teacher-header">
        <div className="teacher-header-copy"><p className="eyebrow">GIÁO VIÊN</p><h1>Bài học &amp; SCORM</h1></div>
        <div className="teacher-actions"><Link className="secondary-button" href="/giao-vien">← Bảng điều khiển</Link><Link className="secondary-button" href="/giao-vien/hoc-sinh">Học sinh</Link></div>
      </header>
      <section className="rs-panel">
        <p><strong>Hai cách giao cùng một bài:</strong> gửi link để học sinh vào thẳng, hoặc tải gói SCORM rồi đưa lên Canvas. Sửa bài trên web thì gói đã đưa lên Canvas tự đổi theo.</p>
        <p>Bài có chấm điểm gửi điểm về Canvas. Các bài còn lại báo hoàn thành sau khi học sinh mở bài 1 phút. Bài Vật lí 9 chỉ hiện khi cô đã mở ở bảng điều khiển.</p>
      </section>
      {subjects.map((subject) => (
        <section key={subject.key} className="rs-panel">
          <h2>{subject.label}</h2>
          <div className="rs-table-wrap">
            <table className="rs-table">
              <thead><tr><th>Bài</th><th>Canvas nhận</th><th>Link</th><th>SCORM</th></tr></thead>
              <tbody>
                {lessons.filter((lesson) => lesson.subject === subject.key).map((lesson) => (
                  <tr key={lesson.key}>
                    <td className="rs-title"><a href={lesson.path} target="_blank" rel="noopener">{lesson.title}</a><small>{lesson.note}</small></td>
                    <td>{lesson.scored ? "Điểm" : "Hoàn thành"}</td>
                    <td><CopyLink url={`${SITE_ORIGIN}${lesson.path}`} /></td>
                    <td><a href={`/api/scorm?lesson=${lesson.key}`} download>Tải gói</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {subject.key === "cn6" ? cn6Lessons.filter((lesson) => lesson.teacherTool).map((tool) => <p key={tool.slug}>Công cụ của cô: <a href={`/cong-nghe-6/${tool.slug}.html`} target="_blank" rel="noopener">{tool.title}</a>. {tool.text}</p>) : null}
          {subject.key === "cn8" ? <p><Link href="/cong-nghe-8/giao-vien">Xem kết quả Kiểm tra nhanh</Link></p> : null}
        </section>
      ))}
    </main>
  );
}
