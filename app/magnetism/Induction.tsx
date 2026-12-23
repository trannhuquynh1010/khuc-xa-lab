"use client";

import { useMemo, useRef, useState } from "react";
import { barPoles, fieldLines, fluxThroughCoil, inducedCurrent } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Conclusion, drawBar, H, Missions, toStage, useFrame, useSharpCanvas, W } from "./shared";

const COIL_X = 440;
const CY = 140;
const RY = 52;
const MAG_LEN = 150;
const START_X = 150;
const SPIN_X = 310;
const INSET = { x: 80, y: 82 };
// Fixed places for up to 19 dots: centre, a ring of 6, a ring of 12.
const DOTS: [number, number][] = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [17 * Math.cos((i * Math.PI) / 3), 17 * Math.sin((i * Math.PI) / 3)] as [number, number]), ...Array.from({ length: 12 }, (_, i) => [34 * Math.cos((i * Math.PI) / 6 + 0.26), 34 * Math.sin((i * Math.PI) / 6 + 0.26)] as [number, number])];

type Action = "in" | "still" | "out" | "fast" | "spin";
const actions: { key: Action; label: string }[] = [
  { key: "in", label: "Đưa nam châm vào cuộn dây" },
  { key: "still", label: "Giữ nam châm đứng yên trong cuộn dây" },
  { key: "out", label: "Kéo nam châm ra" },
  { key: "fast", label: "Đưa vào thật nhanh" },
  { key: "spin", label: "Quay nam châm trước cuộn dây" },
];

type Row = { lines: string; needle: string; bulb: string };
type Run = { action: Action; t: number; duration: number; from: number; to: number; startLines: number; maxPos: number; maxNeg: number };

/** Lines of the magnet (traced once around its own centre), closed through the magnet from S back to N. */
function useMagnetLines() {
  return useMemo(() => fieldLines(barPoles(700, 700, 0, MAG_LEN, 40), { w: 1400, h: 1400 }, 8)
    .map((line) => line.map((p) => ({ x: p.x - 700, y: p.y - 700 })))
    .filter((line) => {
      const end = line[line.length - 1];
      const mid = line[Math.floor(line.length / 2)];
      return line.length > 6 && end.x < -MAG_LEN / 2 + 20 && Math.abs(end.y) < 30 && !(Math.abs(mid.x) < MAG_LEN / 2 && Math.abs(mid.y) < 20);
    })
    // Close each line inside the magnet at its own height, so the lines stay apart where they are counted.
    .map((line, index, all) => {
      const y = -15 + (30 * (index + 0.5)) / all.length;
      return [...line, { x: -MAG_LEN / 2 + 4, y }, { x: MAG_LEN / 2 - 4, y }, line[0]];
    }), []);
}

