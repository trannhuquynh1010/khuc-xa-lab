"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BONUS_TOP,
  QTYPE_LABEL, buildPaper, describeAnswer, fullCreditTries, gradeAnswer, gradeGrid, isAnswerComplete, itemPoints, maxTries, newSeed, summarizeItems,
  type AttemptItems, type CheckModule, type DrawnSeg, type GridQ, type Question,
} from "@/lib/cn8-checks";
import { getCheckModule } from "@/lib/cn8-modules";
import { studentFetch, useStudent } from "@/app/student-client";
import CheckFigure from "./CheckFigure";
import GridSketch from "./GridSketch";
import { FillInput, HotspotInput, NumBox, PlaceInput, RulerInput, TfInput } from "./inputs";

type SaveState = "idle" | "saving" | "saved" | "error";
type Learner = { id: string; name: string };
type Progress = { seed: number; attempt: number; items: AttemptItems; best: number; passed: boolean };
// scorm: trong Canvas, lưu ở Canvas · account: đăng nhập trên web, lưu ở web · practice: chỉ lưu trên máy
type Mode = "detecting" | "scorm" | "account" | "practice";

const letter = (i: number) => String.fromCharCode(65 + i);
const storeKey = (k: string) => `cn8-check:${k}`;

/** Thu gọn tiến độ để gửi vào cmi.suspend_data (SCORM 1.2 giới hạn 4096 kí tự). */
function packSuspend(p: Progress) {
  const i: Record<string, [number, number, number]> = {};
  for (const [k, r] of Object.entries(p.items)) i[k] = [r.tries, r.ok ? 1 : 0, r.firstOk ? 1 : 0];
  return JSON.stringify({ s: p.seed, a: p.attempt, b: p.best, p: p.passed ? 1 : 0, i });
}
function unpackSuspend(raw: string): Progress | null {
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o.s !== "number") return null;
    const items: AttemptItems = {};
    for (const [k, v] of Object.entries(o.i ?? {})) {
      const [tries, ok, firstOk] = v as number[];
      items[k] = { first: "", tries, ok: ok === 1, firstOk: firstOk === 1, revealed: false };
    }
    return { seed: o.s, attempt: Number(o.a) || 1, items, best: Number(o.b) || 0, passed: o.p === 1 };
  } catch {
    return null;
  }
}

function reportToCanvas(mod: CheckModule, p: Progress) {
  const sum = summarizeItems(mod, p.items);
  window.parent.postMessage({
    type: "cn8", event: "state", module: mod.key,
    score: p.best, passed: p.passed, complete: sum.complete, attemptScore: sum.score, suspend: packSuspend(p),
  }, "*");
}

