"use client";

import { useMemo, useRef, useState } from "react";
import { barPoles, clipsHeld, fieldAt, fieldLines, solenoidNorth, type Pole } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { arrowHead, Conclusion, drawBar, drawLine, H, Missions, NORTH, SOUTH, useFrame, useSharpCanvas, W } from "./shared";

const LEFT = 220;
const RIGHT = 420;
const CY = 165;
const RY = 58;
const RX = 11;

type Filing = { x: number; y: number; angle: number; rest: number; field: number; strength: number };

/**
 * One continuous helix seen from the side: psi runs along the wire, starting at the bottom of the left end.
 * The front half of each turn (sin psi > 0) bulges left and runs upward as psi grows.
 */
function helixPoint(psi: number, pitch: number) {
  return { x: LEFT + (pitch * psi) / (2 * Math.PI) - RX * Math.sin(psi), y: CY + RY * Math.cos(psi) };
}

function strokeHelix(ctx: CanvasRenderingContext2D, turns: number, front: boolean) {
  const pitch = (RIGHT - LEFT) / turns;
  for (let i = 0; i < turns; i++) {
    const start = 2 * Math.PI * i + (front ? 0 : Math.PI);
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const p = helixPoint(start + (k / 24) * Math.PI, pitch);
      if (k) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
    }
    ctx.stroke();
  }
}

