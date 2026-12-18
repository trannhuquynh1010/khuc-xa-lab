import type { Metadata } from "next";
import Link from "next/link";
import StudentGate from "@/app/StudentGate";
import { checkModules } from "@/lib/cn8-modules";
import "../projection.css";
import "../checks.css";

export const metadata: Metadata = {
  title: "Kiểm tra nhanh trước thực hành | Công nghệ 8",
  description: "Câu hỏi ngắn, vẽ nhanh trên lưới để kiểm tra hiểu bài trước mỗi bài thực hành Vẽ kĩ thuật.",
};

export default function CheckList() {
  return (
    <main className="page-shell pj-page">
      <StudentGate subject="cn8">
      <header className="pj-hero ck-hero">
        <Link href="/cong-nghe-8" className="pj-back">← Công nghệ 8</Link>
        <p className="eyebrow">CÔNG NGHỆ 8 · VẼ KĨ THUẬT</p>
        <h1>Kiểm tra nhanh trước thực hành</h1>
        <p>Mỗi module khoảng 10–15 phút, làm trước bài thực hành. Đúng hết sẽ được điểm cộng.</p>
      </header>
      <div className="ck-modules">
        {checkModules.map((m) => (
          <Link key={m.key} href={`/cong-nghe-8/kiem-tra-nhanh/${m.key}`} className="ck-module-card">
            <span className="ck-module-no">{m.order}</span>
            <span className="ck-module-copy">
              <small>{m.practice}</small>
              <strong>{m.title}</strong>
              <em>{m.slots.length} câu · mỗi lần một đề khác · khoảng {m.minutes} phút</em>
            </span>
            <span className="ck-module-go" aria-hidden="true">Làm bài →</span>
          </Link>
        ))}
      </div>
      </StudentGate>
    </main>
  );
}
