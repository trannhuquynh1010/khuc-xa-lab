"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { readyThreshold, type AttemptItems, type CheckModule } from "@/lib/cn8-checks";

type Row = { className: string; studentNumber: number; studentName: string; items: AttemptItems; answered: number; firstCorrect: number; solved: number; updatedAt: string };
type ClassCount = { className: string; moduleKey: string; count: number };

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export default function CheckDashboard({ modules }: { modules: CheckModule[] }) {
  const [moduleKey, setModuleKey] = useState(modules[0].key);
  const [className, setClassName] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [classes, setClasses] = useState<ClassCount[]>([]);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState<string>("");
  const [armReset, setArmReset] = useState(false);
  const mod = modules.find((m) => m.key === moduleKey) ?? modules[0];

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/cn8-checks/teacher?${new URLSearchParams({ module: moduleKey, className })}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi tải dữ liệu");
      setClasses(data.classes);
      setRows(data.rows);
      setError("");
      setLoadedAt(new Date().toLocaleTimeString("vi-VN"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi tải dữ liệu");
    }
  }, [moduleKey, className]);

  useEffect(() => {
    const first = window.setTimeout(load, 0);
    const iv = window.setInterval(load, 5000);
    return () => { window.clearTimeout(first); window.clearInterval(iv); };
  }, [load]);

  const classNames = useMemo(() => [...new Set(classes.map((c) => c.className))].sort(), [classes]);
  useEffect(() => {
    if (!className && classNames.length) {
      const t = window.setTimeout(() => setClassName(classNames[0]), 0);
      return () => window.clearTimeout(t);
    }
  }, [className, classNames]);

  const total = mod.questions.length;
  const need = readyThreshold(total);
  const finished = rows.filter((r) => r.solved === total);
  const readyCount = finished.filter((r) => r.firstCorrect >= need).length;

  const stats = mod.questions.map((q) => {
    const recs = rows.map((r) => r.items[q.id]).filter((r) => r && r.tries > 0);
    const first = recs.filter((r) => r.firstOk).length;
    const later = recs.filter((r) => !r.firstOk && r.ok).length;
    const shown = recs.filter((r) => r.revealed).length;
    const wrong = new Map<string, number>();
    for (const r of recs) if (!r.firstOk && r.first) wrong.set(r.first, (wrong.get(r.first) ?? 0) + 1);
    const topWrong = [...wrong.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    return { q, n: recs.length, first, later, shown, topWrong };
  });
  const weakest = stats.filter((s) => s.n >= 3).sort((a, b) => a.first / a.n - b.first / b.n).slice(0, 3).filter((s) => s.first / s.n < 0.7);

  const reset = async () => {
    if (!armReset) { setArmReset(true); window.setTimeout(() => setArmReset(false), 4000); return; }
    setArmReset(false);
    await fetch(`/api/cn8-checks/teacher?${new URLSearchParams({ module: moduleKey, className })}`, { method: "DELETE" });
    void load();
  };

  return (
    <div className="ckd">
      <section className="ck-card ckd-filters">
        <div className="ckd-modules" role="tablist" aria-label="Chọn module">
          {modules.map((m) => (
            <button key={m.key} type="button" role="tab" aria-selected={m.key === moduleKey} className={`ckd-tab ${m.key === moduleKey ? "on" : ""}`} onClick={() => setModuleKey(m.key)}>
              <b>{m.order}</b> {m.short}
            </button>
          ))}
        </div>
        <div className="ckd-row">
          <label>Lớp
            <select value={className} onChange={(e) => setClassName(e.target.value)}>
              {!classNames.length ? <option value="">— chưa có lớp nào làm —</option> : null}
              {classNames.map((c) => <option key={c} value={c}>{c} ({classes.filter((x) => x.className === c && x.moduleKey === moduleKey).reduce((s, x) => s + x.count, 0)} HS làm module này)</option>)}
            </select>
          </label>
          <span className="ckd-link">Link cho học sinh: <code>/cong-nghe-8/kiem-tra-nhanh/{mod.key}</code></span>
          <span className="ckd-time">{error ? <span className="ck-err">{error}</span> : loadedAt ? `Cập nhật ${loadedAt}` : "Đang tải…"}</span>
        </div>
      </section>

      <section className="ckd-kpis">
        <div><strong>{rows.length}</strong><span>học sinh đã vào làm</span></div>
        <div><strong>{finished.length}</strong><span>đã làm xong {total} câu</span></div>
        <div className="good"><strong>{readyCount}</strong><span>sẵn sàng (đúng ngay ≥ {need}/{total})</span></div>
        <div className="warn"><strong>{finished.length - readyCount}</strong><span>cần nhắc lại trước khi vẽ</span></div>
      </section>

      {weakest.length ? (
        <section className="ck-card ckd-alert">
          <strong>Nên giảng lại trước khi thực hành:</strong>
          <ul>{weakest.map((s) => <li key={s.q.id}>Câu {mod.questions.indexOf(s.q) + 1} – {s.q.skill}: chỉ {pct(s.first, s.n)}% đúng ngay.</li>)}</ul>
        </section>
      ) : null}

      <section className="ck-card">
        <h2 className="ckd-h">Từng câu hỏi</h2>
        <div className="ckd-qs">
          {stats.map((s, i) => (
            <article key={s.q.id} className="ckd-q">
              <header><b>Câu {i + 1}</b><span>{s.q.skill}</span><em>{s.n} HS</em></header>
              <p>{s.q.prompt}</p>
              <div className="ckd-bar" aria-label={`Đúng ngay ${pct(s.first, s.n)}%, đúng sau khi sửa ${pct(s.later, s.n)}%`}>
                <i className="first" style={{ width: `${pct(s.first, s.n)}%` }} />
                <i className="later" style={{ width: `${pct(s.later, s.n)}%` }} />
                <i className="shown" style={{ width: `${pct(s.shown, s.n)}%` }} />
              </div>
              <div className="ckd-legend">
                <span className="first">Đúng ngay {pct(s.first, s.n)}%</span>
                <span className="later">Sửa rồi đúng {pct(s.later, s.n)}%</span>
                <span className="shown">Phải xem đáp án {pct(s.shown, s.n)}%</span>
              </div>
              {s.topWrong.length ? (
                <ul className="ckd-wrong">
                  {s.topWrong.map(([a, n]) => <li key={a}><b>{n}</b> {a}</li>)}
                </ul>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <section className="ck-card">
        <h2 className="ckd-h">Từng học sinh</h2>
        <div className="ckd-table-wrap">
          <table className="ckd-table">
            <thead>
              <tr>
                <th>STT</th><th>Họ tên</th>
                {mod.questions.map((q, i) => <th key={q.id} title={q.skill}>{i + 1}</th>)}
                <th>Đúng ngay</th><th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const done = r.solved === total;
                const ok = r.firstCorrect >= need;
                return (
                  <tr key={r.studentNumber}>
                    <td>{r.studentNumber}</td>
                    <td>{r.studentName || "—"}</td>
                    {mod.questions.map((q) => {
                      const it = r.items[q.id];
                      const [c, t] = !it ? ["", "·"] : it.firstOk ? ["ok", "✓"] : it.ok ? ["retry", "↻"] : it.revealed ? ["bad", "✗"] : ["try", "…"];
                      return <td key={q.id} className={`cell ${c}`} title={it ? `${it.tries} lần · lần đầu: ${it.first}` : "chưa làm"}>{t}</td>;
                    })}
                    <td><b>{r.firstCorrect}</b>/{total}</td>
                    <td><span className={`ckd-status ${!done ? "doing" : ok ? "ready" : "help"}`}>{!done ? `đang làm (${r.solved}/${total})` : ok ? "Sẵn sàng" : "Cần kèm"}</span></td>
                  </tr>
                );
              })}
              {!rows.length ? <tr><td colSpan={total + 4} className="ckd-empty">Chưa có học sinh nào của lớp này làm module này.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <p className="ckd-key"><span className="cell ok">✓</span> đúng ngay · <span className="cell retry">↻</span> sửa rồi đúng · <span className="cell bad">✗</span> phải xem đáp án · <span className="cell try">…</span> đang làm</p>
        {className ? (
          <button type="button" className={`ck-btn ${armReset ? "danger" : ""}`} onClick={reset}>
            {armReset ? `Bấm lần nữa để xoá kết quả ${className} – module ${mod.order}` : "Xoá kết quả lớp này (cho làm lại)"}
          </button>
        ) : null}
      </section>
    </div>
  );
}
