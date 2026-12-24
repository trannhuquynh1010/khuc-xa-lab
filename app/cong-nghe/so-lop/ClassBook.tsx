"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ATTEND,
  ATTEND_ORDER,
  CB_SUBJECTS,
  CB_WEEKS,
  POINT_PRESETS,
  REDEEM_COST,
  REDEEM_MAX,
  canRedeem,
  defaultWeek,
  displayNames,
  milestone,
  summarizePoints,
  weekRange,
  type AttendStatus,
  type CbAttend,
  type CbPoint,
  type CbStudent,
} from "@/lib/cn-classbook";

type Book = { students: CbStudent[]; attendance: CbAttend[]; points: CbPoint[] };
type Tab = "lesson" | "attend" | "points" | "board" | "roster";

const TABS: { key: Tab; label: string }[] = [
  { key: "lesson", label: "Buổi học" },
  { key: "attend", label: "Tổng hợp điểm danh" },
  { key: "points", label: "Điểm tích cực" },
  { key: "board", label: "Bảng vinh danh" },
  { key: "roster", label: "Danh sách lớp" },
];

const SHORT: Record<string, string> = {
  "Hoàn thành tốt nhiệm vụ": "Nhiệm vụ",
  "Phát biểu / hỗ trợ nhóm": "Phát biểu",
  "Sản phẩm nổi bật": "Sản phẩm",
  "Nhắc nhở": "Nhắc nhở",
  "Thiếu chuẩn bị / chưa hoàn thành": "Thiếu chuẩn bị",
};

