"use client";

import { useCallback, useEffect, useState } from "react";
import { CN6_CHALLENGES, compareSummaries, summarizeRuns, type Cn6ChallengeKey, type Cn6Run, type Cn6Summary } from "@/lib/cn6-challenges";

type Row = { code: string; className: string; runs: Record<string, Cn6Run>; bonus: { delta: number; at: string } | null; updatedAt: string };
type Student = { code: string; name: string; className: string; stt: number };

const ACTIVE_MS = 3 * 60_000;
const clock = (s: string) => new Date(s).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function statusOf(sum: Cn6Summary | null, parts: number, active: boolean) {
  if (!sum) return { text: "Chưa vào", tone: "none" };
  if (sum.completed) return { text: sum.misses ? "✓ Hoàn thành" : "★ Hoàn thành, không sai", tone: "ready" };
  return { text: `Đang làm ${sum.done}/${parts} mục${active ? "" : " · tạm dừng"}`, tone: active ? "doing live" : "doing" };
}

export default function Cn6ChallengeDashboard({ challenge }: { challenge: Cn6ChallengeKey }) {
  const info = CN6_CHALLENGES[challenge];
  const [rows, setRows] = useState<Row[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [klass, setKlass] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [arm, setArm] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/cn6-challenge/teacher?challenge=${challenge}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi tải dữ liệu");
      setRows(data.rows);
      setStudents(data.students ?? []);
      setNow(Date.now());
      setError("");
      setLoadedAt(new Date().toLocaleTimeString("vi-VN"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi tải dữ liệu");
    }
  }, [challenge]);

  useEffect(() => {
    const first = window.setTimeout(load, 0);
    const iv = window.setInterval(load, 5000);
    return () => { window.clearTimeout(first); window.clearInterval(iv); };
  }, [load]);

  const act = async (action: "award" | "revoke" | "delete", code: string, delta?: number) => {
    const key = `${action}:${code}`;
    if (action !== "award" && arm !== key) { setArm(key); window.setTimeout(() => setArm((a) => (a === key ? null : a)), 4000); return; }
    setArm(null);
    setBusy(code);
    setNotice("");
    try {
      const res = await fetch("/api/cn6-challenge/teacher", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, challenge, code, delta }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chưa thực hiện được.");
      const name = students.find((s) => s.code === code)?.name ?? code;
      setNotice(action === "award" ? `Đã cộng +${delta} cho ${name}. Điểm đã vào Sổ lớp, màn hình của em sẽ báo trong vài giây.` : action === "revoke" ? `Đã huỷ điểm cộng của ${name}.` : `Đã xoá kết quả của ${name}.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Chưa thực hiện được.");
    } finally {
      setBusy(null);
    }
  };

  const rowOf = new Map(rows.map((r) => [r.code, r]));
  const classNames = [...new Set(students.map((s) => s.className))].sort((a, b) => a.localeCompare(b, "vi", { numeric: true }));
  const latest = [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const current = klass && classNames.includes(klass) ? klass : latest?.className && classNames.includes(latest.className) ? latest.className : classNames[0] ?? "";

  const list = students.filter((s) => s.className === current).map((s) => {
    const r = rowOf.get(s.code);
    return { s, r, sum: r ? summarizeRuns(r.runs, info.parts) : null };
  });
  const tried = list.filter((x) => x.sum).sort((a, b) => compareSummaries(a.sum!, b.sum!) || a.s.stt - b.s.stt);
  const absent = list.filter((x) => !x.sum).sort((a, b) => a.s.stt - b.s.stt);
  // Hạng chỉ tính cho em đã hoàn thành; bằng số lần sai thì cùng hạng.
  const rankOf = new Map<string, number>();
  tried.filter((x) => x.sum!.completed).forEach((x, i, arr) => {
    const prev = arr[i - 1];
    rankOf.set(x.s.code, prev && prev.sum!.misses === x.sum!.misses ? rankOf.get(prev.s.code)! : i + 1);
  });
  const completed = tried.filter((x) => x.sum!.completed).length;
  const perfect = tried.filter((x) => x.sum!.completed && x.sum!.misses === 0).length;
  const awarded = tried.filter((x) => x.r?.bonus).length;
  const live = tried.filter((x) => now - Date.parse(x.r!.updatedAt) < ACTIVE_MS && !x.sum!.completed).length;

  return (
    <div className="ckd">
      <section className="ck-card ckd-filters">
        <div className="ckd-modules" role="tablist" aria-label="Chọn lớp">
          {classNames.map((name) => {
            const n = rows.filter((r) => r.className === name).length;
            return <button key={name} type="button" role="tab" aria-selected={name === current} className={`ckd-tab ${name === current ? "on" : ""}`} onClick={() => setKlass(name)}>{name}{n ? ` · ${n}` : ""}</button>;
          })}
        </div>
        <div className="ckd-row"><span /><span className="ckd-time">{error ? <span className="ck-err">{error}</span> : loadedAt ? `Cập nhật ${loadedAt}` : "Đang tải…"}</span></div>
      </section>

      <section className="ckd-kpis">
        <div><strong>{tried.length}/{list.length}</strong><span>học sinh đã vào làm{live ? ` · ${live} đang làm` : ""}</span></div>
        <div><strong>{completed}</strong><span>hoàn thành cả {info.parts} mục</span></div>
        <div className="good"><strong>{perfect}</strong><span>hoàn thành không sai lần nào</span></div>
        <div className="warn"><strong>{awarded}</strong><span>em đã được cộng điểm</span></div>
      </section>

      <section className="ck-card">
        <h2 className="ckd-h">Lớp {current || "–"}: xếp theo kết quả (ít sai nhất ở trên)</h2>
        {notice ? <p className="ckd-notice" role="status">{notice}</p> : null}
        <div className="ckd-table-wrap">
          <table className="ckd-table ckd-roll">
            <thead>
              <tr><th>Hạng</th><th>STT</th><th>Học sinh</th><th>Trạng thái</th><th title="Tổng số lần sai đến khi hoàn thành lần đầu, tính cả các lượt bỏ dở">Số lần sai</th><th title="Số lần bấm làm lại hoặc mở lại trang trước khi hoàn thành">Làm lại</th><th>Xong lúc</th><th>Điểm cộng</th><th /></tr>
            </thead>
            <tbody>
              {[...tried, ...absent].map(({ s, r, sum }) => {
                const active = r ? now - Date.parse(r.updatedAt) < ACTIVE_MS : false;
                const st = statusOf(sum, info.parts, active);
                const k = rankOf.get(s.code);
                return (
                  <tr key={s.code} className={sum ? "" : "ckd-absent"}>
                    <td>{k ? <b>{k}</b> : ""}</td>
                    <td>{s.stt || "–"}</td>
                    <td title={`Mã: ${s.code}`}>{s.name}</td>
                    <td><span className={`ckd-status ${st.tone}`}>{st.text}</span></td>
                    <td>{sum ? <b className={sum.misses ? "" : "cn6c-zero"}>{sum.misses}</b> : ""}</td>
                    <td>{sum ? sum.restarts : ""}</td>
                    <td>{sum?.finishedAt ? clock(sum.finishedAt) : ""}</td>
                    <td className="cn6c-bonus">
                      {r?.bonus ? (
                        <>
                          <span className="ckd-status bonus">✓ Đã cộng +{r.bonus.delta}</span>{" "}
                          <button type="button" className={`ckd-mini ${arm === `revoke:${s.code}` ? "danger" : ""}`} disabled={busy === s.code} onClick={() => act("revoke", s.code)}>{arm === `revoke:${s.code}` ? "Bấm lần nữa để huỷ" : "Huỷ"}</button>
                        </>
                      ) : sum ? (
                        <>
                          <button type="button" className="ck-btn primary cn6c-plus" disabled={busy === s.code} onClick={() => act("award", s.code, 1)}>+1</button>{" "}
                          <button type="button" className="ck-btn cn6c-plus" disabled={busy === s.code} onClick={() => act("award", s.code, 2)}>+2</button>
                        </>
                      ) : null}
                    </td>
                    <td>{r ? <button type="button" className={`ckd-mini ${arm === `delete:${s.code}` ? "danger" : ""}`} disabled={busy === s.code} onClick={() => act("delete", s.code)}>{arm === `delete:${s.code}` ? "Bấm lần nữa để xoá" : "Xoá"}</button> : null}</td>
                  </tr>
                );
              })}
              {!list.length ? <tr><td colSpan={9} className="ckd-empty">{current ? `Chưa có danh sách lớp ${current}.` : "Chưa có danh sách lớp 6."} Nhập ở trang Học sinh.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <p className="ckd-key">Số lần sai tính đến lần đầu tiên em hoàn thành cả {info.parts} mục, cộng cả những lượt em bỏ dở rồi làm lại, nên làm lại không xoá được lỗi sai. Bằng số lần sai thì ai xong sớm hơn xếp trên. Bấm +1 hoặc +2: điểm vào cột điểm tích cực của Sổ lớp (tuần hiện tại, lí do “{info.title}”) và màn hình của em báo đã được cộng điểm. Huỷ ở đây hoặc xoá dòng đó ở Sổ lớp đều gỡ điểm. Chỉ theo dõi được khi học sinh đăng nhập trên web.</p>
      </section>
    </div>
  );
}
