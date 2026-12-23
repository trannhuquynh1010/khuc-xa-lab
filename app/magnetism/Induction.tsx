"use client";

import { useMemo, useRef, useState } from "react";
import { barPoles, fieldLines, fluxThroughCoil, inducedCurrent } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Conclusion, drawBar, drawLine, H, Missions, toStage, useFrame, useSharpCanvas, W } from "./shared";

const COIL_X = 450;
const CY = 150;
const MAG_LEN = 150;

type Mode = "drag" | "spin";

export default function Induction() {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useSharpCanvas(canvas);
  const [mode, setMode] = useState<Mode>("drag");
  const [northFacing, setNorthFacing] = useState(true);
  const [spinSpeed, setSpinSpeed] = useState(2);
  const [seen, setSeen] = useState({ right: false, left: false, bright: false, still: false });
  const [reading, setReading] = useState({ current: 0, lines: 0 });
  const magnet = useRef({ x: 170, angle: 0, dragging: false, grab: 0 });
  const flux = useRef<number | null>(null);
  const shown = useRef(0);
  const history = useRef<number[]>([]);
  const stillFor = useRef(0);
  const tick = useRef(0);

  // Field lines of the magnet drawn once around the origin, then moved with it.
  const lines = useMemo(() => fieldLines(barPoles(700, 700, 0, MAG_LEN, 40), { w: 1400, h: 1400 }, 4)
    .map((line) => line.map((p) => ({ x: p.x - 700, y: p.y - 700 })))
    .filter((line) => line.length > 4 && !(Math.abs(line[Math.floor(line.length / 2)].x) < MAG_LEN / 2 && Math.abs(line[Math.floor(line.length / 2)].y) < 20)), []);

  function currentFlux() {
    const m = magnet.current;
    const facing = northFacing ? 1 : -1;
    if (mode === "spin") return facing * fluxThroughCoil(COIL_X - m.x, true) * Math.cos(m.angle);
    return fluxThroughCoil(COIL_X - m.x, northFacing);
  }

  useFrame(canvas, (dt) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || dt <= 0) return;
    const m = magnet.current;
    if (mode === "spin") m.angle += spinSpeed * dt;
    const now = currentFlux();
    const raw = flux.current === null ? 0 : inducedCurrent(flux.current, now, dt);
    flux.current = now;
    shown.current += (raw - shown.current) * Math.min(1, dt * 14);
    const i = shown.current;
    history.current.push(i);
    if (history.current.length > 220) history.current.shift();

    if (i > 0.5 && !seen.right) setSeen((old) => ({ ...old, right: true }));
    if (i < -0.5 && !seen.left) setSeen((old) => ({ ...old, left: true }));
    if (Math.abs(i) > 1.8 && !seen.bright) setSeen((old) => ({ ...old, bright: true }));
    if (mode === "drag" && Math.abs(COIL_X - m.x) < 45 && Math.abs(i) < 0.03) stillFor.current += dt; else stillFor.current = 0;
    if (stillFor.current > 1.2 && !seen.still) setSeen((old) => ({ ...old, still: true }));
    tick.current += dt;
    if (tick.current > 0.15) { tick.current = 0; setReading({ current: i, lines: Math.round(Math.abs(now) * 12) }); }

    ctx.fillStyle = "#f6f1e7";
    ctx.fillRect(0, 0, W, H);
    // Coil: back halves, magnet with its field, then front halves.
    const turns = 7;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#e0b48d";
    for (let k = 0; k < turns; k++) { ctx.beginPath(); ctx.ellipse(COIL_X - 45 + k * 15, CY, 10, 52, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke(); }
    const angle = (mode === "spin" ? m.angle : 0) + (northFacing ? 0 : Math.PI);
    ctx.save();
    ctx.translate(m.x, CY);
    ctx.rotate(angle);
    for (const line of lines) drawLine(ctx, line, "rgba(214, 40, 40, .55)", 1.3);
    ctx.restore();
    drawBar(ctx, m.x, CY, angle, MAG_LEN, 40);
    ctx.strokeStyle = "#b8692e";
    ctx.lineWidth = 4;
    for (let k = 0; k < turns; k++) { ctx.beginPath(); ctx.ellipse(COIL_X - 45 + k * 15, CY, 10, 52, 0, Math.PI / 2, (3 * Math.PI) / 2); ctx.stroke(); }

    // Wires to the meter and the bulb.
    ctx.strokeStyle = "#555"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(COIL_X - 45, CY + 52); ctx.lineTo(COIL_X - 45, 300); ctx.lineTo(330, 300);
    ctx.moveTo(COIL_X + 45, CY + 52); ctx.lineTo(COIL_X + 45, 300); ctx.lineTo(560, 300); ctx.stroke();

    // Galvanometer.
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#171717"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(270, 300, 52, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.font = "800 11px system-ui, sans-serif"; ctx.fillStyle = "#6c6a65"; ctx.textAlign = "center";
    ctx.fillText("0", 270, 242); ctx.fillText("–", 222, 292); ctx.fillText("+", 318, 292); ctx.fillText("G", 252, 294);
    const needle = Math.max(-1, Math.min(1, i / 3)) * 1.1;
    ctx.strokeStyle = "#c42d21"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(270, 298); ctx.lineTo(270 + Math.sin(needle) * 44, 298 - Math.cos(needle) * 44); ctx.stroke();
    ctx.strokeStyle = "#555"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(322, 300); ctx.lineTo(330, 300); ctx.stroke();

    // Bulb glows with the size of the current, whichever way it flows.
    const glow = Math.min(1, Math.abs(i) / 2.2);
    ctx.fillStyle = `rgba(255, 214, 64, ${glow * 0.5})`;
    ctx.beginPath(); ctx.arc(585, 280, 18 + glow * 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = glow > 0.05 ? `rgb(255, ${230 - glow * 40}, ${120 - glow * 100})` : "#eee";
    ctx.strokeStyle = "#171717";
    ctx.beginPath(); ctx.arc(585, 280, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#888"; ctx.fillRect(577, 296, 16, 12);

    // Current over time.
    ctx.strokeStyle = "#ded8ce"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(20, 42); ctx.lineTo(240, 42); ctx.stroke();
    ctx.strokeStyle = "#c42d21"; ctx.lineWidth = 2;
    ctx.beginPath();
    history.current.forEach((value, index) => { const x = 20 + index; const y = 42 - Math.max(-1, Math.min(1, value / 3)) * 28; if (index) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
    ctx.fillStyle = "#6c6a65"; ctx.font = "800 11px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText("Dòng điện cảm ứng theo thời gian", 20, 84);
  });

  const done = [seen.right, seen.left, seen.bright, seen.still];

  return (
    <div className={styles.lab}>
      <div className={styles.row} role="group" aria-label="Cách làm">
        <button type="button" className={styles.chip} aria-pressed={mode === "drag"} onClick={() => { setMode("drag"); magnet.current.angle = 0; flux.current = null; }}>Đưa nam châm vào – ra</button>
        <button type="button" className={styles.chip} aria-pressed={mode === "spin"} onClick={() => { setMode("spin"); magnet.current.x = 230; flux.current = null; }}>Quay nam châm trước cuộn dây</button>
        <button type="button" className={styles.chip} onClick={() => { setNorthFacing(!northFacing); flux.current = null; }}>⇄ Quay đầu nam châm</button>
      </div>
      <div className={styles.stage}>
        <canvas
          ref={canvas}
          aria-label="Nam châm, cuộn dây nối với điện kế G và bóng đèn. Kéo nam châm vào và ra khỏi cuộn dây."
          onPointerDown={(event) => {
            if (mode !== "drag") return;
            const p = toStage(event.currentTarget, event);
            const m = magnet.current;
            if (Math.abs(p.x - m.x) > MAG_LEN / 2 + 20 || Math.abs(p.y - CY) > 50) return;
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
      <div className={styles.row}>
        {mode === "spin" ? <label className={styles.slider}>Tốc độ quay: {spinSpeed}<input type="range" min={0} max={8} value={spinSpeed} onChange={(event) => setSpinSpeed(Number(event.target.value))} /></label> : <span className={styles.label}>Kéo nam châm vào, ra khỏi cuộn dây, nhanh hoặc chậm.</span>}
        <span className={styles.readout}>
          <span><em>Đường sức qua cuộn dây</em> {reading.lines}</span>
          <span><em>Kim điện kế</em> {Math.abs(reading.current) < 0.05 ? "ở số 0" : reading.current > 0 ? "lệch phải" : "lệch trái"}</span>
        </span>
      </div>
      <Missions items={[
        { text: "Làm kim điện kế lệch sang phải", done: done[0] },
        { text: "Làm kim điện kế lệch sang trái", done: done[1] },
        { text: "Làm bóng đèn sáng rõ", done: done[2] },
        { text: "Để nam châm nằm yên trong cuộn dây và xem kim", done: done[3] },
      ]} />
      <Conclusion
        ready={done.every(Boolean)}
        question="Khi nào trong cuộn dây có dòng điện cảm ứng?"
        options={["Khi số đường sức từ xuyên qua cuộn dây thay đổi (tăng hoặc giảm)", "Khi nam châm nằm trong cuộn dây", "Bất cứ khi nào có nam châm ở gần cuộn dây"]}
        right="Đưa vào thì số đường sức tăng, rút ra thì giảm, nên kim lệch về hai phía. Thay đổi càng nhanh thì dòng điện càng mạnh. Nam châm đứng yên, dù ở trong cuộn dây, cũng không sinh ra dòng điện. Máy phát điện quay nam châm (hoặc cuộn dây) để số đường sức thay đổi liên tục."
        wrong="Đẩy nam châm vào trong cuộn dây rồi giữ yên: kim chỉ bao nhiêu?"
      />
    </div>
  );
}