function signed(n: number) {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob(["\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function api(body: Record<string, unknown>) {
  const res = await fetch("/api/cn-classbook", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Chưa lưu được, thử lại.");
  return data;
}

export default function ClassBook({ initialClass }: { initialClass?: string }) {
  const [className, setClassName] = useState<string>(initialClass ?? "8A1");
  const [week, setWeek] = useState<number>(() => defaultWeek());
  const [tab, setTab] = useState<Tab>("lesson");
  const [book, setBook] = useState<Book | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loadedFor, setLoadedFor] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const loadId = useRef(0);
  // Gửi lần lượt từng thao tác để máy chủ nhận đúng thứ tự giáo viên bấm.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const send = useCallback((body: Record<string, unknown>) => {
    const next = queue.current.catch(() => undefined).then(() => api(body));
    queue.current = next;
    return next;
  }, []);

  useEffect(() => {
    if (initialClass) return;
    const saved = localStorage.getItem("cn-classbook:class");
    // Đọc lớp đã chọn lần trước sau khi trang hiện ra, tránh lệch với bản dựng trên máy chủ.
    if (saved && CB_SUBJECTS.some((s) => (s.classes as readonly string[]).includes(saved))) Promise.resolve().then(() => setClassName(saved));
  }, [initialClass]);

  const load = useCallback(async (cls: string) => {
    const id = ++loadId.current;
    try {
      const res = await fetch(`/api/cn-classbook?class=${encodeURIComponent(cls)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Chưa tải được sổ lớp.");
      if (id !== loadId.current) return;
      setBook(data.book);
      setLoadedFor(cls);
      setCounts(data.counts ?? {});
      setError("");
    } catch (e) {
      if (id === loadId.current) setError(e instanceof Error ? e.message : "Chưa tải được sổ lớp.");
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => load(className), 0);
    return () => window.clearTimeout(t);
  }, [className, load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const fail = useCallback(
    (e: unknown) => {
      setToast(e instanceof Error ? e.message : "Chưa lưu được.");
      load(className);
    },
    [className, load],
  );

  const loading = loadedFor !== className;
  const students = useMemo(() => (book?.students ?? []).filter((s) => s.active), [book]);
  const attendMap = useMemo(() => new Map((book?.attendance ?? []).map((a) => [`${a.week}|${a.code}`, a.status])), [book]);
  const pointsBy = useMemo(() => {
    const m = new Map<string, CbPoint[]>();
    for (const p of book?.points ?? []) m.set(p.code, [...(m.get(p.code) ?? []), p]);
    return m;
  }, [book]);
  const summaries = useMemo(() => new Map(students.map((s) => [s.code, summarizePoints(pointsBy.get(s.code) ?? [])])), [students, pointsBy]);

  // ---------- thao tác ----------

  const setStatus = (codes: string[], status: AttendStatus | null, w = week) => {
    if (!book || !codes.length) return;
    const set = new Set(codes);
    setBook((b) =>
      b
        ? {
            ...b,
            attendance: [
              ...b.attendance.filter((a) => !(a.week === w && set.has(a.code))),
              ...(status ? codes.map((code) => ({ week: w, code, status })) : []),
            ],
          }
        : b,
    );
    send({ action: "attend", className, week: w, codes, status }).catch(fail);
  };

  const givePoint = (code: string, delta: number, reason: string) => {
    if (!book) return;
    const temp: CbPoint = { id: `tmp-${Math.random()}`, week, code, delta, reason, kind: "award", createdAt: new Date().toISOString() };
    setBook((b) => (b ? { ...b, points: [...b.points, temp] } : b));
    send({ action: "point", className, week, code, delta, reason })
      .then((d) => setBook((b) => (b ? { ...b, points: b.points.map((p) => (p.id === temp.id ? d.point : p)) } : b)))
      .catch(fail);
  };

  const removePoint = (p: CbPoint) => {
    if (p.id.startsWith("tmp-")) return;
    setBook((b) => (b ? { ...b, points: b.points.filter((x) => x.id !== p.id) } : b));
    send({ action: "unpoint", className, id: p.id }).catch(fail);
  };

  const redeem = (code: string) => {
    send({ action: "redeem", className, week, code })
      .then((d) => {
        setBook((b) => (b ? { ...b, points: [...b.points, d.point] } : b));
        setToast("Đã quy đổi 1 điểm chính thức.");
      })
      .catch(fail);
  };

  const subject = CB_SUBJECTS.find((s) => (s.classes as readonly string[]).includes(className)) ?? CB_SUBJECTS[0];

  return (
    <div className="cb-root">
      <section className="ck-card cb-bar">
        <div className="cb-subjects">
          {CB_SUBJECTS.map((s) => (
            <div key={s.key} className="cb-subject">
              <span className="cb-subject-name">{s.label}</span>
              <div className="ckd-modules">
                {s.classes.map((c) => (
                  <button key={c} type="button" className={`ckd-tab${c === className ? " on" : ""}`} aria-pressed={c === className} onClick={() => { setClassName(c); setOpen(null); localStorage.setItem("cn-classbook:class", c); }}>
                    {c}
                    <small> {counts[c] ?? 0}</small>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <nav className="cb-tabs" aria-label="Chức năng">
          {TABS.map((t) => (
            <button key={t.key} type="button" className={`cb-tab${tab === t.key ? " active" : ""}`} aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </nav>
      </section>

      {error ? <p className="ck-err" role="alert">{error}</p> : null}
      {toast ? <p className="cb-toast" role="status">{toast}</p> : null}

      {tab === "roster" ? (
        <RosterPanel className={className} counts={counts} students={students} />
      ) : loading ? (
        <p className="ckd-empty">Đang tải…</p>
      ) : !students.length ? (
        <section className="ck-card">
          <p>Lớp {className} chưa có danh sách học sinh.</p>
          <a className="ck-btn primary" href="/giao-vien/hoc-sinh">Nhập danh sách ở trang Học sinh →</a>
        </section>
      ) : tab === "lesson" ? (
        <LessonPanel
          className={className}
          week={week}
          setWeek={setWeek}
          students={students}
          attendMap={attendMap}
          pointsBy={pointsBy}
          summaries={summaries}
          open={open}
          setOpen={setOpen}
          setStatus={setStatus}
          givePoint={givePoint}
          removePoint={removePoint}
          redeem={redeem}
        />
      ) : tab === "attend" ? (
        <AttendPanel className={className} subject={subject.label} students={students} attendMap={attendMap} setStatus={setStatus} />
      ) : tab === "points" ? (
        <PointsPanel className={className} students={students} summaries={summaries} redeem={redeem} openStudent={(c) => { setOpen(c); setTab("lesson"); }} />
      ) : (
        <BoardPanel className={className} subject={subject.label} students={students} summaries={summaries} />
      )}
    </div>
  );
}

// ---------- Buổi học: điểm danh + cộng điểm ----------

type Summaries = Map<string, ReturnType<typeof summarizePoints>>;

function LessonPanel(props: {
  className: string;
  week: number;
  setWeek: (w: number) => void;
  students: CbStudent[];
  attendMap: Map<string, AttendStatus>;
  pointsBy: Map<string, CbPoint[]>;
  summaries: Summaries;
  open: string | null;
  setOpen: (c: string | null) => void;
  setStatus: (codes: string[], s: AttendStatus | null) => void;
  givePoint: (code: string, delta: number, reason: string) => void;
  removePoint: (p: CbPoint) => void;
  redeem: (code: string) => void;
}) {
  const { className, week, setWeek, students, attendMap, pointsBy, summaries, open, setOpen, setStatus, givePoint, removePoint, redeem } = props;
  const [custom, setCustom] = useState<{ code: string; delta: string; reason: string } | null>(null);
  const status = (code: string) => attendMap.get(`${week}|${code}`);
  const tally = ATTEND_ORDER.map((k) => ({ k, n: students.filter((s) => status(s.code) === k).length }));
  const unmarked = students.filter((s) => !status(s.code));
  const weekPoints = students.reduce((sum, s) => sum + (pointsBy.get(s.code) ?? []).filter((p) => p.week === week && p.kind === "award").length, 0);
  const r = weekRange(week);

  return (
    <section className="ck-card cb-lesson">
      <div className="cb-weeks" role="group" aria-label="Chọn tuần">
        {CB_WEEKS.map((w) => {
          const done = students.some((s) => attendMap.has(`${w}|${s.code}`));
          return (
            <button key={w} type="button" className={`cb-week${w === week ? " active" : ""}${done ? " done" : ""}`} aria-pressed={w === week} onClick={() => setWeek(w)} title={`Tuần ${w}: ${weekRange(w).from}–${weekRange(w).to}`}>
              <b>T{w}</b>
              <small>{weekRange(w).from}</small>
            </button>
          );
        })}
      </div>

      <div className="cb-lesson-head">
        <h2>
          {className} · Tuần {week} <small>({r.from} – {r.to})</small>
        </h2>
        <div className="cb-tally">
          {tally.map(({ k, n }) => (
            <span key={k} className={`cb-pill ${ATTEND[k].tone}`}>{ATTEND[k].label}: {n}</span>
          ))}
          <span className="cb-pill none">Chưa điểm danh: {unmarked.length}</span>
          <span className="cb-pill pts">Lượt ghi điểm: {weekPoints}</span>
        </div>
        {unmarked.length ? (
          <button type="button" className="ck-btn primary" onClick={() => setStatus(unmarked.map((s) => s.code), "P")}>
            ✓ {unmarked.length === students.length ? "Cả lớp có mặt" : `${unmarked.length} em còn lại có mặt`}
          </button>
        ) : null}
        <p className="ckd-key">
          Bấm “Cả lớp có mặt” rồi chỉnh các em vắng/muộn. Nút điểm:
          {POINT_PRESETS.map((p) => ` ${signed(p.delta)} ${p.reason};`)} “±” để nhập số điểm và lí do khác. Bấm tên để xem toàn bộ lịch sử.
        </p>
      </div>

      <ol className="cb-list">
        {students.map((s) => {
          const st = status(s.code);
          const sum = summaries.get(s.code)!;
          const m = milestone(sum.balance);
          const todays = (pointsBy.get(s.code) ?? []).filter((p) => p.week === week);
          const isOpen = open === s.code;
          return (
            <li key={s.code} className={`cb-row${st === "E" || st === "A" ? " away" : ""}${isOpen ? " open" : ""}`}>
              <span className="cb-stt">{s.stt}</span>
              <button type="button" className="cb-name" onClick={() => setOpen(isOpen ? null : s.code)} aria-expanded={isOpen}>
                <strong>{s.name}</strong>
                <span className={`cb-bal ${m.tone}`} title={m.label}>
                  {m.icon} {sum.balance}
                  {sum.redeemed ? <em> · đã đổi {sum.redeemed}</em> : null}
                </span>
              </button>
              <div className="cb-att" role="group" aria-label={`Điểm danh ${s.name}`}>
                {ATTEND_ORDER.map((k) => (
                  <button key={k} type="button" className={`cb-att-btn ${ATTEND[k].tone}${st === k ? " on" : ""}`} aria-pressed={st === k} title={ATTEND[k].label} onClick={() => setStatus([s.code], st === k ? null : k)}>
                    {k === "P" ? "Có mặt" : k === "L" ? "Muộn" : k === "E" ? "Phép" : "K.phép"}
                  </button>
                ))}
              </div>
              <div className="cb-pts" role="group" aria-label={`Điểm ${s.name}`}>
                {POINT_PRESETS.map((p) => (
                  <button key={p.reason} type="button" className={`cb-pt ${p.delta > 0 ? "plus" : "minus"}`} title={p.reason} onClick={() => givePoint(s.code, p.delta, p.reason)}>
                    {signed(p.delta)} <small>{SHORT[p.reason]}</small>
                  </button>
                ))}
                <button type="button" className="cb-pt other" title="Số điểm và lí do khác" onClick={() => setCustom(custom?.code === s.code ? null : { code: s.code, delta: "1", reason: "" })}>±</button>
              </div>
              {todays.length ? (
                <div className="cb-today">
                  {todays.map((p) => (
                    <button key={p.id} type="button" className={`cb-chip ${p.delta > 0 ? "plus" : "minus"}`} title="Bấm để xoá lượt này" onClick={() => removePoint(p)}>
                      {signed(p.delta)} {SHORT[p.reason] ?? p.reason} <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {custom?.code === s.code ? (
                <form
                  className="cb-custom"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = Number(custom.delta);
                    if (!Number.isInteger(d) || d === 0 || Math.abs(d) > 10) return;
                    givePoint(s.code, d, custom.reason.trim() || (d > 0 ? "Điểm cộng" : "Điểm trừ"));
                    setCustom(null);
                  }}
                >
                  <label>Điểm<input type="number" min={-10} max={10} step={1} value={custom.delta} onChange={(e) => setCustom({ ...custom, delta: e.target.value })} /></label>
                  <label className="grow">Lí do<input type="text" maxLength={120} value={custom.reason} placeholder="VD: Trả lời câu hỏi khó" onChange={(e) => setCustom({ ...custom, reason: e.target.value })} autoFocus /></label>
                  <button type="submit" className="ck-btn primary">Ghi</button>
                </form>
              ) : null}
              {isOpen ? <History points={pointsBy.get(s.code) ?? []} sum={sum} onRemove={removePoint} onRedeem={() => redeem(s.code)} /> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function History({ points, sum, onRemove, onRedeem }: { points: CbPoint[]; sum: ReturnType<typeof summarizePoints>; onRemove: (p: CbPoint) => void; onRedeem: () => void }) {
  return (
    <div className="cb-history">
      <p>
        Cộng <b>{sum.plus}</b> · Trừ <b>{sum.minus}</b> · Đã đổi <b>{sum.redeemed}</b>/{REDEEM_MAX} điểm chính thức · Hiện có <b>{sum.balance}</b>
        {canRedeem(sum) ? (
          <button type="button" className="ck-btn primary cb-redeem" onClick={onRedeem}>🏆 Đổi {REDEEM_COST} điểm → 1 điểm chính thức</button>
        ) : null}
      </p>
      {points.length ? (
        <ul>
          {[...points].reverse().map((p) => (
            <li key={p.id}>
              <span className="cb-hw">T{p.week}</span>
              <span className={p.delta > 0 ? "plus" : "minus"}>{signed(p.delta)}</span>
              <span className="grow">{p.reason}</span>
              <time>{new Date(p.createdAt).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</time>
              <button type="button" className="ckd-mini" onClick={() => onRemove(p)}>Xoá</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ckd-key">Chưa có lượt ghi điểm nào.</p>
      )}
    </div>
  );
}

// ---------- Tổng hợp điểm danh ----------

function AttendPanel({ className, subject, students, attendMap, setStatus }: { className: string; subject: string; students: CbStudent[]; attendMap: Map<string, AttendStatus>; setStatus: (codes: string[], s: AttendStatus | null, w?: number) => void }) {
  const cycle = (code: string, w: number) => {
    const cur = attendMap.get(`${w}|${code}`);
    const i = cur ? ATTEND_ORDER.indexOf(cur) : -1;
    setStatus([code], i + 1 < ATTEND_ORDER.length ? ATTEND_ORDER[i + 1] : null, w);
  };
  const count = (code: string, k: AttendStatus) => CB_WEEKS.filter((w) => attendMap.get(`${w}|${code}`) === k).length;
  const held = CB_WEEKS.filter((w) => students.some((s) => attendMap.has(`${w}|${s.code}`)));

  const exportCsv = () => {
    downloadCsv(`DiemDanh_${className}_HK2.csv`, [
      [`ĐIỂM DANH ${subject.toUpperCase()} – LỚP ${className} – HỌC KÌ II`],
      ["STT", "Họ và tên", ...CB_WEEKS.map((w) => `T${w} (${weekRange(w).from})`), "Có mặt", "Muộn", "Vắng P", "Vắng K"],
      ...students.map((s) => [
        s.stt,
        s.name,
        ...CB_WEEKS.map((w) => {
          const st = attendMap.get(`${w}|${s.code}`);
          return st ? ATTEND[st].short : "";
        }),
        count(s.code, "P"),
        count(s.code, "L"),
        count(s.code, "E"),
        count(s.code, "A"),
      ]),
      [],
      ["Kí hiệu: ✓ có mặt, M đi muộn, P vắng có phép, K vắng không phép"],
    ]);
  };

  return (
    <section className="ck-card">
      <div className="ckd-row">
        <h2 className="ckd-h">Điểm danh {className}: đã điểm danh {held.length}/{CB_WEEKS.length} buổi</h2>
        <button type="button" className="ck-btn ckd-time" onClick={exportCsv}>⬇ Tải file Excel (CSV)</button>
      </div>
      <p className="ckd-key">Bấm vào ô để đổi: trống → ✓ có mặt → M muộn → P vắng có phép → K vắng không phép → trống.</p>
      <div className="ckd-table-wrap">
        <table className="ckd-table cb-grid">
          <thead>
            <tr>
              <th>STT</th>
              <th className="cb-left">Họ và tên</th>
              {CB_WEEKS.map((w) => (
                <th key={w} title={`${weekRange(w).from}–${weekRange(w).to}`}>T{w}</th>
              ))}
              <th>Muộn</th>
              <th>P</th>
              <th>K</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.code}>
                <td>{s.stt}</td>
                <td className="cb-left">{s.name}</td>
                {CB_WEEKS.map((w) => {
                  const st = attendMap.get(`${w}|${s.code}`);
                  return (
                    <td key={w} className="cb-cell">
                      <button type="button" className={st ? ATTEND[st].tone : "none"} title={st ? ATTEND[st].label : "Chưa điểm danh"} onClick={() => cycle(s.code, w)}>
                        {st ? ATTEND[st].short : "·"}
                      </button>
                    </td>
                  );
                })}
                <td>{count(s.code, "L") || ""}</td>
                <td>{count(s.code, "E") || ""}</td>
                <td className={count(s.code, "A") ? "cb-warn" : ""}>{count(s.code, "A") || ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td className="cb-left">Có mặt / sĩ số</td>
              {CB_WEEKS.map((w) => {
                const n = students.filter((s) => {
                  const st = attendMap.get(`${w}|${s.code}`);
                  return st === "P" || st === "L";
                }).length;
                return <td key={w}>{held.includes(w) ? n : ""}</td>;
              })}
              <td colSpan={3}>{students.length} HS</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

// ---------- Điểm tích cực ----------

function PointsPanel({ className, students, summaries, redeem, openStudent }: { className: string; students: CbStudent[]; summaries: Summaries; redeem: (c: string) => void; openStudent: (c: string) => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const exportCsv = () => {
    downloadCsv(`DiemTichCuc_${className}_HK2.csv`, [
      [`HÀNH TRÌNH TÍCH LŨY ĐIỂM – LỚP ${className} – HỌC KÌ II`],
      ["STT", "Họ và tên", ...CB_WEEKS.map((w) => `T${w}`), "Tổng cộng", "Tổng trừ", "Điểm chính thức đã đổi", "Điểm hiện có", "Trạng thái"],
      ...students.map((s) => {
        const sum = summaries.get(s.code)!;
        return [s.stt, s.name, ...CB_WEEKS.map((w) => sum.byWeek[w] ?? ""), sum.plus, sum.minus, sum.redeemed, sum.balance, milestone(sum.balance).label];
      }),
    ]);
  };
  return (
    <section className="ck-card">
      <div className="ckd-row">
        <h2 className="ckd-h">Điểm tích cực {className}</h2>
        <button type="button" className="ck-btn ckd-time" onClick={exportCsv}>⬇ Tải file Excel (CSV)</button>
      </div>
      <p className="ckd-key">
        Mốc: 1–4 🌱 đang tích lũy · 5–14 🌿 đang tiến bộ · 15–19 ⭐ sắp đạt mốc · 20 🏆 đổi được 1 điểm chính thức (tối đa {REDEEM_MAX} lần/HK). Bấm tên để xem lịch sử.
      </p>
      <div className="ckd-table-wrap">
        <table className="ckd-table">
          <thead>
            <tr>
              <th>STT</th>
              <th className="cb-left">Họ và tên</th>
              <th>Cộng</th>
              <th>Trừ</th>
              <th>Hiện có</th>
              <th className="cb-left">Tiến độ 0–20</th>
              <th>Đã đổi</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {students.map((s) => {
              const sum = summaries.get(s.code)!;
              const m = milestone(sum.balance);
              return (
                <tr key={s.code}>
                  <td>{s.stt}</td>
                  <td className="cb-left"><button type="button" className="cb-link" onClick={() => openStudent(s.code)}>{s.name}</button></td>
                  <td className="plus">{sum.plus || ""}</td>
                  <td className="minus">{sum.minus || ""}</td>
                  <td><b>{sum.balance}</b></td>
                  <td className="cb-left">
                    <span className="cb-prog"><span className={m.tone} style={{ width: `${Math.min(Math.max(sum.balance, 0), 20) * 5}%` }} /></span>
                    <small> {m.icon} {m.label}</small>
                  </td>
                  <td>{sum.redeemed ? `${sum.redeemed} điểm` : ""}</td>
                  <td>
                    {canRedeem(sum) ? (
                      confirm === s.code ? (
                        <span className="cb-confirm">
                          Trừ {REDEEM_COST}, ghi 1 điểm?
                          <button type="button" className="ckd-mini" onClick={() => { redeem(s.code); setConfirm(null); }}>Đổi</button>
                          <button type="button" className="ckd-mini" onClick={() => setConfirm(null)}>Thôi</button>
                        </span>
                      ) : (
                        <button type="button" className="ckd-mini cb-gold" onClick={() => setConfirm(s.code)}>🏆 Đổi điểm</button>
                      )
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- Bảng vinh danh (chiếu lên lớp) ----------

function BoardPanel({ className, subject, students, summaries }: { className: string; subject: string; students: CbStudent[]; summaries: Summaries }) {
  const ref = useRef<HTMLElement>(null);
  const names = useMemo(() => displayNames(students), [students]);
  const bal = (c: string) => summaries.get(c)?.balance ?? 0;
  const ranked = [...students].sort((a, b) => bal(b.code) - bal(a.code) || a.stt - b.stt);
  const top = ranked.filter((s) => bal(s.code) > 0).slice(0, 5);
  const earned = students.reduce((n, s) => n + (summaries.get(s.code)?.redeemed ?? 0) + (bal(s.code) >= 20 ? 1 : 0), 0);
  const positive = students.filter((s) => bal(s.code) > 0).length;
  const total = students.reduce((n, s) => n + Math.max(bal(s.code), 0), 0);

  return (
    <section ref={ref} className="ck-card cb-board">
      <div className="ckd-row">
        <div>
          <p className="eyebrow">{subject.toUpperCase()} · HỌC KÌ II</p>
          <h2>Hành trình tích lũy điểm – lớp {className}</h2>
        </div>
        <button type="button" className="ck-btn ckd-time" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : ref.current?.requestFullscreen())}>⛶ Toàn màn hình</button>
      </div>
      <div className="ckd-kpis">
        <div className="cb-kpi"><b>{students.length}</b><span>Học sinh</span></div>
        <div className="cb-kpi"><b>{positive}</b><span>Đang có điểm tích lũy</span></div>
        <div className="cb-kpi"><b>{earned}</b><span>Lượt đạt mốc 20</span></div>
        <div className="cb-kpi"><b>{total}</b><span>Điểm tích cực của lớp</span></div>
      </div>
      {top.length ? (
        <div className="cb-top">
          {top.map((s, i) => (
            <div key={s.code} className={`cb-top-card r${i + 1}`}>
              <span className="cb-medal">{i === 0 ? "🏆" : i < 3 ? "⭐" : "🌟"}</span>
              <strong>{names.get(s.code)}</strong>
              <span>{bal(s.code)} điểm</span>
            </div>
          ))}
        </div>
      ) : null}
      <div className="cb-wall">
        {[...students].sort((a, b) => a.stt - b.stt).map((s) => {
          const b = bal(s.code);
          const m = milestone(b);
          const red = summaries.get(s.code)?.redeemed ?? 0;
          return (
            <div key={s.code} className="cb-tile">
              <span className="cb-tile-name">{names.get(s.code)}{red ? <em> {"🏅".repeat(red)}</em> : null}</span>
              <span className="cb-prog"><span className={m.tone} style={{ width: `${Math.min(Math.max(b, 0), 20) * 5}%` }} /></span>
              <small>{m.icon} {Math.max(b, 0)}/20</small>
            </div>
          );
        })}
      </div>
      <p className="ckd-key">Bảng chiếu lên lớp chỉ hiện tên rút gọn và tiến độ; lí do cộng/trừ chỉ giáo viên xem. 🏅 = đã đổi 1 điểm chính thức.</p>
    </section>
  );
}

// ---------- Danh sách lớp (bảng học sinh chung) ----------

function RosterPanel({ className, counts, students }: { className: string; counts: Record<string, number>; students: CbStudent[] }) {
  return (
    <section className="ck-card cb-roster">
      <h2 className="ckd-h">Danh sách lớp</h2>
      <div className="cb-counts">
        {CB_SUBJECTS.flatMap((s) => [...s.classes]).map((c) => (
          <span key={c} className={`cb-pill ${counts[c] ? "ok" : "none"}`}>{c}: {counts[c] ?? 0} HS</span>
        ))}
      </div>
      <p className="ckd-key">
        Sổ lớp dùng chung danh sách với trang <b>Học sinh</b> (cũng là danh sách học sinh đăng nhập bằng mã số). Muốn thêm, bớt hay sửa học sinh, nhập lại file danh sách ở đó.
        Học sinh bị bỏ khỏi danh sách sẽ không hiện trong sổ, nhưng điểm danh và điểm cũ vẫn được giữ.
      </p>
      <a className="ck-btn primary" href="/giao-vien/hoc-sinh">Mở trang Học sinh →</a>
      {students.length ? (
        <details>
          <summary>Danh sách hiện tại của {className} ({students.length} HS)</summary>
          <ol className="cb-names">
            {students.map((s) => (
              <li key={s.code}>{s.stt}. {s.name} <small>{s.code}</small></li>
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}
