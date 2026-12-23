"use client";

import { useMemo, useRef, useState } from "react";
import { clipsHeld, fieldAt, solenoidNorth, type Pole } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { arrowHead, Conclusion, drawLine, H, Missions, NORTH, SOUTH, useFrame, useSharpCanvas, W } from "./shared";

const LEFT = 220;
const RIGHT = 420;
const CY = 165;
const RY = 58;
const RX = 11;
const ROWS = [-40, -20, 0, 20, 40];

export default function Solenoid() {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useSharpCanvas(canvas);
  const [frontUp, setFrontUp] = useState(true);
  const [on, setOn] = useState(false);
  const [turns, setTurns] = useState(8);
  const [current, setCurrent] = useState(1.5);
  const [core, setCore] = useState(false);
  const [guess, setGuess] = useState<"left" | "right" | null>(null);
  const [result, setResult] = useState<{ right: boolean; north: "left" | "right" } | null>(null);
  const [rightFor, setRightFor] = useState<Set<boolean>>(new Set());
  const [bestClips, setBestClips] = useState(0);
  const [triedCore, setTriedCore] = useState(false);
  const phase = useRef(0);
  const needles = useRef([-Math.PI / 2, -Math.PI / 2]);

  const north = solenoidNorth(frontUp);
  const strength = (turns * current * (core ? 3 : 1)) / 48;
  const clips = on ? clipsHeld(turns, current) * (core ? 3 : 1) : 0;

  const field = useMemo(() => {
    if (!on) return { poles: [] as Pole[], lines: [] as { x: number; y: number }[][], inside: [] as number[] };
    const nx = north === "left" ? LEFT : RIGHT;
    const sx = north === "left" ? RIGHT : LEFT;
    const poles: Pole[] = [...ROWS.map((t) => ({ x: nx, y: CY + t, q: 0.2 })), ...ROWS.map((t) => ({ x: sx, y: CY + t, q: -0.2 }))];
    // Drawn like the textbook figure: each line leaves the N face, loops round outside and enters the S face.
    // Lines nearer the axis loop further out. Stronger coil = more lines.
    const count = Math.max(1, Math.min(3, Math.round(strength * 3)));
    const out = north === "left" ? -1 : 1;
    const loops = [[45, 18, 34], [30, 46, 62], [15, 78, 92]].slice(0, count);
    const bezier = (p: number[][]) => Array.from({ length: 25 }, (_, i) => {
      const t = i / 24; const u = 1 - t;
      return { x: u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0], y: u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1] };
    });
    const mid = (LEFT + RIGHT) / 2;
    const lines = loops.flatMap(([offset, gap, reach]) => [-1, 1].map((side) => {
      const y0 = CY + side * offset;
      const yTop = CY + side * (RY + gap);
      return [...bezier([[nx, y0], [nx + out * reach, y0], [nx + out * reach, yTop], [mid, yTop]]), ...bezier([[mid, yTop], [sx - out * reach, yTop], [sx - out * reach, y0], [sx, y0]]).slice(1)];
    }));
    const inside = [0, ...loops.flatMap(([offset]) => [-offset, offset])];
    return { poles, lines, inside };
  }, [on, north, strength]);

  function power() {
    const next = !on;
    setOn(next);
    if (next && guess) {
      const right = guess === north;
      setResult({ right, north });
      if (right) setRightFor((old) => new Set(old).add(frontUp));
    }
    if (next) setBestClips((best) => Math.max(best, clipsHeld(turns, current) * (core ? 3 : 1)));
  }

  function flipBattery() {
    setFrontUp(!frontUp);
    setOn(false);
    setGuess(null);
    setResult(null);
  }

  function adjust(apply: () => void, nextClips: number) {
    apply();
    if (on) setBestClips((best) => Math.max(best, nextClips));
  }

  useFrame(canvas, (dt) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    if (on) phase.current = (phase.current + dt * (0.4 + current * 0.5)) % 1;
    ctx.fillStyle = "#f6f1e7";
    ctx.fillRect(0, 0, W, H);
    const step = (RIGHT - LEFT) / (turns - 1);

    // Iron core and the back halves of the turns.
    if (core) {
      ctx.fillStyle = "#8e959c";
      ctx.fillRect(LEFT - 34, CY - 22, RIGHT - LEFT + 68, 44);
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#e0b48d";
    for (let i = 0; i < turns; i++) {
      ctx.beginPath();
      ctx.ellipse(LEFT + i * step, CY, RX, RY, 0, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
    }
    for (const line of field.lines) drawLine(ctx, line, "rgba(214, 40, 40, .8)");
    if (on) {
      const fromX = north === "left" ? RIGHT : LEFT;
      const toX = north === "left" ? LEFT : RIGHT;
      for (const offset of field.inside) {
        const y = CY + offset;
        ctx.strokeStyle = "rgba(214, 40, 40, .8)";
        ctx.fillStyle = "rgba(214, 40, 40, .8)";
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(fromX, y); ctx.lineTo(toX, y); ctx.stroke();
        arrowHead(ctx, (fromX + toX) / 2, y, toX > fromX ? 0 : Math.PI);
      }
    }
    // Front halves, with the current shown moving along them.
    for (let i = 0; i < turns; i++) {
      const x = LEFT + i * step;
      ctx.strokeStyle = on ? "#c8641c" : "#a8693a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, CY, RX, RY, 0, Math.PI / 2, (3 * Math.PI) / 2);
      ctx.stroke();
      if (on) {
        ctx.fillStyle = "#ffd23f";
        for (let k = 0; k < 3; k++) {
          const t = (phase.current + k / 3) % 1;
          const angle = frontUp ? Math.PI / 2 + t * Math.PI : (3 * Math.PI) / 2 - t * Math.PI;
          ctx.beginPath(); ctx.arc(x + RX * Math.cos(angle), CY + RY * Math.sin(angle), 3, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // Arrow showing the current on the front of the coil.
    ctx.fillStyle = "#6b3a10";
    ctx.strokeStyle = "#6b3a10";
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(LEFT - 30, CY + 30); ctx.lineTo(LEFT - 30, CY - 30); ctx.stroke();
    arrowHead(ctx, LEFT - 30, frontUp ? CY - 32 : CY + 32, frontUp ? -Math.PI / 2 : Math.PI / 2, 9);
    ctx.font = "800 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("I", LEFT - 44, CY + 4);

    // Battery and wires.
    ctx.strokeStyle = "#555";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(LEFT, CY + RY); ctx.lineTo(LEFT, 318); ctx.lineTo(280, 318);
    ctx.moveTo(RIGHT, CY + RY); ctx.lineTo(RIGHT, 318); ctx.lineTo(360, 318);
    ctx.stroke();
    ctx.fillStyle = "#333f48"; ctx.fillRect(280, 304, 80, 28);
    ctx.fillStyle = "#d98b1f"; ctx.fillRect(frontUp ? 280 : 344, 304, 16, 28);
    ctx.fillStyle = "#fff"; ctx.font = "900 15px system-ui, sans-serif";
    ctx.fillText(frontUp ? "+" : "–", 288, 323); ctx.fillText(frontUp ? "–" : "+", 352, 323);
    ctx.fillStyle = "#171717"; ctx.font = "800 12px system-ui, sans-serif";
    ctx.fillText(on ? "K đóng" : "K mở", 320, 350);

    // Compasses at both ends point along the field (or to the Earth's north when off).
    [[120, CY], [520, CY]].forEach(([x, y], index) => {
      let target = -Math.PI / 2;
      if (on) { const b = fieldAt(field.poles, x, y); target = Math.atan2(b.y, b.x); }
      let delta = target - needles.current[index];
      while (delta > Math.PI) delta -= 2 * Math.PI;
      while (delta < -Math.PI) delta += 2 * Math.PI;
      needles.current[index] += delta * Math.min(1, dt * 6);
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = "#fff"; ctx.strokeStyle = "#171717"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.rotate(needles.current[index]);
      ctx.fillStyle = NORTH; ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(0, -5); ctx.lineTo(0, 5); ctx.fill();
      ctx.fillStyle = SOUTH; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(0, -5); ctx.lineTo(0, 5); ctx.fill();
      ctx.restore();
    });

    // Pole labels once the current flows.
    if (on) {
      ctx.font = "900 22px system-ui, sans-serif";
      ctx.fillStyle = north === "left" ? NORTH : SOUTH;
      ctx.fillText(north === "left" ? "N" : "S", LEFT - 2, CY - RY - 14);
      ctx.fillStyle = north === "left" ? SOUTH : NORTH;
      ctx.fillText(north === "left" ? "S" : "N", RIGHT + 2, CY - RY - 14);
    }
    // Paper clips held under the coil.
    for (let i = 0; i < Math.min(clips, 24); i++) {
      const x = 470 + (i % 8) * 18;
      const y = 250 + Math.floor(i / 8) * 26;
      ctx.strokeStyle = "#7b8794"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, 5, 10, 0, 0, Math.PI * 2); ctx.stroke();
    }
  });

  const done = [rightFor.size >= 2, bestClips >= 12, triedCore];

  return (
    <div className={styles.lab}>
      <div className={styles.row} role="group" aria-label="Dự đoán">
        <span className={styles.label}>Trước khi đóng khoá K, em đoán:</span>
        <button type="button" className={styles.chip} aria-pressed={guess === "left"} disabled={on} onClick={() => setGuess("left")}>Đầu trái là N</button>
        <button type="button" className={styles.chip} aria-pressed={guess === "right"} disabled={on} onClick={() => setGuess("right")}>Đầu phải là N</button>
      </div>
      <div className={styles.stage}>
        <canvas ref={canvas} aria-label="Ống dây nối với pin, hai la bàn ở hai đầu ống dây." />
      </div>
      <div className={styles.row}>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={power}>{on ? "Mở khoá K" : "Đóng khoá K"}</button>
        <button type="button" className={styles.chip} onClick={flipBattery}>⇄ Đổi chiều dòng điện</button>
        <button type="button" className={styles.chip} aria-pressed={core} onClick={() => { setCore(!core); setTriedCore(true); if (on) setBestClips((b) => Math.max(b, clipsHeld(turns, current) * (!core ? 3 : 1))); }}>Lõi sắt</button>
        <label className={styles.slider}>Số vòng dây: {turns}<input type="range" min={4} max={16} value={turns} onChange={(event) => { const v = Number(event.target.value); adjust(() => setTurns(v), clipsHeld(v, current) * (core ? 3 : 1)); }} /></label>
        <label className={styles.slider}>Cường độ dòng điện: {current.toFixed(1)} A<input type="range" min={0.5} max={3} step={0.5} value={current} onChange={(event) => { const v = Number(event.target.value); adjust(() => setCurrent(v), clipsHeld(turns, v) * (core ? 3 : 1)); }} /></label>
      </div>
      <div className={styles.readout}><span><em>Nam châm điện hút được</em> {clips} kẹp giấy</span></div>
      <div aria-live="polite">
        {result ? <p className={styles.feedback} data-tone={result.right ? "good" : "bad"}>{result.right ? "Đoán đúng! " : "Chưa đúng. "}Đầu {result.north === "left" ? "trái" : "phải"} là cực N: cực N của hai kim la bàn chỉ theo đường sức đi ra từ đầu này.</p> : null}
      </div>
      <p className={styles.rule}><strong>Quy tắc nắm tay phải:</strong> nắm bàn tay phải sao cho bốn ngón tay hướng theo chiều dòng điện chạy qua các vòng dây thì ngón tay cái choãi ra chỉ chiều đường sức từ trong lòng ống dây (đầu ra là cực N).</p>
      <Missions items={[
        { text: `Đoán đúng cực N ở cả hai chiều dòng điện (${rightFor.size}/2)`, done: done[0] },
        { text: `Cho nam châm điện hút từ 12 kẹp giấy trở lên (đã được ${bestClips})`, done: done[1] },
        { text: "Thử đặt lõi sắt vào ống dây", done: done[2] },
      ]} />
      <Conclusion
        ready={done.every(Boolean)}
        question="Khi đổi chiều dòng điện chạy qua ống dây thì sao?"
        options={["Hai cực của ống dây đổi chỗ cho nhau", "Ống dây mất từ tính", "Không có gì thay đổi"]}
        right="Ống dây có dòng điện giống một nam châm thẳng. Chiều dòng điện quyết định cực; số vòng dây, cường độ dòng điện và lõi sắt quyết định nam châm điện mạnh hay yếu."
        wrong="Đổi chiều dòng điện rồi đóng khoá K, nhìn hai kim la bàn."
      />
    </div>
  );
}
