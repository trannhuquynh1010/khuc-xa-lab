import type { Metadata } from "next";
import Link from "next/link";
import StudentGate from "@/app/StudentGate";
import { cn6Lessons, cn6Topics } from "@/lib/cn6-lessons";
import "../cong-nghe-8/projection.css";
import "./cn6.css";

export const metadata: Metadata = {
  title: "Công nghệ 6 | Lawrence S. Ting School",
  description: "Mô phỏng và trò chơi kéo thả Công nghệ 6: nhà ở, đồ dùng điện, trang phục.",
};

export default function Cn6Home() {
  return (
    <main className="page-shell pj-page">
      <StudentGate subject="cn6">
        <header className="pj-hero cn6-hero">
          <p className="eyebrow">CÔNG NGHỆ 6</p>
          <h1>Mô phỏng và trò chơi</h1>
          <p>Chọn bài mà thầy cô yêu cầu trong tiết học hôm nay.</p>
        </header>
        {cn6Topics.map((topic) => (
          <section key={topic.key} className="cn6-topic" aria-labelledby={`cn6-${topic.key}`}>
            <h2 id={`cn6-${topic.key}`}>{topic.title}</h2>
            <div className="pj-lessons">
              {cn6Lessons.filter((lesson) => lesson.topic === topic.key && !lesson.teacherTool).map((lesson) => (
                <Link key={lesson.slug} href={`/cong-nghe-6/${lesson.slug}`} className="lesson-card">
                  <span className="lesson-card-symbol" aria-hidden="true">{lesson.symbol}</span>
                  <span className="lesson-card-copy"><strong>{lesson.title}</strong><small>{lesson.week}. {lesson.text}</small></span>
                  <span className="lesson-card-go" aria-hidden="true">Vào bài →</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </StudentGate>
    </main>
  );
}
