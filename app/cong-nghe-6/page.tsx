import type { Metadata } from "next";
import OpenLessonList from "@/app/OpenLessonList";
import StudentGate from "@/app/StudentGate";
import { cn6Lessons, cn6Topics } from "@/lib/cn6-lessons";
import "../cong-nghe-8/projection.css";
import "./cn6.css";

export const metadata: Metadata = {
  title: "Công nghệ 6 | Lawrence S. Ting School",
  description: "Mô phỏng và trò chơi kéo thả Công nghệ 6: nhà ở, đồ dùng điện, trang phục.",
};

const cards = cn6Lessons.filter((lesson) => !lesson.teacherTool).map((lesson) => ({
  key: `cn6-${lesson.slug}`, href: `/cong-nghe-6/${lesson.slug}`, symbol: lesson.symbol, title: lesson.title, text: `${lesson.week}. ${lesson.text}`, group: lesson.topic,
}));

export default function Cn6Home() {
  return (
    <main className="page-shell pj-page">
      <StudentGate subject="cn6">
        <header className="pj-hero cn6-hero">
          <p className="eyebrow">CÔNG NGHỆ 6</p>
          <h1>Mô phỏng và trò chơi</h1>
          <p>Chọn bài mà thầy cô yêu cầu trong tiết học hôm nay.</p>
        </header>
        <OpenLessonList cards={cards} groups={cn6Topics.map((topic) => ({ key: topic.key, title: topic.title }))} />
      </StudentGate>
    </main>
  );
}
