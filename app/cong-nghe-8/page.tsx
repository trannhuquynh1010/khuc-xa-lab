import type { Metadata } from "next";
import Link from "next/link";
import StudentGate from "@/app/StudentGate";
import "./projection.css";

export const metadata: Metadata = {
  title: "Công nghệ 8 · Vẽ kĩ thuật",
  description: "Học liệu tương tác chương Vẽ kĩ thuật – Công nghệ 8.",
};

const lessons = [
  { href: "/cong-nghe-8/hinh-chieu", symbol: "◳", title: "Hình chiếu vuông góc 3D", text: "Xoay vật thể, chiếu lên 3 mặt phẳng, mở ra thành bản vẽ. Có chế độ nhìn xuyên để thấy cạnh khuất." },
  { href: "/cong-nghe-8/kiem-tra-nhanh", symbol: "✓", title: "Kiểm tra nhanh trước thực hành", text: "5 module tương tác, mỗi lần làm một đề khác: bấm vào hình, kéo thước, xếp thẻ, vẽ trên lưới. Đúng hết được điểm cộng." },
];

export default function TechnologyHome() {
  return (
    <main className="page-shell pj-page">
      <StudentGate subject="cn8">
      <header className="pj-hero">
        <p className="eyebrow">CÔNG NGHỆ 8</p>
        <h1>Chương I. Vẽ kĩ thuật</h1>
        <p>Chọn bài học mà thầy cô yêu cầu trong tiết học hôm nay.</p>
      </header>
      <div className="pj-lessons">
        {lessons.map((l) => (
          <Link key={l.href} href={l.href} className="lesson-card">
            <span className="lesson-card-symbol" aria-hidden="true">{l.symbol}</span>
            <span className="lesson-card-copy"><strong>{l.title}</strong><small>{l.text}</small></span>
            <span className="lesson-card-go" aria-hidden="true">Vào bài →</span>
          </Link>
        ))}
      </div>
      </StudentGate>
    </main>
  );
}
