"use client";

import { useState } from "react";
import { QTYPE_LABEL, buildPaper, fullCreditTries, itemPoints, type CheckModule, type ItemRecord } from "@/lib/cn8-checks";
import CheckFigure from "./CheckFigure";
import { AnswerInput } from "./CheckRunner";

const noop = () => {};

/**
 * Giáo viên xem lại một câu đúng như học sinh thấy: đề của em đó (theo seed),
 * bài làm lần đầu / lần cuối đặt cạnh đáp án. Không có rec thì chỉ hiện đề và đáp án.
 */
export default function QuestionReview({ mod, seed, slotId, rec }: { mod: CheckModule; seed: number; slotId: string; rec?: ItemRecord }) {
  const paper = buildPaper(mod, seed);
  const index = paper.findIndex((q) => q.id === slotId);
  const q = paper[index];
  const hasFirst = rec?.firstAns !== undefined;
  const hasLast = rec?.ans !== undefined;
  const [view, setView] = useState<"first" | "last" | "key">(hasLast && rec && rec.tries > 1 ? "first" : hasLast ? "last" : "key");
  if (!q) return <p className="ck-muted">Không tìm thấy câu này trong đề.</p>;

  const value = view === "first" ? rec?.firstAns : view === "last" ? rec?.ans : undefined;
  const p = rec ? itemPoints(q.type, rec) : 0;
  const status = !rec ? "" : p === 1 ? (rec.tries <= 1 ? "Đúng ngay lần đầu" : `Đúng (trong ${fullCreditTries(q.type)} lần kiểm tra)`) : rec.ok ? `Sửa rồi mới đúng (lần ${rec.tries}) – ½ điểm` : rec.revealed ? `Sai ${rec.tries} lần, đã xem đáp án` : `Đang làm (đã thử ${rec.tries} lần)`;
  const tone = !rec ? "" : p === 1 ? "ok" : rec.ok ? "retry" : "bad";

  return (
    <section className="ck-q ckr">
      <header className="ck-q-head">
        <small>CÂU {index + 1}/{paper.length} · {QTYPE_LABEL[q.type].toUpperCase()} · {q.skill.toUpperCase()}</small>
        <h2>{q.prompt}</h2>
      </header>
      {rec ? (
        <div className={`ckr-status ${tone}`}>
          <strong>{status}</strong>
          {rec.first ? <span>Lần đầu em trả lời: <em>{rec.first}</em></span> : null}
        </div>
      ) : null}
      <div className="ckd-modules ckr-tabs" role="tablist" aria-label="Xem">
        {hasFirst && rec && rec.tries > 1 ? <button type="button" role="tab" aria-selected={view === "first"} className={`ckd-tab ${view === "first" ? "on" : ""}`} onClick={() => setView("first")}>Bài làm lần đầu</button> : null}
        {hasLast ? <button type="button" role="tab" aria-selected={view === "last"} className={`ckd-tab ${view === "last" ? "on" : ""}`} onClick={() => setView("last")}>{rec && rec.tries > 1 ? "Bài làm lần cuối" : "Bài làm của em"}</button> : null}
        <button type="button" role="tab" aria-selected={view === "key"} className={`ckd-tab ${view === "key" ? "on" : ""}`} onClick={() => setView("key")}>Đáp án</button>
      </div>
      {rec && !hasLast ? <p className="ck-muted">Bài này em làm trước khi web lưu bài làm chi tiết, nên chỉ xem được đề và đáp án.</p> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {q.img ? <img className="ck-img" src={q.img.src} alt={q.img.alt} style={{ maxWidth: q.img.maxW ?? 420 }} /> : null}
      {q.fig && !(q.type === "place" && q.board) ? <CheckFigure fig={q.fig} label="Hình của câu hỏi" /> : null}
      {/* key: đổi chế độ xem thì dựng lại ô nhập để hiện đúng bài làm */}
      <AnswerInput key={view} q={q} value={value} onChange={noop} disabled reveal />
      <div className="ck-fb shown"><strong>Đáp án:</strong> {q.explain}</div>
      {view !== "key" ? <p className="ck-muted ckr-key">Màu xanh là đáp án đúng; phần em chọn/vẽ hiện cùng lúc để đối chiếu.</p> : null}
    </section>
  );
}
