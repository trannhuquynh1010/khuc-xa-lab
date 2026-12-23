"use client";

import { useRef, useState } from "react";
import { fallTime, stepFall, TUBE_HEIGHT, type Tube } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Conclusion, Missions, NORTH, SOUTH, useFrame } from "./shared";

const tubes: { key: Tube; label: string; x: number; color: string }[] = [
  { key: "plastic", label: "Ống nhựa", x: 130, color: "rgba(160, 200, 230, .45)" },
  { key: "aluminium", label: "Ống nhôm", x: 320, color: "rgba(150, 158, 168, .45)" },
  { key: "slit", label: "Ống nhôm xẻ rãnh", x: 510, color: "rgba(150, 158, 168, .45)" },
];
const TOP = 64;
const BOTTOM = 300;
const scale = (BOTTOM - TOP) / TUBE_HEIGHT;

type Run = Record<Tube, { y: number; v: number; t: number; landed: boolean }>;
const fresh = (): Run => ({ plastic: { y: 0, v: 0, t: 0, landed: false }, aluminium: { y: 0, v: 0, t: 0, landed: false }, slit: { y: 0, v: 0, t: 0, landed: false } });

export default function FallingMagnet() {
  const [guess, setGuess] = useState<Tube | null>(null);
  const [run, setRun] = useState<Run>(fresh);
  const [falling, setFalling] = useState(false);
  const [drops, setDrops] = useState(0);
  const [eddy, setEddy] = useState(false);
  const [sawEddy, setSawEddy] = useState(false);
  const live = useRef<Run>(fresh());
  const stage = useRef<HTMLDivElement | null>(null);

  useFrame(stage, (dt) => {
    if (!falling) return;
    const next = { ...live.current };
    let all = true;
    for (const tube of tubes) {
      const item = next[tube.key];
      if (item.landed) continue;
      let state = { y: item.y, v: item.v };
      for (let i = 0; i < 10; i++) state = stepFall(state, tube.key, dt / 10);
      const landed = state.y >= TUBE_HEIGHT;
      next[tube.key] = { y: state.y, v: landed ? 0 : state.v, t: item.t + dt, landed };
      if (!landed) all = false;
    }
    if (eddy && !next.aluminium.landed) setSawEddy(true);
    live.current = next;
    setRun(next);
    if (all) { setFalling(false); setDrops((n) => n + 1); }
  });

  function drop() {
    live.current = fresh();
    setRun(fresh());
    setFalling(true);
  }

  const finished = drops > 0 && !falling;
  const slowest: Tube = "aluminium";
  const done = [drops >= 1 && guess !== null, sawEddy, drops >= 2];

  function magnet(x: number, y: number) {
    return (
      <g transform={`translate(${x} ${y})`}>
        <rect x={-13} y={-22} width={26} height={22} fill={SOUTH} stroke="#171717" strokeWidth={1.5} />
        <rect x={-13} y={0} width={26} height={22} fill={NORTH} stroke="#171717" strokeWidth={1.5} />
        <text y={-6} textAnchor="middle" fill="#fff" fontSize={12} fontWeight={900}>S</text>
        <text y={16} textAnchor="middle" fill="#fff" fontSize={12} fontWeight={900}>N</text>
      </g>
    );
  }

  return (
    <div className={styles.lab}>
      <div className={styles.row} role="group" aria-label="Dự đoán">
        <span className={styles.label}>Thả cùng lúc 3 nam châm giống nhau. Em đoán nam châm nào chạm đáy sau cùng?</span>
        {tubes.map((tube) => <button key={tube.key} type="button" className={styles.chip} disabled={falling} aria-pressed={guess === tube.key} onClick={() => setGuess(tube.key)}>{tube.label}</button>)}
      </div>
      <div className={styles.stage} ref={stage}>
        <svg viewBox="0 0 640 360" role="img" aria-label="Ba ống đứng: ống nhựa, ống nhôm và ống nhôm xẻ rãnh, mỗi ống có một nam châm rơi bên trong.">
          <defs>
            <marker id="fm-up" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#287b3e" /></marker>
          </defs>
          <rect width={640} height={360} fill="#f6f1e7" />
          {tubes.map((tube) => {
            const item = run[tube.key];
            const y = TOP + item.y * scale;
            const braking = tube.key !== "plastic" && falling && !item.landed && item.v > 0.05;
            const strength = tube.key === "aluminium" ? 1 : 0.35;
            return (
              <g key={tube.key}>
                {magnet(tube.x, y)}
                <rect x={tube.x - 22} y={TOP - 26} width={44} height={BOTTOM - TOP + 52} rx={6} fill={tube.color} stroke="#171717" strokeWidth={1.5} />
                {tube.key === "slit" ? <line x1={tube.x} x2={tube.x} y1={TOP - 26} y2={BOTTOM + 26} stroke="#f6f1e7" strokeWidth={4} /> : null}
                {eddy && braking ? (
                  <g opacity={0.35 + 0.65 * strength}>
                    {[-34, 34].map((dy, index) => (
                      <g key={dy}>
                        <ellipse cx={tube.x} cy={y + dy} rx={28} ry={7} fill="none" stroke="#f09a00" strokeWidth={2 + 2 * strength} strokeDasharray={tube.key === "slit" ? "8 10" : undefined} />
                        {/* The two rings circulate opposite ways: one repels the magnet from below, one pulls it from above. */}
                        <path d={index ? `M${tube.x + 6} ${y + dy + 7} l-10 0 m5 -5 l-5 5 l5 5` : `M${tube.x - 6} ${y + dy + 7} l10 0 m-5 -5 l5 5 l-5 5`} fill="none" stroke="#b86e00" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                      </g>
                    ))}
                    <line x1={tube.x + 36} x2={tube.x + 36} y1={y + 14} y2={y - 14 - 16 * strength} stroke="#287b3e" strokeWidth={4} markerEnd="url(#fm-up)" />
                  </g>
                ) : null}
                <text x={tube.x} y={26} textAnchor="middle" fontSize={13} fontWeight={800}>{tube.label}</text>
                <text x={tube.x} y={348} textAnchor="middle" fontSize={13} fontWeight={800} fill={item.landed ? "#287b3e" : "#6c6a65"}>{item.t ? `${item.t.toFixed(2)} s${item.landed ? " ✓" : ""}` : "–"}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className={styles.row}>
        <button type="button" className={`${styles.chip} ${styles.go}`} disabled={falling || !guess} onClick={drop}>▼ Thả cùng lúc</button>
        <button type="button" className={styles.chip} aria-pressed={eddy} onClick={() => setEddy(!eddy)}>{eddy ? "Ẩn dòng điện xoáy" : "Xem dòng điện xoáy"}</button>
        {!guess ? <span className={styles.label}>Chọn dự đoán trước rồi mới thả.</span> : null}
      </div>
      <div aria-live="polite">
        {finished && guess ? <p className={styles.feedback} data-tone={guess === slowest ? "good" : "bad"}>{guess === slowest ? "Đoán đúng! " : "Chưa đúng. "}Ống nhựa {fallTime("plastic").toFixed(2)} s, ống nhôm xẻ rãnh {fallTime("slit").toFixed(1)} s, ống nhôm {fallTime("aluminium").toFixed(1)} s. Nhôm không hút nam châm, vậy cái gì giữ nam châm lại?</p> : null}
      </div>
      <Missions items={[
        { text: "Dự đoán rồi thả 3 nam châm", done: done[0] },
        { text: "Bật “Xem dòng điện xoáy” trong lúc nam châm đang rơi", done: done[1] },
        { text: "Thả thêm một lần nữa để quan sát kĩ", done: done[2] },
      ]} />
      <Conclusion
        ready={done.every(Boolean)}
        question="Vì sao nam châm rơi rất chậm trong ống nhôm?"
        options={[
          "Nam châm rơi làm số đường sức qua thành ống thay đổi, sinh ra dòng điện cảm ứng (dòng điện xoáy); dòng điện này tạo từ trường cản nam châm rơi",
          "Nhôm bị nam châm hút giống như sắt",
          "Không khí trong ống nhôm cản mạnh hơn trong ống nhựa",
        ]}
        right="Đây là cảm ứng điện từ: không cần cuộn dây, chính thành ống kim loại là những vòng dây khép kín. Xẻ rãnh thì dòng điện không chạy vòng quanh ống được nên nam châm rơi nhanh hơn. Ống nhựa không dẫn điện nên không có dòng điện. Phanh từ của tàu điện, xe buýt cũng dùng dòng điện xoáy."
        wrong="Đưa nam châm lại gần ống nhôm khi đứng yên: ống có hút nam châm không? Sau đó xem dòng điện xoáy khi nam châm rơi."
      />
    </div>
  );
}
