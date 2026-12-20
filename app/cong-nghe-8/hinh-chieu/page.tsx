import type { Metadata } from "next";
import Link from "next/link";
import StudentGate from "@/app/StudentGate";
import LessonGuard from "@/app/LessonGuard";
import ProjectionExplorer from "../ProjectionExplorer";
import "../projection.css";

export const metadata: Metadata = {
  title: "Hình chiếu vuông góc 3D | Công nghệ 8",
  description: "Mô phỏng 3D: xoay vật thể, chiếu lên ba mặt phẳng hình chiếu và mở ra thành bản vẽ ba hình chiếu.",
};

export default function ProjectionPage() {
  return (
    <main className="page-shell pj-page">
      <StudentGate subject="cn8">
      <header className="pj-hero">
        <Link href="/cong-nghe-8" className="pj-back">← Công nghệ 8</Link>
        <p className="eyebrow">CÔNG NGHỆ 8 · CHƯƠNG I. VẼ KĨ THUẬT · BÀI 2</p>
        <h1>Hình chiếu vuông góc 3D</h1>
        <p>Xoay vật thể, chiếu lên ba mặt phẳng hình chiếu rồi mở ra thành bản vẽ ba hình chiếu (phương pháp chiếu góc thứ nhất).</p>
      </header>
      <LessonGuard lessonKey="cn8-hinh-chieu"><ProjectionExplorer /></LessonGuard>
      </StudentGate>
    </main>
  );
}
