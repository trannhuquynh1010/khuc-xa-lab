"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  describeAnswer, gradeAnswer, gradeGrid, isAnswerComplete, maxTries, readyThreshold, summarizeItems,
  type AttemptItems, type CheckModule, type DrawnSeg, type GridQ, type Question,
} from "@/lib/cn8-checks";
import CheckFigure from "./CheckFigure";
import GridSketch from "./GridSketch";

type Identity = { className: string; studentNumber: string; studentName: string };
type SaveState = "idle" | "saving" | "saved" | "error";

const ID_KEY = "cn8-check-identity";

/** Hoán vị cố định theo chuỗi (để mọi học sinh thấy cùng thứ tự, khác thứ tự đáp án). */
function shuffled(n: number, seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = Math.abs(h) % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  if (n > 1 && idx.every((v, i) => v === i)) idx.push(idx.shift()!);
  return idx;
}

const letter = (i: number) => String.fromCharCode(65 + i);

export default function CheckRunner({ mod }: { mod: CheckModule }) {
  const [id, setId] = useState<Identity>({ className: "", studentNumber: "", studentName: "" });
  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [idError, setIdError] = useState("");
  const [items, setItems] = useState<AttemptItems>({});
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [current, setCurrent] = useState(0);
  const [save, setSave] = useState<SaveState>("idle");
  const pending = useRef<AttemptItems | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const raw = JSON.parse(localStorage.getItem(ID_KEY) || "null");
        if (raw && typeof raw === "object") setId({ className: String(raw.className ?? ""), studentNumber: String(raw.studentNumber ?? ""), studentName: String(raw.studentName ?? "") });
      } catch { /* bỏ qua */ }
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  const flush = useCallback(async () => {
    const data = pending.current;
    if (!data) return;
    setSave("saving");
    try {
      const res = await fetch("/api/cn8-checks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module: mod.key, className: id.className, studentNumber: Number(id.studentNumber), studentName: id.studentName, items: data, website: "" }),
      });
      if (!res.ok) throw new Error();
      if (pending.current === data) pending.current = null;
      setSave("saved");
    } catch {
      setSave("error");
    }
  }, [id, mod.key]);

  // chưa gửi được (mất mạng…): 5 giây sau gửi lại
  useEffect(() => {
    if (save !== "error") return;
    const t = window.setTimeout(() => { void flush(); }, 5000);
    return () => window.clearTimeout(t);
  }, [save, flush]);

  const begin = async () => {
    const className = id.className.toUpperCase().replace(/\s+/g, "");
    const n = Number(id.studentNumber);
    if (!/^[0-9][0-9A-Z.]{1,6}$/.test(className)) { setIdError("Nhập tên lớp, ví dụ 8H03."); return; }
    if (!Number.isInteger(n) || n < 1 || n > 60) { setIdError("Nhập số thứ tự (STT) của em."); return; }
    const next = { ...id, className, studentNumber: String(n) };
    setId(next);
    localStorage.setItem(ID_KEY, JSON.stringify(next));
    setIdError("");
    setLoading(true);
    try {
      const res = await fetch(`/api/cn8-checks?${new URLSearchParams({ module: mod.key, className, studentNumber: String(n) })}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const restored = (data.items ?? {}) as AttemptItems;
      setItems(restored);
      const firstOpen = mod.questions.findIndex((q) => !(restored[q.id]?.ok || restored[q.id]?.revealed));
      setCurrent(firstOpen < 0 ? mod.questions.length : firstOpen);
    } catch {
      // không kết nối được: vẫn cho làm, sẽ gửi lại sau
      setItems({});
      setCurrent(0);
    }
    setLoading(false);
    setStarted(true);
  };

  const check = (q: Question) => {
    const v = answers[q.id];
    if (!isAnswerComplete(q, v)) return;
    const ok = gradeAnswer(q, v);
    const prev = items[q.id];
    const tries = (prev?.tries ?? 0) + 1;
    const rec = {
      first: prev?.tries ? prev.first : describeAnswer(q, v),
      firstOk: prev?.tries ? prev.firstOk : ok,
      tries,
      ok,
      revealed: !ok && tries >= maxTries(q),
    };
    const next = { ...items, [q.id]: rec };
    setItems(next);
    pending.current = next;
    void flush();
  };

  const sum = summarizeItems(mod, items);
  const allDone = sum.solved === sum.total;
  const ready = sum.firstCorrect >= readyThreshold(sum.total);

  if (!started) {
    return (
      <section className="ck-card ck-identity">
        <h2>Thông tin của em</h2>
        <p>Cô dùng thông tin này để biết em đã hiểu bài chưa. Không tính điểm.</p>
        <div className="ck-id-grid">
          <label>Lớp<input value={id.className} onChange={(e) => setId({ ...id, className: e.target.value })} placeholder="8H03" autoCapitalize="characters" maxLength={8} /></label>
          <label>STT<input value={id.studentNumber} onChange={(e) => setId({ ...id, studentNumber: e.target.value.replace(/\D/g, "") })} inputMode="numeric" placeholder="12" maxLength={2} /></label>
          <label className="wide">Họ tên (không bắt buộc)<input value={id.studentName} onChange={(e) => setId({ ...id, studentName: e.target.value })} maxLength={60} /></label>
        </div>
        {idError ? <p className="ck-err" role="alert">{idError}</p> : null}
        <button type="button" className="ck-btn primary" onClick={begin} disabled={loading}>{loading ? "Đang mở…" : "Bắt đầu →"}</button>
      </section>
    );
  }

  return (
    <div className="ck-run">
      <div className="ck-progress">
        <div className="ck-who"><strong>{id.className} · STT {id.studentNumber}</strong>{id.studentName ? <span>{id.studentName}</span> : null}</div>
        <nav className="ck-dots" aria-label="Các câu hỏi">
          {mod.questions.map((q, i) => {
            const r = items[q.id];
            const st = !r ? "" : r.ok && r.firstOk ? "ok" : r.ok ? "retry" : r.revealed ? "bad" : "try";
            return <button key={q.id} type="button" className={`ck-dot ${st} ${i === current ? "cur" : ""}`} onClick={() => setCurrent(i)} aria-label={`Câu ${i + 1}`}>{i + 1}</button>;
          })}
          <button type="button" className={`ck-dot sum ${current === mod.questions.length ? "cur" : ""}`} onClick={() => setCurrent(mod.questions.length)} aria-label="Tổng kết">★</button>
        </nav>
        <span className={`ck-save ${save}`}>{save === "saving" ? "Đang lưu…" : save === "saved" ? "Đã gửi cô ✓" : save === "error" ? "Chưa gửi được – đang thử lại" : ""}</span>
      </div>

      {current < mod.questions.length ? (
        <QuestionCard
          key={mod.questions[current].id}
          q={mod.questions[current]}
          index={current}
          total={mod.questions.length}
          rec={items[mod.questions[current].id]}
          value={answers[mod.questions[current].id]}
          onChange={(v) => setAnswers((a) => ({ ...a, [mod.questions[current].id]: v }))}
          onCheck={() => check(mod.questions[current])}
          onNext={() => {
            const after = mod.questions.findIndex((q, i) => i > current && !(items[q.id]?.ok || items[q.id]?.revealed));
            const before = mod.questions.findIndex((q) => !(items[q.id]?.ok || items[q.id]?.revealed));
            setCurrent(after >= 0 ? after : before >= 0 ? before : mod.questions.length);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      ) : (
        <section className={`ck-card ck-summary ${allDone ? (ready ? "ready" : "review") : ""}`}>
          <small>TỔNG KẾT</small>
          <h2>Đúng ngay lần đầu: {sum.firstCorrect}/{sum.total} câu</h2>
          {!allDone ? (
            <p>Em còn {sum.total - sum.solved} câu chưa xong. Bấm số câu ở trên để làm tiếp.</p>
          ) : ready ? (
            <p><strong>Em đã sẵn sàng thực hành.</strong> Hãy chuẩn bị dụng cụ và chờ cô phát đề.</p>
          ) : (
            <p><strong>Em nên xem lại các câu đánh dấu đỏ/cam</strong> (đọc lại giải thích) trước khi vẽ. Cô sẽ nhắc thêm phần này.</p>
          )}
          <ul className="ck-sum-list">
            {mod.questions.map((q, i) => {
              const r = items[q.id];
              return (
                <li key={q.id} className={!r ? "" : r.firstOk ? "ok" : r.ok ? "retry" : "bad"}>
                  <button type="button" onClick={() => setCurrent(i)}>Câu {i + 1}</button>
                  <span>{q.skill}</span>
                  <em>{!r ? "chưa làm" : r.firstOk ? "đúng ngay" : r.ok ? `đúng sau ${r.tries} lần` : r.revealed ? "đã xem đáp án" : "đang làm"}</em>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}

function QuestionCard({ q, index, total, rec, value, onChange, onCheck, onNext }: {
  q: Question; index: number; total: number;
  rec: AttemptItems[string] | undefined;
  value: unknown;
  onChange: (v: unknown) => void;
  onCheck: () => void;
  onNext: () => void;
}) {
  const done = Boolean(rec?.ok || rec?.revealed);
  const [dirty, setDirty] = useState(false);
  const wrongNow = Boolean(rec && !rec.ok && !rec.revealed && !dirty);
  const showAnswer = Boolean(rec?.revealed);
  const change = (v: unknown) => { setDirty(true); onChange(v); };
  const doCheck = () => { setDirty(false); onCheck(); };
  const complete = isAnswerComplete(q, value);
  const triesLeft = maxTries(q) - (rec?.tries ?? 0);

  return (
    <section className="ck-card ck-q">
      <header className="ck-q-head">
        <small>CÂU {index + 1}/{total} · {q.skill.toUpperCase()}</small>
        <h2>{q.prompt}</h2>
      </header>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {q.img ? <img className="ck-img" src={q.img.src} alt={q.img.alt} style={{ maxWidth: q.img.maxW ?? 420 }} /> : null}
      {q.fig ? <CheckFigure fig={q.fig} /> : null}

      <AnswerInput q={q} value={value} onChange={change} disabled={done} reveal={showAnswer} />

      {rec?.ok ? (
        <div className="ck-fb ok" role="status"><strong>{rec.firstOk ? "Chính xác!" : "Đúng rồi!"}</strong> {q.explain}</div>
      ) : showAnswer ? (
        <div className="ck-fb shown" role="status"><strong>Đáp án:</strong> {q.explain}</div>
      ) : wrongNow ? (
        <div className="ck-fb bad" role="status">
          <strong>Chưa đúng.</strong> {q.hint}
          {q.type === "grid" && Array.isArray(value) ? <GridVerdictLine q={q} value={value as DrawnSeg[]} /> : null}
          <span className="ck-left"> Còn {triesLeft} lần thử – sửa lại rồi bấm Kiểm tra.</span>
        </div>
      ) : null}

      <div className="ck-actions">
        {done ? (
          <button type="button" className="ck-btn primary" onClick={onNext}>{index + 1 < total ? "Câu tiếp →" : "Xem tổng kết →"}</button>
        ) : (
          <button type="button" className="ck-btn primary" onClick={doCheck} disabled={!complete || wrongNow}>Kiểm tra</button>
        )}
      </div>
    </section>
  );
}

function GridVerdictLine({ q, value }: { q: GridQ; value: DrawnSeg[] }) {
  const g = gradeGrid(q, value);
  const parts = [
    g.missing ? `còn thiếu ${g.missing} đoạn` : "",
    g.wrongStyle ? `${g.wrongStyle} đoạn vẽ sai loại nét` : "",
    g.extra ? `thừa ${g.extra} đoạn` : "",
  ].filter(Boolean);
  return parts.length ? <span className="ck-grid-verdict"> (Đếm theo đoạn dài 1 ô: {parts.join(", ")}.)</span> : null;
}

function AnswerInput({ q, value, onChange, disabled, reveal }: { q: Question; value: unknown; onChange: (v: unknown) => void; disabled: boolean; reveal: boolean }) {
  const rightOrder = useMemo(() => (q.type === "match" ? shuffled(q.right.length, q.id) : []), [q]);
  const orderShuffle = useMemo(() => (q.type === "order" ? shuffled(q.items.length, q.id) : []), [q]);

  switch (q.type) {
    case "choice":
    case "multi": {
      const multi = q.type === "multi";
      const sel = multi ? ((value as number[]) ?? []) : value;
      const hasFig = q.options.some((o) => o.fig);
      return (
        <div className={`ck-opts ${hasFig ? "figs" : ""}`} role={multi ? "group" : "radiogroup"}>
          {multi ? <p className="ck-note">Chọn tất cả các ý đúng.</p> : null}
          {q.options.map((o, i) => {
            const on = multi ? (sel as number[]).includes(i) : sel === i;
            const correct = multi ? q.answer.includes(i) : q.answer === i;
            return (
              <button
                key={i}
                type="button"
                role={multi ? "checkbox" : "radio"}
                aria-checked={on}
                className={`ck-opt ${on ? "on" : ""} ${reveal && correct ? "right" : ""}`}
                disabled={disabled}
                onClick={() => onChange(multi ? (on ? (sel as number[]).filter((x) => x !== i) : [...(sel as number[]), i]) : i)}
              >
                <b>{letter(i)}</b>
                {o.fig ? <CheckFigure fig={o.fig} label={`Phương án ${letter(i)}`} /> : null}
                {o.text ? <span>{o.text}</span> : null}
              </button>
            );
          })}
        </div>
      );
    }
    case "number":
      return (
        <div className="ck-num">
          <input
            type="text"
            inputMode="decimal"
            value={typeof value === "number" ? String(value).replace(".", ",") : (value as string) ?? ""}
            onChange={(e) => {
              const t = e.target.value.replace(/[^0-9.,-]/g, "");
              const n = Number(t.replace(",", "."));
              onChange(t === "" ? undefined : t.endsWith(",") || t.endsWith(".") || Number.isNaN(n) ? t : n);
            }}
            disabled={disabled}
            aria-label="Đáp số"
            placeholder="?"
          />
          {q.unit ? <span>{q.unit}</span> : null}
          {reveal ? <em className="ck-right-val">Đáp số đúng: {q.answer} {q.unit}</em> : null}
        </div>
      );
    case "match": {
      const sel = (value as number[]) ?? Array(q.left.length).fill(-1);
      return (
        <div className="ck-match">
          {q.left.map((l, i) => (
            <div key={i} className={`ck-match-row ${reveal && sel[i] !== q.answer[i] ? "fix" : ""}`}>
              <div className="ck-match-left">{l.fig ? <CheckFigure fig={l.fig} label={`Kí hiệu ${i + 1}`} /> : null}{l.text ? <span>{l.text}</span> : <b>{i + 1}</b>}</div>
              <select
                value={sel[i] ?? -1}
                disabled={disabled}
                onChange={(e) => { const nx = [...sel]; nx[i] = Number(e.target.value); onChange(nx); }}
                aria-label={`Ghép cho mục ${i + 1}`}
              >
                <option value={-1}>— chọn —</option>
                {rightOrder.map((r) => <option key={r} value={r}>{q.right[r]}</option>)}
              </select>
              {reveal ? <em className="ck-right-val">→ {q.right[q.answer[i]]}</em> : null}
            </div>
          ))}
        </div>
      );
    }
    case "order": {
      const seq = (value as number[]) ?? [];
      return (
        <div className="ck-order">
          <div className="ck-order-pool">
            {orderShuffle.map((it) => (
              <button key={it} type="button" className="ck-opt" disabled={disabled || seq.includes(it)} onClick={() => onChange([...seq, it])}>{q.items[it]}</button>
            ))}
          </div>
          <ol className="ck-order-seq">
            {seq.map((it, i) => <li key={i}>{q.items[it]}</li>)}
            {seq.length < q.items.length ? <li className="empty">…</li> : null}
          </ol>
          {!disabled && seq.length ? <button type="button" className="ck-btn" onClick={() => onChange([])}>Xếp lại</button> : null}
          {reveal ? <em className="ck-right-val">Thứ tự đúng: {q.items.join(" → ")}</em> : null}
        </div>
      );
    }
    case "grid":
      return <GridSketch q={q} value={(value as DrawnSeg[]) ?? []} onChange={onChange} disabled={disabled} showExpected={reveal} />;
  }
}