export default function CheckRunner({ moduleKey }: { moduleKey: string }) {
  const mod = getCheckModule(moduleKey)!;
  const student = useStudent();
  const [mode, setMode] = useState<Mode>("detecting");
  const [learner, setLearner] = useState<Learner | null>(null);
  const [restored, setRestored] = useState(false);
  const [prog, setProg] = useState<Progress | null>(null);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [current, setCurrent] = useState(0);
  const [save, setSave] = useState<SaveState>("idle");
  // Thứ hạng trong lớp theo điểm cao nhất (chỉ có khi đăng nhập trên web).
  const [rank, setRank] = useState<number | null>(null);
  // Cô bấm "Thu bài" cho lớp: dừng làm, chỉ xem tổng kết.
  const [collected, setCollected] = useState(false);
  const pending = useRef<Progress | null>(null);
  const suspendRef = useRef<string>("");

  const seed = prog?.seed ?? 0;
  const paper = useMemo(() => (seed ? buildPaper(mod, seed) : []), [mod, seed]);

  /* ---------- nhận biết đang chạy trong gói SCORM (Canvas) hay mở trực tiếp */
  useEffect(() => {
    const embedded = new URLSearchParams(window.location.search).has("scorm") && window.parent !== window;
    if (embedded) document.documentElement.classList.add("ck-embed");
    let done = false;
    const finish = (m: Mode, l: Learner | null, suspend = "") => {
      if (done) return;
      done = true;
      suspendRef.current = suspend;
      setLearner(l);
      setMode(m);
    };
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window.parent || !ev.data || ev.data.type !== "cn8-init") return;
      const id = typeof ev.data.learnerId === "string" ? ev.data.learnerId.slice(0, 64) : "";
      const name = typeof ev.data.learnerName === "string" ? ev.data.learnerName.slice(0, 80) : "";
      finish(id ? "scorm" : "practice", id ? { id, name } : null, typeof ev.data.suspend === "string" ? ev.data.suspend : "");
    };
    // Mở thẳng trang web và đã đăng nhập: lưu theo tài khoản trên web.
    if (student && !embedded) {
      const own = window.setTimeout(() => finish("account", { id: student.code, name: student.name }), 0);
      return () => window.clearTimeout(own);
    }
    window.addEventListener("message", onMsg);
    if (embedded) window.parent.postMessage({ type: "cn8", event: "ready", module: moduleKey }, "*");
    const t = window.setTimeout(() => finish("practice", null), embedded ? 4000 : 0);
    return () => { window.removeEventListener("message", onMsg); window.clearTimeout(t); };
  }, [moduleKey, student]);

  /* ---------- khôi phục bài đang làm */
  useEffect(() => {
    if (mode === "detecting") return;
    let cancelled = false;
    (async () => {
      let p: Progress | null = null;
      if (mode === "account" && learner) {
        try {
          const res = await studentFetch(`/api/cn8-checks?${new URLSearchParams({ module: mod.key, learnerId: learner.id })}`, { cache: "no-store" });
          const data = await res.json();
          if (res.ok && data.seed) p = { seed: data.seed, attempt: data.attempt, items: data.items ?? {}, best: data.best ?? 0, passed: Boolean(data.passed) };
          if (res.ok && typeof data.rank === "number") setRank(data.rank);
          if (res.ok && data.collected === true) setCollected(true);
        } catch { /* bắt đầu đề mới */ }
      } else if (mode === "scorm") {
        // Trong Canvas: tiến độ nằm ở Canvas (cmi.suspend_data), web không lưu gì.
        if (suspendRef.current) p = unpackSuspend(suspendRef.current);
      } else {
        try { p = unpackSuspend(localStorage.getItem(storeKey(mod.key)) ?? ""); } catch { /* bỏ qua */ }
      }
      if (cancelled) return;
      if (p) {
        const items = p.items;
        const pp = buildPaper(mod, p.seed);
        const firstOpen = pp.findIndex((q) => { const r = items[q.id]; return !(r?.ok || r?.revealed || (r?.tries ?? 0) >= maxTries(q.type)); });
        setCurrent(firstOpen < 0 ? pp.length : firstOpen);
      }
      setProg(p);
      setRestored(true);
    })();
    return () => { cancelled = true; };
  }, [mode, learner, mod]);

  /* ---------- lưu: localStorage / Canvas (SCORM) / máy chủ */
  const flush = useCallback(async () => {
    const data = pending.current;
    if (!data || mode !== "account" || !learner) return;
    setSave("saving");
    try {
      const res = await studentFetch("/api/cn8-checks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ module: mod.key, learnerId: learner.id, learnerName: learner.name, seed: data.seed, attempt: data.attempt, items: data.items }),
      });
      const reply = await res.json().catch(() => null);
      if (res.status === 403 && reply?.collected) {
        pending.current = null;
        setCollected(true);
        setSave("idle");
        return;
      }
      if (!res.ok) throw new Error();
      if (typeof reply?.rank === "number") setRank(reply.rank);
      if (pending.current === data) pending.current = null;
      setSave("saved");
    } catch {
      setSave("error");
    }
  }, [mode, learner, mod.key]);

  useEffect(() => {
    if (save !== "error") return;
    const t = window.setTimeout(() => { void flush(); }, 5000);
    return () => window.clearTimeout(t);
  }, [save, flush]);

  /* ---------- hỏi định kì: cô đã thu bài chưa, em đang đứng thứ mấy */
  useEffect(() => {
    if (mode !== "account" || !learner) return;
    const poll = async () => {
      try {
        const res = await studentFetch(`/api/cn8-checks?${new URLSearchParams({ module: mod.key, learnerId: learner.id, status: "1" })}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (typeof data.rank === "number") setRank(data.rank);
        if (data.collected === true && !collected) {
          setCollected(true);
          setProg((p) => (p ? { ...p, best: Math.max(p.best, Number(data.best) || 0) } : p));
          window.scrollTo({ top: 0 });
        } else if (data.collected === false && collected) {
          // Cô mở lại: đề bị thu đã được chấm xong, em làm đề mới được.
          setCollected(false);
          setProg((p) => (p ? { ...p, best: Math.max(p.best, Number(data.best) || 0) } : p));
          setCurrent(Number.MAX_SAFE_INTEGER);
        }
      } catch { /* thử lại lần sau */ }
    };
    const iv = window.setInterval(poll, 5000);
    return () => window.clearInterval(iv);
  }, [mode, learner, collected, mod.key]);

  const commit = (next: Progress) => {
    setProg(next);
    if (mode === "scorm") {
      reportToCanvas(mod, next);
    } else if (mode === "account") {
      pending.current = next;
      void flush();
    } else {
      try { localStorage.setItem(storeKey(mod.key), packSuspend(next)); } catch { /* bỏ qua */ }
    }
  };

  const start = () => {
    commit({ seed: newSeed(), attempt: (prog?.attempt ?? 0) + 1, items: {}, best: prog?.best ?? 0, passed: prog?.passed ?? false });
    setAnswers({});
    setCurrent(0);
    window.scrollTo({ top: 0 });
  };

  const check = (q: Question) => {
    if (!prog) return;
    const v = answers[q.id];
    if (!isAnswerComplete(q, v)) return;
    const ok = gradeAnswer(q, v);
    const prev = prog.items[q.id];
    const tries = (prev?.tries ?? 0) + 1;
    const rec = {
      first: prev?.tries ? prev.first : describeAnswer(q, v),
      firstOk: prev?.tries ? prev.firstOk : ok,
      tries,
      ok,
      revealed: !ok && tries >= maxTries(q.type),
      firstAns: prev?.tries ? prev.firstAns : v,
      ans: v,
    };
    const items = { ...prog.items, [q.id]: rec };
    const sum = summarizeItems(mod, items);
    commit({
      ...prog, items,
      best: sum.complete ? Math.max(prog.best, sum.score) : prog.best,
      passed: prog.passed || (sum.complete && sum.perfect),
    });
  };

  if (!restored) {
    return <section className="ck-card"><p className="ck-muted">Đang mở bài…</p></section>;
  }

  if (!prog && collected) {
    return <section className="ck-card ck-start"><h2>⏹ Cô đã thu bài</h2><p>Em chưa làm bài này nên không có điểm.</p></section>;
  }

  if (!prog) {
    return (
      <section className="ck-card ck-start">
        <h2>{learner ? `Chào ${learner.name || "em"}!` : "Sẵn sàng chưa?"}</h2>
        <ul className="ck-rules">
          <li><b>{mod.slots.length} câu</b>, nhiều kiểu: chọn đáp án, bấm vào hình, kéo thước, xếp thẻ, đúng/sai, điền lên hình, vẽ trên lưới.</li>
          <li>Trả lời sai: đọc gợi ý và sửa thêm 1 lần (câu vẽ được sửa 2 lần) – sửa rồi mới đúng chỉ được ½ điểm câu đó.</li>
          <li>Được làm nhiều đề, lấy <b>điểm cao nhất</b> để xếp hạng. <b>{BONUS_TOP} bạn điểm cao nhất mỗi lớp được +1</b> điểm cộng tại lớp (bằng điểm thì ai đạt sớm hơn xếp trên).</li>
          <li>Khi cô bấm <b>Thu bài</b>, bài đang làm dừng lại và được chấm luôn; câu chưa làm tính 0 điểm.</li>
          <li>Chưa đúng hết? Làm xong đề thì bấm <b>Làm đề mới</b> – mỗi đề một khác, điểm cao nhất được giữ lại.</li>
        </ul>
        {mode === "practice" ? <p className="ck-note-box">Em đang làm thử: kết quả chỉ lưu trên máy này và <b>không tính điểm cộng</b>. Muốn được điểm cộng, hãy vào bài từ Module trên Canvas hoặc <a href="?dang-nhap">đăng nhập bằng mã số học sinh</a>.</p> : null}
        <button type="button" className="ck-btn primary" onClick={start}>Bắt đầu làm bài →</button>
      </section>
    );
  }

  const sum = summarizeItems(mod, prog.items);
  const onSummary = collected || current >= paper.length;
  const rankText = rank ? (rank <= BONUS_TOP ? `Em đang đứng thứ ${rank} trong lớp → trong nhóm ${BONUS_TOP} bạn được +1.` : `Em đang đứng thứ ${rank} trong lớp. ${BONUS_TOP} bạn điểm cao nhất được +1.`) : "";

  return (
    <div className="ck-run">
      <div className="ck-progress">
        <div className="ck-who">
          <strong>{learner?.name || "Luyện tập (ngoài Canvas)"}</strong>
          <span>Đề số {prog.attempt}{collected ? " · ĐÃ THU BÀI" : ""}{rank ? ` · THỨ ${rank} TRONG LỚP${rank <= BONUS_TOP ? " (+1)" : ""}` : ""}</span>
        </div>
        <nav className="ck-dots" aria-label="Các câu hỏi">
          {paper.map((q, i) => {
            const r = prog.items[q.id];
            const p = itemPoints(q.type, r);
            const st = !r ? "" : p === 1 ? "ok" : r.ok ? "retry" : r.revealed ? "bad" : "try";
            return <button key={q.id} type="button" disabled={collected} className={`ck-dot ${st} ${i === current && !collected ? "cur" : ""}`} onClick={() => setCurrent(i)} aria-label={`Câu ${i + 1}`}>{i + 1}</button>;
          })}
          <button type="button" className={`ck-dot sum ${onSummary ? "cur" : ""}`} onClick={() => setCurrent(paper.length)} aria-label="Tổng kết">★</button>
        </nav>
        <span className={`ck-save ${save}`}>{mode !== "account" ? "" : save === "saving" ? "Đang lưu…" : save === "saved" ? "Đã lưu ✓" : save === "error" ? "Chưa lưu được – đang thử lại" : ""}</span>
      </div>

      {!onSummary ? (
        <QuestionCard
          key={`${prog.seed}-${paper[current].id}`}
          q={paper[current]}
          index={current}
          total={paper.length}
          rec={prog.items[paper[current].id]}
          value={answers[paper[current].id]}
          onChange={(v) => setAnswers((a) => ({ ...a, [paper[current].id]: v }))}
          onCheck={() => check(paper[current])}
          onNext={() => {
            const open = (q: Question) => { const r = prog.items[q.id]; return !(r?.ok || r?.revealed); };
            const after = paper.findIndex((q, i) => i > current && open(q));
            const before = paper.findIndex(open);
            setCurrent(after >= 0 ? after : before >= 0 ? before : paper.length);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      ) : (
        <section className={`ck-card ck-summary ${sum.complete ? (sum.perfect ? "ready" : "review") : ""}`}>
          <small>TỔNG KẾT · ĐỀ SỐ {prog.attempt}</small>
          {collected ? (
            <div className="ck-collected" role="status">
              <strong>⏹ Cô đã thu bài</strong>
              <span>Điểm đề này: <b>{sum.score}</b>/100{sum.complete ? "" : ` (còn ${sum.total - sum.solved} câu chưa làm, tính 0 điểm)`}.</span>
            </div>
          ) : null}
          {sum.complete && sum.perfect ? (
            <div className="ck-win" role="status">
              <strong>🎉 Đúng hết {sum.total}/{sum.total} câu!</strong>
              <span>{mode === "scorm" ? <>Kết quả đã gửi lên Canvas.</> : mode === "account" ? <>Kết quả đã lưu cho cô.</> : <>Giỏi lắm! (Bài làm khi chưa đăng nhập không được ghi điểm cộng.)</>}</span>
            </div>
          ) : collected ? null : (
            <h2>Điểm đề này: {sum.complete ? sum.score : "…"} / 100 · đúng trọn {sum.full}/{sum.total} câu</h2>
          )}
          {collected ? null : !sum.complete ? (
            <p>Em còn {sum.total - sum.solved} câu chưa xong. Bấm số câu ở trên để làm tiếp.</p>
          ) : !sum.perfect ? (
            <p>{prog.passed ? "Em đã đúng hết ở đề trước. " : "Chưa đúng hết. Làm đề mới để nâng điểm cao nhất nhé. "}Đọc lại giải thích ở các câu màu cam/đỏ, rồi làm một đề mới.</p>
          ) : null}
          <p className="ck-muted">Điểm cao nhất: <b>{prog.best}</b>/100{prog.passed ? " · Đã có lần đúng hết ✓" : ""}</p>
          {rankText ? <p className={`ck-rank ${rank && rank <= BONUS_TOP ? "in" : ""}`}>{rankText}{collected ? "" : " Thứ hạng còn đổi cho đến khi cô thu bài."}</p> : null}
          <ul className="ck-sum-list">
            {paper.map((q, i) => {
              const r = prog.items[q.id];
              const p = itemPoints(q.type, r);
              return (
                <li key={q.id} className={!r ? "" : p === 1 ? "ok" : r.ok ? "retry" : "bad"}>
                  <button type="button" disabled={collected} onClick={() => setCurrent(i)}>Câu {i + 1}</button>
                  <span>{q.skill}</span>
                  <em>{!r ? "chưa làm" : p === 1 ? "đúng" : r.ok ? "sửa rồi đúng (½)" : r.revealed ? "đã xem đáp án" : "đang làm"}</em>
                </li>
              );
            })}
          </ul>
          {sum.complete && !collected ? <button type="button" className={`ck-btn ${sum.perfect ? "" : "primary"}`} onClick={start}>{sum.perfect ? "Luyện thêm một đề khác" : "Làm đề mới →"}</button> : null}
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
  const triesLeft = maxTries(q.type) - (rec?.tries ?? 0);
  const full = rec?.ok && rec.tries <= fullCreditTries(q.type);

  return (
    <section className="ck-card ck-q">
      <header className="ck-q-head">
        <small>CÂU {index + 1}/{total} · {QTYPE_LABEL[q.type].toUpperCase()} · {q.skill.toUpperCase()}</small>
        <h2>{q.prompt}</h2>
      </header>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {q.img ? <img className="ck-img" src={q.img.src} alt={q.img.alt} style={{ maxWidth: q.img.maxW ?? 420 }} /> : null}
      {q.fig && !(q.type === "place" && q.board) ? <CheckFigure fig={q.fig} label="Hình của câu hỏi" /> : null}

      <AnswerInput q={q} value={value} onChange={change} disabled={done} reveal={showAnswer} />

      {rec?.ok ? (
        <div className="ck-fb ok" role="status"><strong>{full ? "Chính xác!" : "Đúng rồi (sau khi sửa – ½ điểm)."}</strong> {q.explain}</div>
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

export function AnswerInput({ q, value, onChange, disabled, reveal }: { q: Question; value: unknown; onChange: (v: unknown) => void; disabled: boolean; reveal: boolean }) {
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
          <NumBox value={value} onChange={onChange} disabled={disabled} label="Đáp số" />
          {q.unit ? <span>{q.unit}</span> : null}
          {reveal ? <em className="ck-right-val">Đáp số đúng: {q.answer} {q.unit}</em> : null}
        </div>
      );
    case "order": {
      const seq = (value as number[]) ?? [];
      return (
        <div className="ck-order">
          <div className="ck-order-pool">
            {q.mix.map((it) => (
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
    case "place": return <PlaceInput q={q} value={value as number[] | undefined} onChange={onChange} disabled={disabled} reveal={reveal} />;
    case "hotspot": return <HotspotInput q={q} value={value as string[] | undefined} onChange={onChange} disabled={disabled} reveal={reveal} />;
    case "tf": return <TfInput q={q} value={value as (boolean | undefined)[] | undefined} onChange={onChange} disabled={disabled} reveal={reveal} />;
    case "fill": return <FillInput q={q} value={value as unknown[] | undefined} onChange={onChange} disabled={disabled} reveal={reveal} />;
    case "ruler": return <RulerInput q={q} value={value as number | undefined} onChange={onChange} disabled={disabled} reveal={reveal} />;
    case "grid":
      return <GridSketch q={q} value={(value as DrawnSeg[]) ?? []} onChange={onChange} disabled={disabled} showExpected={reveal} />;
  }
}
