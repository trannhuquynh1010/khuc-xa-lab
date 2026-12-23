"use client";

import { useMemo, useRef, useState } from "react";
import { barPoles, fieldAt, fieldLines, type Pole } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Conclusion, drawBar, drawLine, H, Missions, NORTH, SOUTH, toStage, useFrame, useSharpCanvas, W } from "./shared";

type Layout = "bar" | "u" | "attract" | "repel";
const layouts: { key: Layout; label: string }[] = [
  { key: "bar", label: "Nam châm thẳng" },
  { key: "u", label: "Nam châm chữ U" },
  { key: "attract", label: "Hai cực khác tên" },
  { key: "repel", label: "Hai cực cùng tên" },
];

type Bar = { cx: number; cy: number; angle: number; length: number; width: number };

function scene(layout: Layout): { poles: Pole[]; bars: Bar[]; u: boolean } {
  if (layout === "u") {
    const rows = [-14, 0, 14];
    return {
      poles: [...rows.map((t) => ({ x: 404, y: 120 + t, q: 1 / 3 })), ...rows.map((t) => ({ x: 404, y: 240 + t, q: -1 / 3 }))],
      bars: [],
      u: true,
    };
  }
  if (layout === "bar") {
    const bar = { cx: 320, cy: 180, angle: 0, length: 200, width: 50 };
    return { poles: barPoles(bar.cx, bar.cy, bar.angle, bar.length, bar.width), bars: [bar], u: false };
  }
  const left = { cx: 185, cy: 180, angle: 0, length: 190, width: 46 };
  const right = { cx: 455, cy: 180, angle: layout === "attract" ? 0 : Math.PI, length: 190, width: 46 };
  return { poles: [...barPoles(left.cx, left.cy, left.angle, left.length, left.width), ...barPoles(right.cx, right.cy, right.angle, right.length, right.width)], bars: [left, right], u: false };
}

function insideBody(layout: Layout, bars: Bar[], x: number, y: number) {
  if (layout === "u") return (x > 236 && x < 410 && ((y > 96 && y < 144) || (y > 216 && y < 264))) || (x > 204 && x < 290 && y > 96 && y < 264 && Math.hypot(x - 290, y - 180) > 34);
  return bars.some((bar) => Math.abs(x - bar.cx) < bar.length / 2 + 2 && Math.abs(y - bar.cy) < bar.width / 2 + 2);
}