/** Places on the table where no iron filings fall: battery, wires, compasses, paper clips. */
function covered(x: number, y: number, coil: boolean) {
  if (Math.hypot(x - 120, y - CY) < 30 || Math.hypot(x - 520, y - CY) < 30) return true;
  return coil && (y > 296 || (x > 455 && y > 232));
}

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
  const [magnet, setMagnet] = useState(false);
  const [showLines, setShowLines] = useState(true);
  const [filingsFor, setFilingsFor] = useState<Set<string>>(new Set());
  const filings = useRef<Filing[]>([]);
  const phase = useRef(0);
  const needles = useRef([-Math.PI / 2, -Math.PI / 2]);

  const north = solenoidNorth(frontUp);
  const clips = on ? clipsHeld(turns, current) * (core ? 3 : 1) : 0;

  const active = on || magnet;
  const field = useMemo(() => {
    if (!active) return { poles: [] as Pole[], lines: [] as { x: number; y: number }[][], inside: [] as number[] };
    // The coil and the bar magnet use the same model, so their filings and field lines look the same.
    const length = RIGHT - LEFT + 20;
    const poles = barPoles((LEFT + RIGHT) / 2, CY, north === "right" ? 0 : Math.PI, length, 80);
    const body = (x: number, y: number) => Math.abs(x - (LEFT + RIGHT) / 2) < length / 2 + 2 && Math.abs(y - CY) < (magnet ? 36 : RY);
    const lines = fieldLines(poles, { w: W, h: H }, 4, true)
      .filter((line) => line.length > 4 && !body(line[Math.floor(line.length / 2)].x, line[Math.floor(line.length / 2)].y));
    const inside = magnet ? [] : [0, -20, 20, -40, 40];
    return { poles, lines, inside };
  }, [active, magnet, north]);

  function sprinkle() {
    const list: Filing[] = [];
    let guard = 0;
    while (list.length < 1100 && guard++ < 5000) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      if (covered(x, y, false)) continue;
      const rest = Math.random() * Math.PI;
      list.push({ x, y, angle: rest, rest, field: 0, strength: 0 });
    }
    filings.current = list;
    alignedFor.current = null;
    setShowLines(false); // filings and drawn lines together are hard to read
    if (active) setFilingsFor((old) => new Set(old).add(magnet ? "magnet" : "coil"));
  }

  // Filings line up with the field: set each one's direction and how dark it looks.
  const alignedFor = useRef<unknown>(null);
  function align() {
    const list = filings.current;
    alignedFor.current = field;
    if (!list.length) return;
    const strengths = list.map((f) => {
      const b = fieldAt(field.poles, f.x, f.y);
      f.field = Math.atan2(b.y, b.x);
      return Math.hypot(b.x, b.y);
    });
    const ref = [...strengths].sort((x, y) => x - y)[Math.floor(strengths.length * 0.9)] || 1;
    list.forEach((f, i) => { f.strength = Math.min(1, 0.15 + 0.85 * Math.sqrt(strengths[i] / ref)); });
  }

  function power() {
    const next = !on;
    setOn(next);
    if (next && guess) {
      const right = guess === north;
      setResult({ right, north });
      if (right) setRightFor((old) => new Set(old).add(frontUp));
    }
    if (next && filings.current.length) setFilingsFor((old) => new Set(old).add("coil"));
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

  // Compasses at both ends point along the field (or to the Earth's north when there is none).
  function drawCompasses(ctx: CanvasRenderingContext2D, dt: number) {
    [[120, CY], [520, CY]].forEach(([x, y], index) => {
      let target = -Math.PI / 2;
      if (active) { const b = fieldAt(field.poles, x, y); target = Math.atan2(b.y, b.x); }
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
  }

  useFrame(canvas, (dt) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    if (on) phase.current = (phase.current + dt * (0.4 + current * 0.5)) % 1;
    ctx.fillStyle = "#f6f1e7";
    ctx.fillRect(0, 0, W, H);
    const pitch = (RIGHT - LEFT) / turns;

    // Iron filings on the table: scattered at random until there is a field, then they line up.
    if (alignedFor.current !== field) align();
    ctx.lineCap = "round";
    ctx.lineWidth = 1.4;
    for (const f of filings.current) {
      if (!magnet && covered(f.x, f.y, true)) continue;
      let target = active ? f.field : f.rest;
      while (target - f.angle > Math.PI / 2) target -= Math.PI;
      while (target - f.angle < -Math.PI / 2) target += Math.PI;
      f.angle += (target - f.angle) * Math.min(1, dt * 5);
      ctx.strokeStyle = `rgba(40, 40, 44, ${active ? f.strength : 0.4})`;
      ctx.beginPath();
      ctx.moveTo(f.x - Math.cos(f.angle) * 4, f.y - Math.sin(f.angle) * 4);
      ctx.lineTo(f.x + Math.cos(f.angle) * 4, f.y + Math.sin(f.angle) * 4);
      ctx.stroke();
    }
    if (magnet) {
      if (showLines) for (const line of field.lines) drawLine(ctx, line, "rgba(214, 40, 40, .8)");
      drawBar(ctx, (LEFT + RIGHT) / 2, CY, north === "right" ? 0 : Math.PI, RIGHT - LEFT + 20, 70);
      drawCompasses(ctx, dt);
      return;
    }

    // Iron core and the back halves of the turns.
    if (core) {
      ctx.fillStyle = "#8e959c";
      ctx.fillRect(LEFT - 34, CY - 22, RIGHT - LEFT + 68, 44);
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#e0b48d";
    strokeHelix(ctx, turns, false);
    if (showLines) for (const line of field.lines) drawLine(ctx, line, "rgba(214, 40, 40, .8)");
    if (on && showLines) {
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
    // Front halves of the helix, with the current shown moving along them.
    ctx.strokeStyle = on ? "#c8641c" : "#a8693a";
    ctx.lineWidth = 4;
    strokeHelix(ctx, turns, true);
    if (on) {
      ctx.fillStyle = "#ffd23f";
      for (let i = 0; i < turns; i++) {
        for (let k = 0; k < 3; k++) {
          const t = (phase.current + k / 3) % 1;
          const p = helixPoint(2 * Math.PI * i + (frontUp ? t : 1 - t) * Math.PI, pitch);
          ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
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

    drawCompasses(ctx, dt);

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


  const done = [rightFor.size >= 2, bestClips >= 12, triedCore, filingsFor.size >= 2];

  return (
    <div className={styles.lab}>
      <div className={styles.row} role="group" aria-label="Ống dây hay nam châm thẳng">
        <button type="button" className={styles.chip} aria-pressed={!magnet} onClick={() => { setMagnet(false); if (on && filings.current.length) setFilingsFor((old) => new Set(old).add("coil")); }}>Ống dây</button>
        <button type="button" className={styles.chip} aria-pressed={magnet} onClick={() => { setMagnet(true); if (filings.current.length) setFilingsFor((old) => new Set(old).add("magnet")); }}>Thay bằng nam châm thẳng</button>
      </div>
      <div className={styles.row} role="group" aria-label="Dự đoán" hidden={magnet}>
        <span className={styles.label}>Trước khi đóng khoá K, em đoán:</span>
        <button type="button" className={styles.chip} aria-pressed={guess === "left"} disabled={on} onClick={() => setGuess("left")}>Đầu trái là N</button>
        <button type="button" className={styles.chip} aria-pressed={guess === "right"} disabled={on} onClick={() => setGuess("right")}>Đầu phải là N</button>
      </div>
      <div className={styles.stage}>
        <canvas ref={canvas} aria-label="Ống dây nối với pin, hai la bàn ở hai đầu ống dây." />
      </div>
      <div className={styles.row}>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={sprinkle}>✦ Rắc mạt sắt</button>
        <button type="button" className={styles.chip} onClick={() => { filings.current = []; setShowLines(true); }}>Dọn mạt sắt</button>
        <button type="button" className={styles.chip} aria-pressed={showLines} onClick={() => setShowLines(!showLines)}>{showLines ? "Ẩn đường sức từ" : "Hiện đường sức từ"}</button>
        <span className={styles.label}>{magnet ? "Rắc mạt sắt quanh nam châm thẳng, so với hình mạt sắt quanh ống dây." : on ? "Rắc mạt sắt quanh ống dây đang có dòng điện." : "Rắc mạt sắt rồi đóng khoá K: mạt sắt sẽ xếp lại."}</span>
      </div>
      <div className={styles.row} hidden={magnet}>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={power}>{on ? "Mở khoá K" : "Đóng khoá K"}</button>
        <button type="button" className={styles.chip} onClick={flipBattery}>⇄ Đổi chiều dòng điện</button>
        <button type="button" className={styles.chip} aria-pressed={core} onClick={() => { setCore(!core); setTriedCore(true); if (on) setBestClips((b) => Math.max(b, clipsHeld(turns, current) * (!core ? 3 : 1))); }}>Lõi sắt</button>
        <label className={styles.slider}>Số vòng dây: {turns}<input type="range" min={4} max={16} value={turns} onChange={(event) => { const v = Number(event.target.value); adjust(() => setTurns(v), clipsHeld(v, current) * (core ? 3 : 1)); }} /></label>
        <label className={styles.slider}>Cường độ dòng điện: {current.toFixed(1)} A<input type="range" min={0.5} max={3} step={0.5} value={current} onChange={(event) => { const v = Number(event.target.value); adjust(() => setCurrent(v), clipsHeld(turns, v) * (core ? 3 : 1)); }} /></label>
      </div>
      <div className={styles.readout} hidden={magnet}><span><em>Nam châm điện hút được</em> {clips} kẹp giấy</span></div>
      <div aria-live="polite">
        {result ? <p className={styles.feedback} data-tone={result.right ? "good" : "bad"}>{result.right ? "Đoán đúng! " : "Chưa đúng. "}Đầu {result.north === "left" ? "trái" : "phải"} là cực N: cực N của hai kim la bàn chỉ theo đường sức đi ra từ đầu này.</p> : null}
      </div>
      <p className={styles.rule}><strong>Quy tắc nắm tay phải:</strong> nắm bàn tay phải sao cho bốn ngón tay hướng theo chiều dòng điện chạy qua các vòng dây thì ngón tay cái choãi ra chỉ chiều đường sức từ trong lòng ống dây (đầu ra là cực N).</p>
      <Missions items={[
        { text: `Đoán đúng cực N ở cả hai chiều dòng điện (${rightFor.size}/2)`, done: done[0] },
        { text: `Cho nam châm điện hút từ 12 kẹp giấy trở lên (đã được ${bestClips})`, done: done[1] },
        { text: "Thử đặt lõi sắt vào ống dây", done: done[2] },
        { text: `Rắc mạt sắt quanh ống dây có dòng điện và quanh nam châm thẳng, so sánh hai hình (${filingsFor.size}/2)`, done: done[3] },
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