export default function Induction() {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useSharpCanvas(canvas);
  const lines = useMagnetLines();
  const [northFacing, setNorthFacing] = useState(true);
  const [rows, setRows] = useState<Partial<Record<Action, Row>>>({});
  const [busy, setBusy] = useState<Action | null>(null);
  const [reading, setReading] = useState({ lines: 0, trend: 0, current: 0 });
  const magnet = useRef({ x: START_X, angle: 0, dragging: false, grab: 0 });
  const flux = useRef<number | null>(null);
  const shown = useRef(0);
  const run = useRef<Run | null>(null);
  const tick = useRef(0);
  const trend = useRef(0);

  function analyticFlux() {
    const m = magnet.current;
    const facing = northFacing ? 1 : -1;
    return facing * fluxThroughCoil(COIL_X - m.x, true) * Math.cos(m.angle);
  }

  /** Lines (in screen space) and how many pass through the coil, counted with direction. */
  function placedLines() {
    const m = magnet.current;
    const angle = m.angle + (northFacing ? 0 : Math.PI);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let net = 0;
    const placed = lines.map((line) => {
      const pts = line.map((p) => ({ x: m.x + p.x * cos - p.y * sin, y: CY + p.x * sin + p.y * cos }));
      let through = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        if ((a.x - COIL_X) * (b.x - COIL_X) >= 0) continue;
        const y = a.y + ((COIL_X - a.x) / (b.x - a.x)) * (b.y - a.y);
        if (Math.abs(y - CY) < RY - 2) through += b.x > a.x ? 1 : -1;
      }
      net += through;
      return { pts, through: through !== 0 };
    });
    return { placed, count: Math.abs(net) };
  }

  function start(action: Action) {
    const m = magnet.current;
    m.angle = 0;
    if (action === "spin") m.x = SPIN_X;
    else if (action === "in" || action === "fast") m.x = START_X;
    else m.x = COIL_X;
    flux.current = null;
    shown.current = 0;
    const from = m.x;
    const to = action === "in" || action === "fast" ? COIL_X : action === "out" ? START_X : m.x;
    const duration = action === "fast" ? 0.35 : action === "spin" ? 3 : action === "still" ? 2.2 : 1.6;
    run.current = { action, t: 0, duration, from, to, startLines: placedLines().count, maxPos: 0, maxNeg: 0 };
    setBusy(action);
  }

  function finish(r: Run, endLines: number) {
    const swing = Math.max(r.maxPos, -r.maxNeg);
    const needle = swing < 0.08 ? "đứng yên ở số 0" : r.action === "spin" ? "lệch qua lệch lại" : r.maxPos > -r.maxNeg ? "lệch sang phải" : "lệch sang trái";
    const bulb = swing < 0.08 ? "không sáng" : swing > 1.4 ? "sáng mạnh" : "sáng yếu";
    const change = r.action === "spin" ? "lúc tăng, lúc giảm" : endLines > r.startLines ? "tăng" : endLines < r.startLines ? "giảm" : "không đổi";
    const lineText = r.action === "spin" ? change : `${r.startLines} → ${endLines} (${change})`;
    setRows((old) => ({ ...old, [r.action]: { lines: lineText, needle, bulb } }));
    setBusy(null);
  }

  useFrame(canvas, (dt) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || dt <= 0) return;
    const m = magnet.current;
    const r = run.current;
    if (r) {
      r.t += dt;
      const k = Math.min(1, r.t / r.duration);
      if (r.action === "spin") m.angle = k * Math.PI * 6;
      else if (r.action !== "still") { const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; m.x = r.from + (r.to - r.from) * e; }
    }
    const now = analyticFlux();
    const raw = flux.current === null ? 0 : inducedCurrent(flux.current, now, dt);
    trend.current += ((flux.current === null ? 0 : (now - flux.current) / dt) - trend.current) * Math.min(1, dt * 10);
    flux.current = now;
    shown.current += (raw - shown.current) * Math.min(1, dt * 14);
    const i = shown.current;
    const { placed, count } = placedLines();
    if (r) {
      r.maxPos = Math.max(r.maxPos, i);
      r.maxNeg = Math.min(r.maxNeg, i);
      if (r.t >= r.duration + 0.25) { run.current = null; finish(r, count); }
    }
    tick.current += dt;
    if (tick.current > 0.1) { tick.current = 0; setReading({ lines: count, trend: Math.abs(trend.current) < 0.05 ? 0 : Math.sign(trend.current * (northFacing ? 1 : -1)), current: i }); }

    ctx.fillStyle = "#f6f1e7";
    ctx.fillRect(0, 0, W, H);
    const turns = 7;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#e0b48d";
    for (let k = 0; k < turns; k++) { ctx.beginPath(); ctx.ellipse(COIL_X - 45 + k * 15, CY, 10, RY, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
    // Field lines: the ones passing through the coil are bold.
    for (const line of placed) {
      ctx.strokeStyle = line.through ? "rgba(214, 40, 40, .95)" : "rgba(214, 40, 40, .2)";
      ctx.lineWidth = line.through ? 2.4 : 1.2;
      ctx.beginPath();
      line.pts.forEach((p, index) => (index ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    drawBar(ctx, m.x, CY, m.angle + (northFacing ? 0 : Math.PI), MAG_LEN, 40);
    ctx.strokeStyle = "#b8692e";
    ctx.lineWidth = 4;
    for (let k = 0; k < turns; k++) { ctx.beginPath(); ctx.ellipse(COIL_X - 45 + k * 15, CY, 10, RY, 0, Math.PI / 2, (3 * Math.PI) / 2); ctx.stroke(); }
    // Inset: the coil seen end-on, one dot for each field line passing through it.
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#b8692e"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(INSET.x, INSET.y, 50, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#d62828";
    for (const [dx, dy] of DOTS.slice(0, count)) { ctx.beginPath(); ctx.arc(INSET.x + dx, INSET.y + dy, 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#171717"; ctx.font = "900 14px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(`${count} đường sức`, INSET.x, INSET.y + 70);
    ctx.fillStyle = "#6c6a65"; ctx.font = "800 11px system-ui, sans-serif";
    ctx.fillText("nhìn vào lòng cuộn dây", INSET.x, INSET.y - 58);

    ctx.strokeStyle = "#555"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(COIL_X - 45, CY + RY); ctx.lineTo(COIL_X - 45, 300); ctx.lineTo(330, 300);
    ctx.moveTo(COIL_X + 45, CY + RY); ctx.lineTo(COIL_X + 45, 300); ctx.lineTo(548, 300); ctx.stroke();

    // Galvanometer.
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#171717"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(270, 304, 60, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.font = "800 12px system-ui, sans-serif"; ctx.fillStyle = "#6c6a65"; ctx.textAlign = "center";
    ctx.fillText("0", 270, 238); ctx.fillText("trái", 226, 298); ctx.fillText("phải", 314, 298); ctx.fillText("điện kế", 270, 322);
    const needle = Math.max(-1, Math.min(1, i / 2.4)) * 1.15;
    ctx.strokeStyle = "#c42d21"; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(270, 302); ctx.lineTo(270 + Math.sin(needle) * 52, 302 - Math.cos(needle) * 52); ctx.stroke();

    // Bulb.
    const glow = Math.min(1, Math.abs(i) / 1.8);
    ctx.fillStyle = `rgba(255, 214, 64, ${glow * 0.55})`;
    ctx.beginPath(); ctx.arc(570, 290, 20 + glow * 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = glow > 0.05 ? `rgb(255, ${230 - glow * 40}, ${120 - glow * 100})` : "#eee";
    ctx.strokeStyle = "#171717";
    ctx.beginPath(); ctx.arc(570, 290, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#888"; ctx.fillRect(561, 308, 18, 12);
    ctx.fillStyle = "#555"; ctx.font = "800 12px system-ui, sans-serif"; ctx.fillText("bóng đèn", 570, 340);
  });

  const trendText = reading.trend > 0 ? "đang TĂNG ↑" : reading.trend < 0 ? "đang GIẢM ↓" : "không đổi";
  const hasCurrent = Math.abs(reading.current) > 0.08;
  const done = actions.map((action) => Boolean(rows[action.key]));

  return (
    <div className={styles.lab}>
      <div className={styles.row} role="group" aria-label="Thí nghiệm">
        {actions.map((action, index) => (
          <button key={action.key} type="button" className={`${styles.chip} ${!rows[action.key] && !busy ? styles.go : ""}`} disabled={Boolean(busy)} onClick={() => start(action.key)}>{index + 1}. {action.label}</button>
        ))}
        <button type="button" className={styles.chip} disabled={Boolean(busy)} onClick={() => { setNorthFacing(!northFacing); flux.current = null; }}>⇄ Quay đầu nam châm</button>
      </div>
      <div className={styles.readout} aria-live="polite">
        <span style={{ fontSize: "1rem" }}><em>Số đường sức xuyên qua cuộn dây:</em> {reading.lines} · {trendText}</span>
        <span style={{ fontSize: "1rem", background: hasCurrent ? "#e2f6d8" : "#fff" }}>{hasCurrent ? "Có dòng điện cảm ứng" : "Không có dòng điện"}</span>
      </div>
      <div className={styles.stage}>
        <canvas
          ref={canvas}
          aria-label="Nam châm, cuộn dây nối với điện kế và bóng đèn. Đường sức xuyên qua cuộn dây được tô đậm."
          onPointerDown={(event) => {
            if (busy) return;
            const p = toStage(event.currentTarget, event);
            const m = magnet.current;
            if (Math.abs(p.x - m.x) > MAG_LEN / 2 + 20 || Math.abs(p.y - CY) > 50) return;
            m.angle = 0;
            m.dragging = true;
            m.grab = p.x - m.x;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const m = magnet.current;
            if (!m.dragging) return;
            m.x = Math.max(80, Math.min(COIL_X + 40, toStage(event.currentTarget, event).x - m.grab));
          }}
          onPointerUp={() => { magnet.current.dragging = false; }}
        />
      </div>
      <p className={styles.label}>Bấm lần lượt 5 thí nghiệm, quan sát số đường sức nét đậm, kim điện kế và bóng đèn. Em cũng có thể tự kéo nam châm bằng tay.</p>
      <div className="rs-table-wrap">
        <table className="rs-table">
          <thead><tr><th>Thí nghiệm</th><th>Số đường sức qua cuộn dây</th><th>Kim điện kế</th><th>Bóng đèn</th></tr></thead>
          <tbody>
            {actions.map((action, index) => {
              const row = rows[action.key];
              return <tr key={action.key}><td>{index + 1}. {action.label}</td><td>{row?.lines ?? "…"}</td><td>{row?.needle ?? "…"}</td><td>{row?.bulb ?? "…"}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
      <Missions items={actions.map((action, index) => ({ text: `Thí nghiệm ${index + 1}: ${action.label.toLowerCase()}`, done: done[index] }))} />
      <Conclusion
        ready={done.every(Boolean)}
        question="Nhìn bảng kết quả: khi nào trong cuộn dây có dòng điện cảm ứng?"
        options={["Khi số đường sức từ xuyên qua cuộn dây thay đổi (tăng hoặc giảm)", "Khi nam châm nằm trong cuộn dây", "Bất cứ khi nào có nam châm ở gần cuộn dây"]}
        right="Số đường sức tăng thì kim lệch một phía, giảm thì kim lệch phía ngược lại; thay đổi càng nhanh thì đèn càng sáng. Nam châm đứng yên trong cuộn dây thì số đường sức không đổi nên không có dòng điện. Máy phát điện quay nam châm (hoặc cuộn dây) để số đường sức thay đổi liên tục."
        wrong="Xem hàng 2 của bảng: nam châm nằm ngay trong cuộn dây, kim điện kế chỉ bao nhiêu? Số đường sức lúc đó có thay đổi không?"
      />
    </div>
  );
}
