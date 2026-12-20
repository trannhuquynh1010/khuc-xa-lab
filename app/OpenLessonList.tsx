"use client";

import Link from "next/link";
import useLessonStatus from "./useLessonStatus";

export type LessonCard = { key: string; href: string; symbol: string; title: string; text: string; group?: string };

/** The lesson cards a student may open right now, grouped when groups are given. */
export default function OpenLessonList({ cards, groups }: { cards: LessonCard[]; groups?: { key: string; title: string }[] }) {
  const { status, failed } = useLessonStatus();
  if (!status) return <div className="waiting-card"><span className="loading-dot" /><div><h2>{failed ? "Mất kết nối" : "Đang tải bài học"}</h2></div></div>;
  const visible = cards.filter((card) => status.open.has(card.key) || status.teacher);
  if (!visible.length) return <div className="waiting-card"><span className="lock-symbol">⌁</span><div><h2>Cô chưa mở bài nào</h2><p>Trang này tự cập nhật khi cô mở bài.</p></div></div>;
  const render = (list: LessonCard[]) => (
    <div className="pj-lessons">
      {list.map((card) => (
        <Link key={card.key} href={card.href} className="lesson-card">
          <span className="lesson-card-symbol" aria-hidden="true">{card.symbol}</span>
          <span className="lesson-card-copy"><strong>{card.title}</strong><small>{!status.open.has(card.key) ? "Đang đóng (chỉ cô thấy). " : ""}{card.text}</small></span>
          <span className="lesson-card-go" aria-hidden="true">Vào bài →</span>
        </Link>
      ))}
    </div>
  );
  if (!groups) return render(visible);
  return (
    <>
      {groups.map((group) => {
        const list = visible.filter((card) => card.group === group.key);
        return list.length ? <section key={group.key} className="cn6-topic" aria-label={group.title}><h2>{group.title}</h2>{render(list)}</section> : null;
      })}
    </>
  );
}
