"use client";

import { useRef, useState } from "react";
import { motorCurrent, stepMotor, type MotorMode, type MotorState } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Conclusion, Missions, NORTH, SOUTH, useFrame } from "./shared";

const modes: { key: MotorMode; label: string; note: string }[] = [
  { key: "none", label: "Không có cổ góp", note: "Dòng điện trong khung luôn chạy một chiều." },
  { key: "commutator", label: "Có cổ góp", note: "Cứ nửa vòng, cổ góp đảo chiều dòng điện trong khung." },
  { key: "half", label: "Động cơ của em (cạo nửa trục)", note: "Nửa vòng có dòng điện, nửa vòng khung quay nhờ đà." },
];

const R = 92;
const CX = 320;
const CY = 175;

export default function Motor() {
  const [mode, setMode] = useState<MotorMode>("none");
  const [on, setOn] = useState(false);
  const [battery, setBattery] = useState<1 | -1>(1);
  const [magnet, setMagnet] = useState<1 | -1>(1);
  const [slow, setSlow] = useState(false);
  const [view, setView] = useState<MotorState>({ theta: 0.35, omega: 0 });
  const [seen, setSeen] = useState({ rocked: false, commutator: false, half: false, reversed: false });
  const state = useRef<MotorState>({ theta: 0.35, omega: 0 });
  const runTime = useRef(0);
  const directions = useRef(new Set<number>());
  const stage = useRef<HTMLDivElement | null>(null);

  useFrame(stage, (dt) => {
    const scale = slow ? 0.25 : 1;
    let next = state.current;
    for (let i = 0; i < 4; i++) next = stepMotor(next, mode, battery, magnet, on, (dt * scale) / 4);
    state.current = next;
    setView(next);
    if (!on) { runTime.current = 0; return; }
    runTime.current += dt;
    const rpm = Math.abs((next.omega / (2 * Math.PI)) * 60);
    if (mode === "none" && runTime.current > 5 && !seen.rocked) setSeen((old) => ({ ...old, rocked: true }));
    if (mode === "commutator" && rpm > 100 && !seen.commutator) setSeen((old) => ({ ...old, commutator: true }));
    if (mode === "half" && rpm > 40 && !seen.half) setSeen((old) => ({ ...old, half: true }));
    if (mode !== "none" && rpm > 60) {
      directions.current.add(Math.sign(next.omega));
      if (directions.current.size === 2 && !seen.reversed) setSeen((old) => ({ ...old, reversed: true }));
    }
  });

  function choose(next: MotorMode) {
    setMode(next);
    state.current = { theta: 0.35, omega: 0 };
    runTime.current = 0;
  }

  const { theta, omega } = view;
  const current = on ? motorCurrent(mode, theta, battery) : 0;
  const ax = CX + R * Math.cos(theta);
  const ay = CY - R * Math.sin(theta);
  const bx = CX - R * Math.cos(theta);
  const by = CY + R * Math.sin(theta);
  const fieldRight = magnet === 1;
  // Force on side A is up for current out of the screen with the field to the right.
  const forceA = current * magnet;
  const rpm = Math.round((omega / (2 * Math.PI)) * 60);
  const done = [seen.rocked, seen.commutator, seen.half, seen.reversed];

  function side(x: number, y: number, sign: number, force: number) {
    return (
      <g transform={`translate(${x} ${y})`}>
        <circle r={16} fill="#f3c08b" stroke="#8a4b17" strokeWidth={3} />
        {sign > 0 ? <circle r={4.5} fill="#171717" /> : sign < 0 ? <path d="M-8 -8 L8 8 M8 -8 L-8 8" stroke="#171717" strokeWidth={3} strokeLinecap="round" /> : null}
        {force ? <line x1={0} x2={0} y1={force > 0 ? -20 : 20} y2={force > 0 ? -70 : 70} stroke="#171717" strokeWidth={5} markerEnd="url(#mo-force)" /> : null}
      </g>
    );
  }

  return (
    <div className={styles.lab}>
      <div className={styles.row} role="group" aria-label="Loại động cơ">
        {modes.map((item) => <button key={item.key} type="button" className={styles.chip} aria-pressed={mode === item.key} onClick={() => choose(item.key)}>{item.label}</button>)}
      </div>
      <div className={styles.stage} ref={stage}>
        <svg viewBox="0 0 640 360" role="img" aria-label="Khung dây nhìn từ đầu trục, nằm giữa hai cực nam châm. Mũi tên đen là lực từ lên hai cạnh khung.">
          <defs>
            <marker id="mo-force" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#171717" /></marker>
            <marker id="mo-field" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#d62828" /></marker>
          </defs>
          <rect width={640} height={360} fill="#f6f1e7" />
          <rect x={22} y={70} width={84} height={210} rx={10} fill={fieldRight ? NORTH : SOUTH} stroke="#171717" strokeWidth={2} />
          <rect x={534} y={70} width={84} height={210} rx={10} fill={fieldRight ? SOUTH : NORTH} stroke="#171717" strokeWidth={2} />
          <text x={64} y={186} textAnchor="middle" fill="#fff" fontSize={30} fontWeight={900}>{fieldRight ? "N" : "S"}</text>
          <text x={576} y={186} textAnchor="middle" fill="#fff" fontSize={30} fontWeight={900}>{fieldRight ? "S" : "N"}</text>
          {[95, 135, 215, 255].map((y) => <line key={y} x1={fieldRight ? 118 : 522} x2={fieldRight ? 522 : 118} y1={y} y2={y} stroke="#d62828" strokeWidth={1.6} strokeDasharray="7 6" opacity={0.55} markerEnd="url(#mo-field)" />)}
          <circle cx={CX} cy={CY} r={R} fill="none" stroke="#bdb5a6" strokeWidth={1.5} strokeDasharray="4 6" />
          <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#b8692e" strokeWidth={7} strokeLinecap="round" opacity={0.8} />
          <circle cx={CX} cy={CY} r={7} fill="#555" />
          {side(ax, ay, current, forceA)}
          {side(bx, by, -current, -forceA)}
          <text x={ax + 22} y={ay - 18} fontSize={14} fontWeight={900} fill="#8a4b17">A</text>
          <text x={320} y={344} textAnchor="middle" fontSize={14} fontWeight={800} fill={current ? "#287b3e" : "#6c6a65"}>{!on ? "Khoá K đang mở" : current ? "Có dòng điện trong khung" : "Không có dòng điện: khung quay nhờ đà"}</text>
        </svg>
      </div>
      <div className={styles.row}>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={() => setOn(!on)}>{on ? "Mở khoá K" : "Đóng khoá K"}</button>
        <button type="button" className={styles.chip} onClick={() => setBattery(battery === 1 ? -1 : 1)}>⇄ Đảo cực pin</button>
        <button type="button" className={styles.chip} onClick={() => setMagnet(magnet === 1 ? -1 : 1)}>⇄ Đổi chỗ hai cực nam châm</button>
        <button type="button" className={styles.chip} aria-pressed={slow} onClick={() => setSlow(!slow)}>Quay chậm ×¼</button>
      </div>
      <div className={styles.readout}>
        <span><em>Tốc độ</em> {Math.abs(rpm)} vòng/phút</span>
        <span><em>Chiều quay</em> {Math.abs(rpm) < 5 ? "đứng yên / lắc" : rpm > 0 ? "ngược kim đồng hồ ↺" : "cùng kim đồng hồ ↻"}</span>
        <span><em>Chế độ</em> {modes.find((item) => item.key === mode)?.note}</span>
      </div>
      <Missions items={[
        { text: "Không có cổ góp: đóng K và chờ xem khung có quay mãi không", done: done[0] },
        { text: "Có cổ góp: cho động cơ quay trên 100 vòng/phút", done: done[1] },
        { text: "Động cơ của em: cho quay trên 40 vòng/phút", done: done[2] },
        { text: "Làm động cơ quay theo chiều ngược lại", done: done[3] },
      ]} />
      <Conclusion
        ready={done.every(Boolean)}
        question="Vì sao động cơ pin – nam châm – dây đồng phải cạo sạch sơn ở một đầu trục chỉ một nửa vòng?"
        options={[
          "Để dòng điện chỉ chạy trong nửa vòng lực từ đẩy khung quay đúng chiều; nửa vòng còn lại khung quay tiếp nhờ đà",
          "Để dây nhẹ hơn nên quay nhanh hơn",
          "Để nam châm hút dây đồng mạnh hơn",
        ]}
        right="Nếu có dòng điện cả vòng, nửa vòng sau lực từ lại kéo khung quay ngược, nên khung chỉ lắc qua lắc lại. Động cơ thật dùng cổ góp để đảo chiều dòng điện mỗi nửa vòng."
        wrong="Chọn “Không có cổ góp”, đóng K rồi xem khung dừng ở đâu. Sau đó so với “Động cơ của em”."
      />
    </div>
  );
}
