"use client";

import { useCallback, useEffect, useState } from "react";
import { QTYPE_LABEL, itemPoints, type AttemptItems } from "@/lib/cn8-checks";
import { checkModules } from "@/lib/cn8-modules";

type Row = { learnerId: string; learnerName: string; attempt: number; items: AttemptItems; score: number; complete: boolean; best: number; passedAt: string | null; updatedAt: string };
type Count = { moduleKey: string; count: number; passed: number };

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const when = (s: string) => new Date(s).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function CheckDashboard({ initialModule }: { initialModule?: string } = {}) {
  const modules = checkModules;
  const [moduleKey, setModuleKey] = useState(modules.find((m) => m.key === initialModule)?.key ?? modules[0].key);
  const [rows, setRows] = useState<Row[]>([]);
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

      <section className="ckd-kpis">
        <div><strong>{rows.length}</strong><span>học sinh đã vào làm</span></div>
        <div><strong>{finished.length}</strong><span>đã làm xong ít nhất 1 đề</span></div>
        <div className="good"><strong>{passed.length}</strong><span>đạt điểm cộng (đúng hết {total}/{total})</span></div>
        <div className="warn"><strong>{avgBest}</strong><span>điểm cao nhất trung bình /100</span></div>
      </section>

      {weakest.length ? (
        <section className="ck-card ckd-alert">
          <strong>Nên giảng lại trước khi thực hành:</strong>
          <ul>{weakest.map((x) => <li key={x.s.id}>Câu {mod.slots.indexOf(x.s) + 1} – {x.s.skill}: chỉ {pct(x.full, x.n)}% đúng ngay.</li>)}</ul>
        </section>
      ) : null}

      <section className="ck-card">
        <h2 className="ckd-h">Từng câu hỏi (đề hiện tại của mỗi học sinh)</h2>
        <div className="ckd-qs">
          {stats.map((x, i) => (
            <article key={x.s.id} className="ckd-q">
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
        <h2 className="ckd-h">Từng học sinh</h2>
        <div className="ckd-table-wrap">
          <table className="ckd-table">
            <thead>
              <tr>
                <th>Học sinh</th><th>Đề số</th>
                {mod.slots.map((s, i) => <th key={s.id} title={s.skill}>{i + 1}</th>)}
                <th>Điểm đề</th><th>Cao nhất</th><th>Điểm cộng</th><th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.learnerId}>
                  <td title={`Mã Canvas: ${r.learnerId}`}>{r.learnerName || r.learnerId}</td>
                  <td>{r.attempt}</td>
                  {mod.slots.map((s) => {
                    const it = r.items[s.id];
                    const p = itemPoints(s.type, it);
                    const [c, t] = !it ? ["", "·"] : p === 1 ? ["ok", "✓"] : it.ok ? ["retry", "½"] : it.revealed ? ["bad", "✗"] : ["try", "…"];
                    return <td key={s.id} className={`cell ${c}`} title={it ? `${it.tries} lần · lần đầu: ${it.first}` : "chưa làm"}>{t}</td>;
                  })}
                  <td>{r.complete ? r.score : "…"}</td>
                  <td><b>{r.best}</b></td>
                  <td>{r.passedAt ? <span className="ckd-status ready">✓ {when(r.passedAt)}</span> : <span className="ckd-status doing">chưa</span>}</td>
                  <td><button type="button" className={`ckd-mini ${arm === r.learnerId ? "danger" : ""}`} onClick={() => reset(r.learnerId)}>{arm === r.learnerId ? "Bấm lần nữa để xoá" : "Xoá"}</button></td>
                </tr>
              ))}
              {!rows.length ? <tr><td colSpan={total + 6} className="ckd-empty">Chưa có học sinh nào làm module này qua Canvas.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <p className="ckd-key"><span className="cell ok">✓</span> đúng ngay · <span className="cell retry">½</span> sửa rồi đúng · <span className="cell bad">✗</span> xem đáp án · <span className="cell try">…</span> đang làm. Điểm gửi Canvas = điểm cao nhất (0–100); trạng thái “passed” khi đúng hết.</p>
        {rows.length ? (
          <button type="button" className={`ck-btn ${arm === "*" ? "danger" : ""}`} onClick={() => reset()}>
            {arm === "*" ? `Bấm lần nữa để xoá toàn bộ kết quả module ${mod.order}` : "Xoá toàn bộ kết quả module này"}
          </button>
        ) : null}
      </section>
    </div>
  );
}
