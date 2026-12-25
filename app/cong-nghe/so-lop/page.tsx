import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isTeacherAuthenticated } from "@/lib/auth";
import { CB_SUBJECTS, isCbClass } from "@/lib/cn-classbook";
import ClassBook from "./ClassBook";
import "../../cong-nghe-8/projection.css";
import "../../cong-nghe-8/checks.css";
import "./classbook.css";

export const metadata: Metadata = { title: "Sổ lớp · Công nghệ 6 & 8 | Giáo viên", robots: { index: false } };

export default async function ClassBookPage({ searchParams }: { searchParams: Promise<{ lop?: string; mon?: string }> }) {
  if (!(await isTeacherAuthenticated())) redirect("/giao-vien");
  const params = await searchParams;
  const initialClass = isCbClass(params.lop) ? params.lop : CB_SUBJECTS.find((s) => s.key === params.mon)?.classes[0];
  return (
    <main className="page-shell pj-page cb-page">
      <header className="pj-hero cb-hero">
        <Link href="/giao-vien" className="pj-back">← Các môn</Link>
        <p className="eyebrow">GIÁO VIÊN · CÔNG NGHỆ 6 & 8 · HỌC KÌ II</p>
        <h1>Sổ lớp: điểm danh và điểm tích cực</h1>
        <p>Mỗi tuần một tiết, tuần 23 → 43 (nghỉ Tết tuần 27–28). 10 điểm tích cực = 1 điểm chính thức; cô tự nhập số điểm em đem đổi (không cần đủ 10). Bài Kiểm tra nhanh: top 10 lớp tự được +1.</p>
      </header>
      <ClassBook initialClass={initialClass} />
    </main>
  );
}
