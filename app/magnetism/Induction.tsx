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

type Action = "in" | "still" | "out" | "fast" | "shake" | "spin";
const actions: { key: Action; label: string }[] = [
  { key: "in", label: "Đưa nam châm vào cuộn dây" },
  { key: "still", label: "Giữ nam châm đứng yên trong cuộn dây" },
  { key: "out", label: "Kéo nam châm ra" },
  { key: "fast", label: "Đưa vào thật nhanh" },
  { key: "shake", label: "Đưa vào, kéo ra liên tục" },
  { key: "spin", label: "Quay nam châm trước cuộn dây" },
];

// Two LEDs connected in opposite directions: each lets current through one way only.
// Current < 0 (needle to the left, magnet going in) lights the red one; current > 0 lights the green one.
const LED_RED = { x: 572, y: 262, on: "#ff3b30", off: "#f3c2bd", glow: "255, 59, 48" };
const LED_GREEN = { x: 572, y: 322, on: "#2fd158", off: "#bfe8c8", glow: "47, 209, 88" };
const COIL_TURNS = 6;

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
    const duration = action === "fast" ? 0.35 : action === "spin" ? 3 : action === "shake" ? 4.5 : action === "still" ? 2.2 : 1.6;
    run.current = { action, t: 0, duration, from, to, startLines: placedLines().count, maxPos: 0, maxNeg: 0 };
    setBusy(action);
  }

  function finish(r: Run, endLines: number) {
    const swing = Math.max(r.maxPos, -r.maxNeg);
    const both = r.maxPos > 0.08 && -r.maxNeg > 0.08;
    const needle = swing < 0.08 ? "đứng yên ở số 0" : both ? "lệch qua lệch lại" : r.maxPos > -r.maxNeg ? "lệch sang phải" : "lệch sang trái";
    const strength = swing > 1.4 ? "sáng mạnh" : "sáng yếu";
    const bulb = swing < 0.08 ? "không đèn nào sáng" : both ? "đỏ và xanh sáng luân phiên" : `đèn ${r.maxPos > -r.maxNeg ? "xanh" : "đỏ"} ${strength}`;
    const repeated = r.action === "spin" || r.action === "shake";
    const change = repeated ? "lúc tăng, lúc giảm" : endLines > r.startLines ? "tăng" : endLines < r.startLines ? "giảm" : "không đổi";
    const lineText = repeated ? change : `${r.startLines} → ${endLines} (${change})`;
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
      else if (r.action === "shake") m.x = START_X + ((COIL_X - START_X) * (1 - Math.cos(k * Math.PI * 6))) / 2;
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
    // The coil: one continuous helix, back halves first (behind the magnet), front halves later.
    const helix = (front: boolean) => {
      const pitch = 90 / COIL_TURNS;
      for (let k = 0; k < COIL_TURNS; k++) {
        ctx.beginPath();
        for (let j = 0; j <= 20; j++) {
          const psi = 2 * Math.PI * k + (front ? 0 : Math.PI) + (j / 20) * Math.PI;
          const x = COIL_X - 45 + (pitch * psi) / (2 * Math.PI) - 10 * Math.sin(psi);
          const y = CY + RY * Math.cos(psi);
          if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    };
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#e0b48d";
    helix(false);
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
    helix(true);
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
    // Coil → node → two LED branches → node → back under everything to the galvanometer.
    ctx.moveTo(COIL_X + 45, CY + RY); ctx.lineTo(COIL_X + 45, 292); ctx.lineTo(530, 292);
    ctx.moveTo(530, LED_RED.y); ctx.lineTo(530, LED_GREEN.y);
    ctx.moveTo(614, LED_RED.y); ctx.lineTo(614, LED_GREEN.y);
    for (const led of [LED_RED, LED_GREEN]) { ctx.moveTo(530, led.y); ctx.lineTo(614, led.y); }
    ctx.moveTo(614, 292); ctx.lineTo(630, 292); ctx.lineTo(630, 352); ctx.lineTo(210, 352); ctx.lineTo(210, 304);
    ctx.stroke();

    // Galvanometer.
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#171717"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(270, 304, 60, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.font = "800 12px system-ui, sans-serif"; ctx.fillStyle = "#6c6a65"; ctx.textAlign = "center";
    ctx.fillText("0", 270, 238); ctx.fillText("trái", 226, 298); ctx.fillText("phải", 314, 298); ctx.fillText("điện kế", 270, 322);
    const needle = Math.max(-1, Math.min(1, i / 2.4)) * 1.15;
    ctx.strokeStyle = "#c42d21"; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(270, 302); ctx.lineTo(270 + Math.sin(needle) * 52, 302 - Math.cos(needle) * 52); ctx.stroke();

    // Two LEDs, connected in opposite directions.
    const glow = Math.min(1, Math.abs(i) / 1.8);
    for (const led of [LED_RED, LED_GREEN]) {
      const lit = (led === LED_RED ? i < -0.08 : i > 0.08) ? glow : 0;
      const pointsRight = led === LED_RED;
      // Diode symbol: the triangle points the way current can pass.
      const dx = 548;
      ctx.fillStyle = "#171717"; ctx.strokeStyle = "#171717"; ctx.lineWidth = 2;
      ctx.beginPath();
      if (pointsRight) { ctx.moveTo(dx - 7, led.y - 8); ctx.lineTo(dx + 7, led.y); ctx.lineTo(dx - 7, led.y + 8); }
      else { ctx.moveTo(dx + 7, led.y - 8); ctx.lineTo(dx - 7, led.y); ctx.lineTo(dx + 7, led.y + 8); }
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(pointsRight ? dx + 8 : dx - 8, led.y - 8); ctx.lineTo(pointsRight ? dx + 8 : dx - 8, led.y + 8); ctx.stroke();
      // The LED itself: a coloured dome that glows.
      if (lit > 0) {
        ctx.fillStyle = `rgba(${led.glow}, ${lit * 0.45})`;
        ctx.beginPath(); ctx.arc(led.x + 16, led.y, 16 + lit * 18, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = lit > 0 ? led.on : led.off; ctx.strokeStyle = "#171717"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(led.x + 16, led.y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#555"; ctx.font = "800 11px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText(led === LED_RED ? "LED đỏ" : "LED xanh", led.x + 16, led === LED_RED ? led.y - 18 : led.y + 26);
    }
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
      <div className={`${styles.readout} ${styles.steady}`}>
        <span style={{ fontSize: "1rem", minWidth: "min(25em, 100%)" }}><em>Số đường sức xuyên qua cuộn dây:</em> {reading.lines} · {trendText}</span>
        <span style={{ fontSize: "1rem", minWidth: "min(19em, 100%)", background: hasCurrent ? "#e2f6d8" : "#fff" }}>{hasCurrent ? `Có dòng điện cảm ứng · đèn ${reading.current < 0 ? "đỏ" : "xanh"} sáng` : "Không có dòng điện"}</span>
      </div>
      <div className={styles.stage}>
        <canvas
          ref={canvas}
          aria-label="Nam châm, cuộn dây nối với điện kế và hai đèn LED đỏ, xanh mắc ngược chiều nhau. Đường sức xuyên qua cuộn dây được tô đậm."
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
      <p className={styles.label}>Bấm lần lượt 6 thí nghiệm, quan sát số đường sức nét đậm, kim điện kế và hai đèn LED. Hai đèn LED mắc ngược chiều nhau: mỗi đèn chỉ sáng khi dòng điện chạy qua nó theo một chiều. Em cũng có thể tự kéo nam châm bằng tay.</p>
      <div className="rs-table-wrap">
        <table className="rs-table">
          <thead><tr><th>Thí nghiệm</th><th>Số đường sức qua cuộn dây</th><th>Kim điện kế</th><th>Đèn LED</th></tr></thead>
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
        right="Số đường sức tăng thì kim lệch một phía, giảm thì kim lệch phía ngược lại; thay đổi càng nhanh thì đèn LED càng sáng. Nam châm đứng yên trong cuộn dây thì số đường sức không đổi nên không có dòng điện. Máy phát điện quay nam châm (hoặc cuộn dây) để số đường sức thay đổi liên tục."
        wrong="Xem hàng 2 của bảng: nam châm nằm ngay trong cuộn dây, kim điện kế chỉ bao nhiêu? Số đường sức lúc đó có thay đổi không?"
      />
      <Conclusion
        ready={Boolean(rows.in && rows.out && rows.shake)}
        question="Đưa nam châm vào thì đèn đỏ sáng, kéo ra thì đèn xanh sáng. Đưa vào, kéo ra liên tục thì hai đèn sáng luân phiên. Điều đó cho biết gì?"
        options={["Dòng điện cảm ứng liên tục đổi chiều: đó là dòng điện xoay chiều", "Có hai dòng điện chạy cùng lúc trong cuộn dây", "Dòng điện chỉ chạy theo một chiều, đèn tắt bật do hỏng"]}
        right="Số đường sức tăng thì dòng điện chạy một chiều (đèn đỏ), giảm thì chạy chiều ngược lại (đèn xanh). Số đường sức cứ tăng rồi giảm liên tục thì dòng điện cảm ứng cứ đổi chiều liên tục: đó là dòng điện xoay chiều. Máy phát điện ở nhà máy tạo ra dòng điện xoay chiều theo cách này."
        wrong="Xem cột “Đèn LED” ở hàng 1 và hàng 3: mỗi lúc đèn nào sáng? Mỗi đèn LED chỉ sáng khi dòng điện chạy qua nó theo một chiều."
      />
    </div>
  );
}