function drawU(ctx: CanvasRenderingContext2D) {
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#171717";
  ctx.fillStyle = "#9aa3ad";
  ctx.beginPath();
  ctx.moveTo(410, 96); ctx.lineTo(290, 96);
  ctx.arc(290, 180, 84, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(410, 264); ctx.lineTo(410, 216); ctx.lineTo(290, 216);
  ctx.arc(290, 180, 36, Math.PI / 2, -Math.PI / 2, false);
  ctx.lineTo(410, 144); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = NORTH; ctx.fillRect(350, 96, 60, 48); ctx.strokeRect(350, 96, 60, 48);
  ctx.fillStyle = SOUTH; ctx.fillRect(350, 216, 60, 48); ctx.strokeRect(350, 216, 60, 48);
  ctx.fillStyle = "#fff"; ctx.font = "900 20px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("N", 380, 121); ctx.fillText("S", 380, 241);
}

type Filing = { x: number; y: number; angle: number; start: number; delay: number; alpha: number };

export default function FieldLines() {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useSharpCanvas(canvas);
  const [layout, setLayout] = useState<Layout>("bar");
  const [showLines, setShowLines] = useState(false);
  const [sprinkled, setSprinkled] = useState<Set<Layout>>(new Set());
  const [compassSpots, setCompassSpots] = useState(0);
  const [linesSeen, setLinesSeen] = useState(false);
  const filings = useRef<Filing[]>([]);
  const time = useRef(0);
  const compass = useRef({ x: 540, y: 70, angle: -Math.PI / 2, dragging: false });

  const current = useMemo(() => {
    const value = scene(layout);
    const lines = fieldLines(value.poles, { w: W, h: H }, value.u ? 5 : 4, true)
      .filter((line) => line.length > 4 && !insideBody(layout, value.bars, line[Math.floor(line.length / 2)].x, line[Math.floor(line.length / 2)].y));
    return { ...value, lines };
  }, [layout]);

  function sprinkle() {
    const list: Filing[] = [];
    const strengths: number[] = [];
    let guard = 0;
    while (list.length < 1300 && guard++ < 6000) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      if (insideBody(layout, current.bars, x, y)) continue;
      const b = fieldAt(current.poles, x, y);
      const strength = Math.hypot(b.x, b.y);
      strengths.push(strength);
      list.push({ x, y, angle: Math.atan2(b.y, b.x), start: Math.random() * Math.PI, delay: Math.random() * 0.6, alpha: strength });
    }
    const sorted = [...strengths].sort((a, b) => a - b);
    const ref = sorted[Math.floor(sorted.length * 0.9)] || 1;
    for (const filing of list) filing.alpha = Math.min(1, 0.12 + 0.88 * Math.sqrt(filing.alpha / ref));
    filings.current = list;
    time.current = 0;
    setSprinkled((old) => new Set(old).add(layout));
  }

  function choose(next: Layout) {
    setLayout(next);
    filings.current = [];
  }

  useFrame(canvas, (dt) => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    time.current += dt;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#f6f1e7";
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = "round";
    for (const filing of filings.current) {
      const t = Math.max(0, Math.min(1, (time.current - filing.delay) / 0.9));
      if (t <= 0) continue;
      const ease = 1 - Math.pow(1 - t, 3);
      let target = filing.angle;
      while (target - filing.start > Math.PI / 2) target -= Math.PI;
      while (target - filing.start < -Math.PI / 2) target += Math.PI;
      const angle = filing.start + (target - filing.start) * ease;
      ctx.strokeStyle = `rgba(40, 40, 44, ${filing.alpha * Math.min(1, t * 2)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(filing.x - Math.cos(angle) * 4, filing.y - Math.sin(angle) * 4);
      ctx.lineTo(filing.x + Math.cos(angle) * 4, filing.y + Math.sin(angle) * 4);
      ctx.stroke();
    }
    if (showLines) for (const line of current.lines) drawLine(ctx, line, "rgba(214, 40, 40, .85)");
    if (current.u) drawU(ctx);
    for (const bar of current.bars) drawBar(ctx, bar.cx, bar.cy, bar.angle, bar.length, bar.width);

    // Compass: its red end turns along the field.
    const c = compass.current;
    const b = fieldAt(current.poles, c.x, c.y);
    const target = Math.atan2(b.y, b.x);
    let delta = target - c.angle;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    c.angle += delta * Math.min(1, dt * 8);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#171717";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.rotate(c.angle);
    ctx.fillStyle = NORTH;
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(0, -5); ctx.lineTo(0, 5); ctx.fill();
    ctx.fillStyle = SOUTH;
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(0, -5); ctx.lineTo(0, 5); ctx.fill();
    ctx.restore();
  });

  const moved = useRef(0);
  const missionsDone = [sprinkled.size >= 3, compassSpots >= 3, linesSeen];

  return (
    <div className={styles.lab}>
      <div className={styles.row} role="group" aria-label="Cách đặt nam châm">
        {layouts.map((item) => <button key={item.key} type="button" className={styles.chip} aria-pressed={layout === item.key} onClick={() => choose(item.key)}>{item.label}</button>)}
      </div>
      <div className={styles.stage}>
        <canvas
          ref={canvas}
          aria-label="Mặt bàn có nam châm, mạt sắt và la bàn. Kéo la bàn để xem kim chỉ hướng nào."
          onPointerDown={(event) => {
            const p = toStage(event.currentTarget, event);
            const c = compass.current;
            if (Math.hypot(p.x - c.x, p.y - c.y) > 34) return;
            c.dragging = true;
            moved.current = 0;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const c = compass.current;
            if (!c.dragging) return;
            const p = toStage(event.currentTarget, event);
            moved.current += Math.hypot(p.x - c.x, p.y - c.y);
            c.x = Math.max(22, Math.min(W - 22, p.x));
            c.y = Math.max(22, Math.min(H - 22, p.y));
          }}
          onPointerUp={() => {
            const c = compass.current;
            if (c.dragging && moved.current > 60) setCompassSpots((n) => n + 1);
            c.dragging = false;
          }}
        />
      </div>
      <div className={styles.row}>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={sprinkle}>✦ Rắc mạt sắt</button>
        <button type="button" className={styles.chip} aria-pressed={showLines} onClick={() => { setShowLines(!showLines); setLinesSeen(true); }}>{showLines ? "Ẩn đường sức từ" : "Hiện đường sức từ"}</button>
        <span className={styles.label}>Kéo la bàn (vòng tròn trắng) đi quanh nam châm.</span>
      </div>
      <Missions items={[
        { text: `Rắc mạt sắt với 3 cách đặt nam châm (${Math.min(3, sprinkled.size)}/3)`, done: missionsDone[0] },
        { text: `Kéo la bàn tới 3 chỗ khác nhau (${Math.min(3, compassSpots)}/3)`, done: missionsDone[1] },
        { text: "Hiện đường sức từ, so với hình mạt sắt", done: missionsDone[2] },
      ]} />
      <Conclusion
        ready={missionsDone.every(Boolean)}
        question="Bên ngoài nam châm, đường sức từ có chiều thế nào?"
        options={["Đi ra từ cực Bắc (N), đi vào cực Nam (S)", "Đi ra từ cực Nam (S), đi vào cực Bắc (N)", "Không có chiều, chỉ là hình mạt sắt xếp lại"]}
        right="Kim la bàn đặt ở đâu thì cực N của kim chỉ theo chiều đường sức ở đó. Chỗ mạt sắt xếp dày (gần hai cực) là chỗ từ trường mạnh."
        wrong="Đặt la bàn sát cực N của nam châm rồi xem đầu đỏ (N) của kim chỉ ra xa hay chỉ vào nam châm."
      />
    </div>
  );
}
