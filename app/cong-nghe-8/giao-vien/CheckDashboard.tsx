"use client";

import { useCallback, useEffect, useState } from "react";
import { BONUS_TOP, QTYPE_LABEL, itemPoints, newSeed, rankBest, summarizeItems, type AttemptItems, type CheckModule } from "@/lib/cn8-checks";
import QuestionReview from "@/app/cong-nghe-8/kiem-tra-nhanh/QuestionReview";
import { checkModules } from "@/lib/cn8-modules";
import { isCbClass } from "@/lib/cn-classbook";

type Row = { learnerId: string; learnerName: string; attempt: number; seed: number; items: AttemptItems; score: number; complete: boolean; best: number; passedAt: string | null; bestAt: string | null; createdAt: string; updatedAt: string };
type Count = { moduleKey: string; count: number; passed: number };
type Student = { code: string; name: string; className: string; stt: number };

const OTHER = "Khác";
const ACTIVE_MS = 3 * 60_000;
const clock = (s: string) => new Date(s).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

/** Trạng thái một em: chưa vào, đang làm đề mấy, xong đề mấy, đúng hết. */
function statusOf(mod: CheckModule, row: Row | undefined, now: number) {
  if (!row) return { text: "Chưa vào", tone: "none" };
  const sum = summarizeItems(mod, row.items);
  const active = now - Date.parse(row.updatedAt) < ACTIVE_MS;
  if (row.passedAt) return { text: active && !sum.complete ? `✓ Đúng hết · đang luyện đề ${row.attempt}` : "✓ Đúng hết", tone: "ready" };
  if (sum.complete) return { text: `Xong đề ${row.attempt} · ${row.score} điểm`, tone: "review" };
  // Đề dở dang được chốt khi cô thu bài.
  if (row.complete) return { text: `Đã thu đề ${row.attempt} · ${row.score} điểm`, tone: "review" };
  if (!sum.answered) return { text: `${active ? "Mới mở" : "Đã mở"} đề ${row.attempt}`, tone: active ? "doing live" : "doing" };
  return { text: `Đang làm đề ${row.attempt} · ${sum.solved}/${sum.total} câu${active ? "" : " · tạm dừng"}`, tone: active ? "doing live" : "doing" };
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const when = (s: string) => new Date(s).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function CheckDashboard({ initialModule }: { initialModule?: string } = {}) {
  const modules = checkModules;
  const [moduleKey, setModuleKey] = useState(modules.find((m) => m.key === initialModule)?.key ?? modules[0].key);
  const [allRows, setRows] = useState<Row[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [klass, setKlass] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [collected, setCollected] = useState<Record<string, string>>({});
  // Xem lại một câu: của một em (learnerId) hoặc đề mẫu (sampleSeed).
  const [review, setReview] = useState<{ slotId: string; learnerId: string | null; sampleSeed: number } | null>(null);
  const [counts, setCounts] = useState<Count[]>([]);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState("");
  const [arm, setArm] = useState<string | null>(null);
  const mod = modules.find((m) => m.key === moduleKey) ?? modules[0];

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/cn8-checks/teacher?${new URLSearchParams({ module: moduleKey })}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi tải dữ liệu");
      setCounts(data.counts);
      setRows(data.rows);
      setStudents(data.students ?? []);
      setCollected(data.collected ?? {});
      setNow(Date.now());
      setError("");
      setLoadedAt(new Date().toLocaleTimeString("vi-VN"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi tải dữ liệu");
    }
  }, [moduleKey]);

  useEffect(() => {
    const first = window.setTimeout(load, 0);
    const iv = window.setInterval(load, 5000);
    return () => { window.clearTimeout(first); window.clearInterval(iv); };
  }, [load]);

  const classOf = new Map(students.map((s) => [s.code, s.className]));
  const rank = rankBest(allRows.map((r) => ({ ...r, className: classOf.get(r.learnerId) ?? null })));
  const classNames = [...new Set(students.map((s) => s.className))].sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
  const others = allRows.filter((r) => !classOf.has(r.learnerId));
  if (others.length) classNames.push(OTHER);
  // Mặc định mở lớp vừa có em làm bài gần nhất.
  const latest = [...allRows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).find((r) => classOf.has(r.learnerId));
  const current = klass && classNames.includes(klass) ? klass : (latest ? classOf.get(latest.learnerId)! : classNames[0] ?? OTHER);
  const roll = students.filter((s) => s.className === current).sort((a, b) => a.stt - b.stt);
  const rowOf = new Map(allRows.map((r) => [r.learnerId, r]));
  const rows = current === OTHER ? others : allRows.filter((r) => classOf.get(r.learnerId) === current);
  const topCount = rows.filter((r) => (rank.get(r.learnerId) ?? 99) <= BONUS_TOP).length;
  const liveCount = rows.filter((r) => now - Date.parse(r.updatedAt) < ACTIVE_MS).length;

  const collectedAt = current === OTHER ? null : collected[current] ?? null;
  const collect = async (on: boolean) => {
    const key = on ? "collect" : "reopen";
    if (on && arm !== key) { setArm(key); window.setTimeout(() => setArm((a) => (a === key ? null : a)), 4000); return; }
    setArm(null);
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch("/api/cn8-checks/teacher", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "collect", module: moduleKey, className: current, on }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chưa thực hiện được.");
      setCollected(data.collected ?? {});
      setNotice(on ? `Đã thu bài lớp ${current}. Màn hình học sinh sẽ dừng trong vài giây.` : `Đã mở lại bài cho lớp ${current}.`);
      void load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa thực hiện được.");
    } finally {
      setBusy(false);
    }
  };

  const toClassbook = async () => {
    setBusy(true);
    setNotice("");
    try {
      const res = await fetch("/api/cn8-checks/teacher", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "to-classbook", module: moduleKey, className: current }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chưa ghi được.");
      setNotice(data.added ? `Đã ghi +1 vào Sổ lớp ${current} (tuần ${data.week}) cho ${data.added} em.` : `Các em trong top ${BONUS_TOP} của ${current} đều đã có +1 trong Sổ lớp.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa ghi được.");
    } finally {
      setBusy(false);
    }
  };

  /** Mở câu: ưu tiên em làm sai, rồi em đã làm; chưa ai làm thì hiện đề mẫu. */
  const openQuestion = (slotId: string) => {
    const s = mod.slots.find((x) => x.id === slotId)!;
    const tried = rows.filter((r) => r.items[slotId]?.tries);
    const wrong = tried.find((r) => itemPoints(s.type, r.items[slotId]) < 1);
    const pickRow = wrong ?? tried[0];
    setReview({ slotId, learnerId: pickRow?.learnerId ?? null, sampleSeed: pickRow ? 0 : newSeed() });
  };

  const total = mod.slots.length;
  const passed = rows.filter((r) => r.passedAt);
  const finished = rows.filter((r) => r.complete || r.attempt > 1);
  const avgBest = finished.length ? Math.round(finished.reduce((s, r) => s + r.best, 0) / finished.length) : 0;

  const stats = mod.slots.map((s) => {
    const recs = rows.map((r) => r.items[s.id]).filter((r) => r && r.tries > 0);
    const full = recs.filter((r) => itemPoints(s.type, r) === 1).length;
    const later = recs.filter((r) => r.ok && itemPoints(s.type, r) < 1).length;
    const shown = recs.filter((r) => !r.ok && r.revealed).length;
    const wrong = new Map<string, number>();
    for (const r of recs) if (!r.firstOk && r.first) wrong.set(r.first, (wrong.get(r.first) ?? 0) + 1);
    const topWrong = [...wrong.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    return { s, n: recs.length, full, later, shown, topWrong };
  });
  const weakest = stats.filter((x) => x.n >= 3).sort((a, b) => a.full / a.n - b.full / b.n).slice(0, 3).filter((x) => x.full / x.n < 0.7);

  const reset = async (learnerId?: string) => {
    const key = learnerId ?? "*";
    if (arm !== key) { setArm(key); window.setTimeout(() => setArm((a) => (a === key ? null : a)), 4000); return; }
    setArm(null);
    await fetch(`/api/cn8-checks/teacher?${new URLSearchParams({ module: moduleKey, ...(learnerId ? { learnerId } : {}) })}`, { method: "DELETE" });
    void load();
  };

  return (
    <div className="ckd">
      <section className="ck-card ckd-filters">
        {/* Opened from one lesson: show that lesson only. */}
        {initialModule ? null : (
        <div className="ckd-modules" role="tablist" aria-label="Chọn module">
          {modules.map((m) => {
            const c = counts.find((x) => x.moduleKey === m.key);
            return (
              <button key={m.key} type="button" role="tab" aria-selected={m.key === moduleKey} className={`ckd-tab ${m.key === moduleKey ? "on" : ""}`} onClick={() => setModuleKey(m.key)}>
                <b>{m.order}</b> {m.short}{c ? ` · ${c.passed}/${c.count}` : ""}
              </button>
            );
          })}
        </div>
        )}
        <div className="ckd-row">
          <span className="ckd-link">Gói SCORM cho Canvas: <a href={`/cong-nghe-8/scorm/CN8_KTN${mod.order}_${mod.key}.zip`} download>CN8_KTN{mod.order}_{mod.key}.zip</a> · Xem thử: <a href={`/cong-nghe-8/kiem-tra-nhanh/${mod.key}`} target="_blank" rel="noreferrer">/cong-nghe-8/kiem-tra-nhanh/{mod.key}</a></span>
          <span className="ckd-time">{error ? <span className="ck-err">{error}</span> : loadedAt ? `Cập nhật ${loadedAt}` : "Đang tải…"}</span>
        </div>
      </section>

      <section className="ck-card ckd-filters">
        <div className="ckd-modules" role="tablist" aria-label="Chọn lớp">
          {classNames.map((name) => {
            const n = name === OTHER ? others.length : allRows.filter((r) => classOf.get(r.learnerId) === name).length;
            return <button key={name} type="button" role="tab" aria-selected={name === current} className={`ckd-tab ${name === current ? "on" : ""}`} onClick={() => setKlass(name)}>{name}{n ? ` · ${n}` : ""}</button>;
          })}
        </div>
      </section>

      <section className="ckd-kpis">
        <div><strong>{rows.length}{current === OTHER ? "" : `/${roll.length}`}</strong><span>học sinh đã vào làm{liveCount ? ` · ${liveCount} đang làm` : ""}</span></div>
        <div><strong>{finished.length}</strong><span>đã làm xong ít nhất 1 đề</span></div>
        <div className="good"><strong>{passed.length}</strong><span>đúng hết {total}/{total}</span></div>
        <div className="warn"><strong>{topCount}/{BONUS_TOP}</strong><span>suất +1 (10 bạn điểm cao nhất)</span></div>
      </section>

      {weakest.length ? (
        <section className="ck-card ckd-alert">
          <strong>Nên giảng lại trước khi thực hành:</strong>
          <ul>{weakest.map((x) => <li key={x.s.id}>Câu {mod.slots.indexOf(x.s) + 1} – {x.s.skill}: chỉ {pct(x.full, x.n)}% đúng ngay.</li>)}</ul>
        </section>
      ) : null}

      <section className="ck-card">
        <h2 className="ckd-h">Từng câu hỏi – lớp {current} (đề hiện tại của mỗi học sinh) · điểm cao nhất TB {avgBest}/100</h2>
        <div className="ckd-qs">
          {stats.map((x, i) => (
            <article
              key={x.s.id}
              className="ckd-q ckd-click"
              role="button"
              tabIndex={0}
              title="Bấm để xem câu hỏi và bài làm của từng em"
              onClick={() => openQuestion(x.s.id)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openQuestion(x.s.id); } }}
            >
              <header><b>Câu {i + 1}</b><span>{x.s.skill}</span><em>{x.n} HS</em></header>
              <p>{QTYPE_LABEL[x.s.type]} · {x.s.about}</p>
              <div className="ckd-bar" aria-label={`Đúng ngay ${pct(x.full, x.n)}%`}>
                <i className="first" style={{ width: `${pct(x.full, x.n)}%` }} />
                <i className="later" style={{ width: `${pct(x.later, x.n)}%` }} />
                <i className="shown" style={{ width: `${pct(x.shown, x.n)}%` }} />
              </div>
              <div className="ckd-legend">
                <span className="first">Đúng ngay {pct(x.full, x.n)}%</span>
                <span className="later">Sửa rồi đúng {pct(x.later, x.n)}%</span>
                <span className="shown">Xem đáp án {pct(x.shown, x.n)}%</span>
              </div>
              {x.topWrong.length ? <ul className="ckd-wrong">{x.topWrong.map(([a, n]) => <li key={a}><b>{n}</b> {a}</li>)}</ul> : null}
            </article>
          ))}
        </div>
      </section>

      <section className="ck-card">
        <div className="ckd-row">
          <h2 className="ckd-h">Lớp {current}: từng học sinh{collectedAt ? <span className="ckd-status review"> ⏹ Đã thu bài lúc {clock(collectedAt)}</span> : null}</h2>
          <div className="ckd-actions">
            {current === OTHER ? null : collectedAt
              ? <button type="button" className="ck-btn" disabled={busy} onClick={() => collect(false)}>Mở lại cho lớp {current}</button>
              : <button type="button" className={`ck-btn ${arm === "collect" ? "danger" : "primary"}`} disabled={busy} onClick={() => collect(true)}>{arm === "collect" ? `Bấm lần nữa để thu bài lớp ${current}` : `⏹ Thu bài lớp ${current}`}</button>}
            {isCbClass(current) && topCount ? <button type="button" className="ck-btn" disabled={busy} onClick={toClassbook}>{`📋 Ghi +1 vào Sổ lớp cho ${topCount} em`}</button> : null}
          </div>
        </div>
        {notice ? <p className="ckd-notice" role="status">{notice}</p> : null}
        <div className="ckd-table-wrap">
          <table className="ckd-table ckd-roll">
            <thead>
              <tr>
                <th>STT</th><th>Học sinh</th><th>Trạng thái</th><th>Đề số</th>
                {mod.slots.map((s, i) => <th key={s.id} title={s.skill}>{i + 1}</th>)}
                <th>Điểm đề</th><th>Cao nhất</th><th>Đạt lúc</th><th>Xếp hạng</th><th />
              </tr>
            </thead>
            <tbody>
              {(current === OTHER ? others.map((r) => ({ code: r.learnerId, name: r.learnerName || r.learnerId, stt: 0 })) : roll).map((st) => {
                const r = rowOf.get(st.code);
                const status = statusOf(mod, r, now);
                const k = rank.get(st.code);
                return (
                  <tr key={st.code} className={r ? "" : "ckd-absent"}>
                    <td>{st.stt || "–"}</td>
                    <td title={`Mã: ${st.code}`}>{st.name}</td>
                    <td><span className={`ckd-status ${status.tone}`}>{status.text}</span></td>
                    <td>{r ? r.attempt : ""}</td>
                    {mod.slots.map((s) => {
                      const it = r?.items[s.id];
                      const p = itemPoints(s.type, it);
                      const [c, t] = !it ? ["", r ? "·" : ""] : p === 1 ? ["ok", "✓"] : it.ok ? ["retry", "½"] : it.revealed ? ["bad", "✗"] : ["try", "…"];
                      return <td key={s.id} className={`cell ${c}${it ? " ckd-click" : ""}`} title={it ? `${it.tries} lần · lần đầu: ${it.first} – bấm để xem bài làm` : "chưa làm"} onClick={it && r ? () => setReview({ slotId: s.id, learnerId: r.learnerId, sampleSeed: 0 }) : undefined}>{t}</td>;
                    })}
                    <td>{r ? (r.complete ? r.score : "…") : ""}</td>
                    <td>{r ? <b>{r.best}</b> : ""}</td>
                    <td>{r && r.best > 0 ? <span title={`Đạt điểm cao nhất lúc ${when(r.bestAt ?? r.updatedAt)}`}>{clock(r.bestAt ?? r.updatedAt)}</span> : ""}</td>
                    <td>{k ? (k <= BONUS_TOP ? <span className="ckd-status bonus">+1 · thứ {k}</span> : <span className="ckd-status doing">thứ {k}</span>) : ""}</td>
                    <td>{r ? <button type="button" className={`ckd-mini ${arm === r.learnerId ? "danger" : ""}`} onClick={() => reset(r.learnerId)}>{arm === r.learnerId ? "Bấm lần nữa để xoá" : "Xoá"}</button> : null}</td>
                  </tr>
                );
              })}
              {current !== OTHER && !roll.length ? <tr><td colSpan={total + 9} className="ckd-empty">Chưa có danh sách lớp {current}. Nhập ở trang Học sinh.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <p className="ckd-key"><span className="cell ok">✓</span> đúng ngay · <span className="cell retry">½</span> sửa rồi đúng · <span className="cell bad">✗</span> xem đáp án · <span className="cell try">…</span> đang làm. “Đang làm” có chấm xanh: em vừa trả lời trong 3 phút qua. Xếp hạng theo điểm cao nhất qua các đề; bằng điểm thì ai đạt sớm hơn (cột “Đạt lúc”) xếp trên. {BONUS_TOP} bạn đầu bảng được +1. Thu bài: đề đang làm của cả lớp được chấm luôn, câu chưa làm tính 0 điểm; học sinh không làm tiếp được cho đến khi cô mở lại.</p>
        {rows.length ? (
          <button type="button" className={`ck-btn ${arm === "*" ? "danger" : ""}`} onClick={() => reset()}>
            {arm === "*" ? `Bấm lần nữa để xoá kết quả module ${mod.order} của MỌI lớp` : "Xoá toàn bộ kết quả module này (mọi lớp)"}
          </button>
        ) : null}
      </section>
      {review ? <ReviewModal mod={mod} review={review} rows={rows} names={new Map(students.map((x) => [x.code, `${String(x.stt).padStart(2, "0")} ${x.name}`]))} onPick={setReview} onClose={() => setReview(null)} /> : null}
    </div>
  );
}

function ReviewModal({ mod, review, rows, names, onPick, onClose }: {
  mod: CheckModule;
  review: { slotId: string; learnerId: string | null; sampleSeed: number };
  rows: Row[];
  names: Map<string, string>;
  onPick: (r: { slotId: string; learnerId: string | null; sampleSeed: number }) => void;
  onClose: () => void;
}) {
  const slot = mod.slots.find((s) => s.id === review.slotId)!;
  const tried = rows.filter((r) => r.items[review.slotId]?.tries).sort((a, b) => (names.get(a.learnerId) ?? a.learnerName).localeCompare(names.get(b.learnerId) ?? b.learnerName, "vi", { numeric: true }));
  const row = review.learnerId ? rows.find((r) => r.learnerId === review.learnerId) : undefined;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="ckr-overlay" role="dialog" aria-modal="true" aria-label={`Câu ${mod.slots.indexOf(slot) + 1}: ${slot.skill}`} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ckr-box">
        <div className="ckr-top">
          <strong>Câu {mod.slots.indexOf(slot) + 1} · {slot.skill}</strong>
          <button type="button" className="ck-btn" onClick={onClose}>Đóng ✕</button>
        </div>
        <div className="ckr-pick" aria-label="Chọn học sinh">
          {tried.map((r) => {
            const it = r.items[review.slotId];
            const p = itemPoints(slot.type, it);
            const tone = p === 1 ? "ok" : it.ok ? "retry" : it.revealed ? "bad" : "try";
            return <button key={r.learnerId} type="button" className={`ckr-chip ${tone} ${r.learnerId === review.learnerId ? "on" : ""}`} onClick={() => onPick({ ...review, learnerId: r.learnerId })}>{names.get(r.learnerId) ?? r.learnerName ?? r.learnerId}</button>;
          })}
          <button type="button" className={`ckr-chip ${!review.learnerId ? "on" : ""}`} onClick={() => onPick({ ...review, learnerId: null, sampleSeed: newSeed() })}>{review.learnerId ? "Đề mẫu" : "Đề mẫu khác ↻"}</button>
        </div>
        {row ? (
          <QuestionReview key={`${row.learnerId}-${review.slotId}`} mod={mod} seed={row.seed} slotId={review.slotId} rec={row.items[review.slotId]} />
        ) : (
          <QuestionReview key={`s${review.sampleSeed}-${review.slotId}`} mod={mod} seed={review.sampleSeed || 1} slotId={review.slotId} />
        )}
      </div>
    </div>
  );
}
