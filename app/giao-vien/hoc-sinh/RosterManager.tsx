"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { parseRoster, type RosterColumns } from "@/lib/roster-parse";
import { allTaughtClasses, type RosterRow } from "@/lib/student-types";
import { readDelimited, readXlsx, type Sheet } from "@/lib/xlsx-read";

type Snapshot = { required: boolean; students: RosterRow[]; schoolYear: string };
const columnLabels: [keyof RosterColumns, string][] = [["code", "Mã số HS"], ["name", "Họ tên (hoặc họ đệm)"], ["givenName", "Tên (nếu tách cột)"], ["className", "Lớp"], ["studentNumber", "STT"]];
const two = (value: number) => String(value).padStart(2, "0");

export default function RosterManager() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState("");
  // Destructive buttons ask for a second press instead of opening a dialog.
  const [armed, setArmed] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/teacher-roster", { cache: "no-store" });
      const next = await response.json();
      if (!response.ok) throw new Error(next.error);
      setData(next);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa tải được danh sách.");
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function act(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setError("");
    setNotice("");
    setArmed("");
    try {
      const response = await fetch("/api/teacher-roster", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const next = await response.json();
      if (!response.ok) throw new Error(next.error);
      setData(next);
      setNotice(done);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const classes = useMemo(() => {
    const map = new Map<string, RosterRow[]>();
    for (const student of data?.students ?? []) map.set(student.className, [...(map.get(student.className) ?? []), student]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data]);
  const current = classes.find(([name]) => name === selected) ?? classes[0];
  const missing = allTaughtClasses.filter((name) => !classes.some(([className]) => className === name));

  if (!data) return <section className="rs-panel">{error ? <><p className="error-text" role="alert">{error}</p><button type="button" className="secondary-button" onClick={load}>Thử lại</button></> : <p>Đang tải danh sách…</p>}</section>;

  return (
    <>
      <section className="rs-panel rs-switch">
        <div>
          <h2>{data.required ? "Học sinh phải đăng nhập" : "Chưa bắt buộc đăng nhập"}</h2>
          <p>{data.required ? "Mỗi em chỉ xem và nộp được bài của chính mình." : "Học sinh vẫn tự chọn lớp và STT như trước. Tải danh sách lên rồi bật khi lớp không đang làm bài."}</p>
          {!data.required && classes.length > 0 && missing.length > 0 ? <p className="rs-warn">Chưa có danh sách lớp {missing.join(", ")}. Bật bây giờ thì các lớp này không vào được.</p> : null}
        </div>
        <button type="button" className={data.required ? "secondary-button" : "primary-button"} disabled={busy || (!data.required && !classes.length)} onClick={() => act({ action: "set-required", required: !data.required }, data.required ? "Đã tắt bắt buộc đăng nhập." : "Đã bật. Học sinh đang mở trang sẽ được yêu cầu đăng nhập.")}>{data.required ? "Tắt đăng nhập" : "Bật đăng nhập"}</button>
      </section>
      <div aria-live="polite">{notice ? <p className="rs-notice">{notice}</p> : null}{error ? <p className="error-text" role="alert">{error}</p> : null}</div>

      <RosterImport existing={classes.map(([name]) => name)} busy={busy} onImport={(students) => act({ action: "import", students }, `Đã lưu ${students.length} học sinh.`)} />

      {current ? (
        <section className="rs-panel">
          <div className="rs-classes" role="group" aria-label="Chọn lớp">
            {classes.map(([name, list]) => <button key={name} type="button" aria-pressed={name === current[0]} onClick={() => { setSelected(name); setArmed(""); }}>{name}<small>{list.filter((student) => student.hasPin).length}/{list.length} đã đặt PIN</small></button>)}
          </div>
          <div className="rs-table-wrap">
            <table className="rs-table">
              <thead><tr><th>STT</th><th>Họ tên</th><th>Mã số</th><th>Đăng nhập gần nhất</th><th>PIN</th></tr></thead>
              <tbody>
                {current[1].map((student) => (
                  <tr key={student.code}>
                    <td>{two(student.studentNumber)}</td>
                    <td>{student.name}</td>
                    <td>{student.code}</td>
                    <td>{student.lastLoginAt ? new Date(student.lastLoginAt).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "Chưa vào"}</td>
                    <td>{student.hasPin ? <button type="button" disabled={busy} onClick={() => (armed === student.code ? act({ action: "reset-pin", code: student.code }, `Đã xoá PIN của ${student.name}. Em ấy đặt lại ở lần đăng nhập tới.`) : setArmed(student.code))}>{armed === student.code ? "Bấm lần nữa để xoá PIN" : "Đặt lại PIN"}</button> : "Chưa đặt"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="rs-delete" disabled={busy} onClick={() => (armed === `class:${current[0]}` ? act({ action: "delete-class", className: current[0] }, `Đã xoá danh sách lớp ${current[0]}. Bài làm cũ vẫn còn.`) : setArmed(`class:${current[0]}`))}>{armed === `class:${current[0]}` ? `Bấm lần nữa để xoá danh sách và PIN của ${current[0]}` : `Xoá danh sách lớp ${current[0]}`}</button>
        </section>
      ) : null}
    </>
  );
}

function RosterImport({ existing, busy, onImport }: { existing: string[]; busy: boolean; onImport: (students: { code: string; name: string; className: string; studentNumber: number }[]) => Promise<boolean> }) {
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [override, setOverride] = useState<Partial<RosterColumns> | undefined>();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [paste, setPaste] = useState("");
  const parsed = useMemo(() => (sheets ? parseRoster(sheets, override) : null), [sheets, override]);
  const classes = useMemo(() => {
    const map = new Map<string, number>();
    for (const student of parsed?.students ?? []) map.set(student.className, (map.get(student.className) ?? 0) + 1);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [parsed]);
  const picked = parsed?.students.filter((student) => chosen.has(student.className)) ?? [];
  // A whole-school file has title rows, other classes and repeated sheets: only problems in the chosen classes matter.
  const skipped = parsed?.skipped.filter((item) => item.className && chosen.has(item.className) && item.reason !== "trùng mã số") ?? [];

  function open(next: Sheet[]) {
    setOverride(undefined);
    setSheets(next);
    setError("");
    setChosen(new Set([...allTaughtClasses, ...existing]));
  }
  async function readFile(file: File | undefined) {
    if (!file) return;
    try {
      if (/\.xls$/i.test(file.name)) throw new Error("File .xls đời cũ chưa đọc được. Mở bằng Excel rồi lưu lại dạng .xlsx.");
      open(/\.(csv|txt|tsv)$/i.test(file.name) ? readDelimited(await file.text()) : await readXlsx(await file.arrayBuffer()));
    } catch (e) {
      setSheets(null);
      setError(e instanceof Error && e.message.startsWith("File") ? e.message : "Không đọc được file này. Thử lưu lại dạng .xlsx, hoặc chép các cột từ Excel rồi dán vào ô bên dưới.");
    }
  }

  return (
    <section className="rs-panel">
      <h2>{existing.length ? "Cập nhật danh sách" : "Tải danh sách học sinh"}</h2>
      <p>File được đọc ngay trên máy này. Chỉ những lớp được chọn mới gửi lên web.</p>
      <label className="rs-file">File Excel hoặc CSV<input type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt,.xls" onChange={(event) => { void readFile(event.target.files?.[0]); event.target.value = ""; }} /></label>
      <details><summary>Hoặc dán từ Excel</summary>
        <textarea rows={5} value={paste} onChange={(event) => setPaste(event.target.value)} placeholder={"Mã HS\tHọ tên\tLớp\tSTT"} aria-label="Dán danh sách từ Excel, có dòng tiêu đề" />
        <button type="button" className="secondary-button" disabled={!paste.trim()} onClick={() => open(readDelimited(paste))}>Đọc danh sách</button>
      </details>
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      {parsed ? (
        <div className="rs-preview">
          <h3>Cột trong file</h3>
          <div className="rs-columns">
            {columnLabels.map(([key, label]) => (
              <label key={key}>{label}<select value={parsed.columns[key]} onChange={(event) => setOverride({ ...parsed.columns, [key]: Number(event.target.value) })}><option value={-1}>Không có</option>{parsed.headers.map((header, index) => <option key={index} value={index}>{header || `Cột ${index + 1}`}</option>)}</select></label>
            ))}
          </div>
          {classes.length ? (
            <>
              <h3>Chọn lớp cô dạy</h3>
              <div className="rs-pick">{classes.map(([name, count]) => <label key={name}><input type="checkbox" checked={chosen.has(name)} onChange={(event) => setChosen((old) => { const next = new Set(old); if (event.target.checked) next.add(name); else next.delete(name); return next; })} />{name} <small>{count} HS</small></label>)}</div>
            </>
          ) : <p className="rs-warn">Chưa đọc được học sinh nào. Kiểm tra lại các cột ở trên.</p>}
          {parsed.renumbered.some((name) => chosen.has(name)) ? <p className="rs-warn">Cột STT không dùng được cho lớp {parsed.renumbered.filter((name) => chosen.has(name)).join(", ")}, nên STT được đánh theo thứ tự trong file. Cô đối chiếu với STT thật trước khi lưu, vì bài cũ được nối theo STT.</p> : null}
          {skipped.length ? <details><summary>{skipped.length} dòng trong các lớp đã chọn bị bỏ qua</summary><ul>{skipped.slice(0, 50).map((item, index) => <li key={index}>{item.row || "(dòng trống)"}: {item.reason}</li>)}</ul></details> : null}
          {picked.length ? (
            <>
              <h3>Xem trước</h3>
              <div className="rs-table-wrap"><table className="rs-table"><thead><tr><th>Lớp</th><th>STT</th><th>Họ tên</th><th>Mã số</th></tr></thead><tbody>{picked.slice(0, 8).map((student) => <tr key={student.code}><td>{student.className}</td><td>{two(student.studentNumber)}</td><td>{student.name}</td><td>{student.code}</td></tr>)}</tbody></table></div>
              {picked.some((student) => existing.includes(student.className)) ? <p className="rs-note">Lớp đã có sẽ được thay bằng danh sách mới. PIN của các em còn trong lớp được giữ nguyên.</p> : null}
            </>
          ) : null}
          <div className="rs-actions">
            <button type="button" className="primary-button" disabled={busy || !picked.length} onClick={async () => { if (await onImport(picked)) { setSheets(null); setPaste(""); } }}>{busy ? "Đang lưu…" : `Lưu ${picked.length} học sinh`}</button>
            <button type="button" className="secondary-button" onClick={() => setSheets(null)}>Huỷ</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
