import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import LessonGuard from "@/app/LessonGuard";
import StudentGate from "@/app/StudentGate";
import { cn6Lessons, getCn6Lesson } from "@/lib/cn6-lessons";
import "../../cong-nghe-8/projection.css";
import "../cn6.css";

export function generateStaticParams() {
  return cn6Lessons.map((lesson) => ({ lesson: lesson.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ lesson: string }> }): Promise<Metadata> {
  const lesson = getCn6Lesson((await params).lesson);
  return { title: lesson ? `${lesson.title} | Công nghệ 6` : "Công nghệ 6" };
}

export default async function Cn6LessonPage({ params }: { params: Promise<{ lesson: string }> }) {
  const lesson = getCn6Lesson((await params).lesson);
  if (!lesson) notFound();
  return (
    <main className="page-shell pj-page">
      <StudentGate subject="cn6">
        <Link href="/cong-nghe-6" className="pj-back">← Các bài Công nghệ 6</Link>
        <LessonGuard lessonKey={`cn6-${lesson.slug}`}>
          <iframe className="cn6-frame" src={`/cong-nghe-6/${lesson.slug}.html`} title={lesson.title} allow="fullscreen" />
        </LessonGuard>
      </StudentGate>
    </main>
  );
}
