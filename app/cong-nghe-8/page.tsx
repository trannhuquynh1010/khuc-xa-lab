import type { Metadata } from "next";
import OpenLessonList from "@/app/OpenLessonList";
import StudentGate from "@/app/StudentGate";
import { checkModules } from "@/lib/cn8-modules";
import "./projection.css";

export const metadata: Metadata = {
  title: "Công nghệ 8 · Vẽ kĩ thuật",
  description: "Học liệu tương tác chương Vẽ kĩ thuật – Công nghệ 8.",
};

// Each quick check is its own lesson, opened and closed separately.
// Kiểm tra nhanh 1 (khổ giấy, nét vẽ) học trước, rồi mới đến mô phỏng hình chiếu.
const checkCards = checkModules.map((mod) => ({
  key: `cn8-${mod.key}`,
  href: `/cong-nghe-8/kiem-tra-nhanh/${mod.key}`,
  symbol: String(mod.order),
  title: `Kiểm tra nhanh ${mod.order}: ${mod.title}`,
  text: `Làm trước ${mod.practice}. ${mod.slots.length} câu, khoảng ${mod.minutes} phút, mỗi lần một đề khác. Đúng hết được điểm cộng.`,
}));
const cards = [
  checkCards[0],
  { key: "cn8-hinh-chieu", href: "/cong-nghe-8/hinh-chieu", symbol: "◳", title: "Hình chiếu vuông góc 3D", text: "Xoay vật thể, chiếu lên 3 mặt phẳng, mở ra thành bản vẽ. Có chế độ nhìn xuyên để thấy cạnh khuất." },
  ...checkCards.slice(1),
];

export default function TechnologyHome() {
  return (
    <main className="page-shell pj-page">
      <StudentGate subject="cn8">
        <header className="pj-hero">
          <p className="eyebrow">CÔNG NGHỆ 8</p>
          <h1>Chương I. Vẽ kĩ thuật</h1>
          <p>Chọn bài mà thầy cô yêu cầu trong tiết học hôm nay.</p>
        </header>
        <OpenLessonList cards={cards} />
      </StudentGate>
    </main>
  );
}
