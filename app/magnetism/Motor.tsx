"use client";

import { useRef, useState } from "react";
import { motorCurrent, stepMotor, type MotorMode, type MotorState } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Arrow, Box, makeProject, pts, type Pt } from "./oblique";
import { Conclusion, Missions, NORTH, SOUTH, useFrame } from "./shared";

// DC motor drawn in 3-D: the axle runs away from the student, the field runs left to right.
const P = makeProject(320, 175, 0.42, 0.28);
const R = 78; // distance of sides AB and CD from the axle
const HALF = 95; // half the length of AB and CD
const COMM_D = -135; // commutator, in front of the coil
const COMM_R = 15;

const modes: { key: MotorMode; label: string; note: string }[] = [
  { key: "commutator", label: "Động cơ điện một chiều (có cổ góp)", note: "Cổ góp gồm hai nửa vành khuyên: cứ nửa vòng, dòng điện trong khung đổi chiều." },
  { key: "none", label: "Bỏ cổ góp (hai vành khuyên)", note: "Dòng điện trong khung luôn chạy một chiều." },
  { key: "half", label: "Động cơ của em (cạo nửa trục)", note: "Nửa vòng có dòng điện, nửa vòng khung quay nhờ đà." },
];

type Guess = { ab: "up" | "down" | null; cd: "up" | "down" | null; spin: "ccw" | "cw" | null };
const noGuess: Guess = { ab: null, cd: null, spin: null };

function ring(center: Pt, from: number, to: number, r = COMM_R): Pt[] {
  return Array.from({ length: 19 }, (_, i) => { const a = from + ((to - from) * i) / 18; return [center[0] + r * Math.cos(a), center[1] - r * Math.sin(a)] as const; });
}

/** A battery/magnet combination different from the current one. */
function otherSetup(battery: 1 | -1, magnet: 1 | -1): [1 | -1, 1 | -1] {
  let next: [1 | -1, 1 | -1];
  do next = [Math.random() < 0.5 ? 1 : -1, Math.random() < 0.5 ? 1 : -1];
  while (next[0] === battery && next[1] === magnet);
  return next;
}

export default function Motor() {
  const [mode, setMode] = useState<MotorMode>("commutator");
  const [on, setOn] = useState(false);
  const [battery, setBattery] = useState<1 | -1>(1);
  const [magnet, setMagnet] = useState<1 | -1>(1);
  const [slow, setSlow] = useState(true);
  const [guess, setGuess] = useState<Guess>(noGuess);
  const [verdict, setVerdict] = useState<{ ab: boolean; cd: boolean; spin: boolean } | null>(null);
  const [rounds, setRounds] = useState(0);
  const [view, setView] = useState<MotorState & { phase: number }>({ theta: 0, omega: 0, phase: 0 });
  const [seen, setSeen] = useState({ rocked: false, reversed: false, half: false });
  const state = useRef<MotorState>({ theta: 0, omega: 0 });
  const phase = useRef(0);
  const runTime = useRef(0);
  const directions = useRef(new Set<number>());
  const stage = useRef<HTMLDivElement | null>(null);

  useFrame(stage, (dt) => {
    const scale = slow ? 0.3 : 1;
    let next = state.current;
    for (let i = 0; i < 4; i++) next = stepMotor(next, mode, battery, magnet, on, (dt * scale) / 4);
    state.current = next;
    if (on) phase.current = (phase.current + dt * 0.8) % 1;
    // Re-draw only when something moves, so a still motor costs nothing.
    if (on || Math.abs(next.omega) > 1e-4 || next.theta !== view.theta) setView({ ...next, phase: phase.current });
    if (!on) { runTime.current = 0; return; }
    runTime.current += dt;
    const rpm = Math.abs((next.omega / (2 * Math.PI)) * 60);
    if (mode === "none" && runTime.current > 5 && !seen.rocked) setSeen((old) => ({ ...old, rocked: true }));
    if (mode === "half" && rpm > 15 && !seen.half) setSeen((old) => ({ ...old, half: true }));
    if (mode !== "none" && rpm > 15) {
      directions.current.add(Math.sign(next.omega));
      if (directions.current.size === 2 && !seen.reversed) setSeen((old) => ({ ...old, reversed: true }));
    }
  });

  function restart(change?: { mode?: MotorMode; battery?: 1 | -1; magnet?: 1 | -1 }) {
    if (change?.mode) setMode(change.mode);
    if (change?.battery) setBattery(change.battery);
    if (change?.magnet) setMagnet(change.magnet);
    state.current = { theta: 0, omega: 0 };
    runTime.current = 0;
    setOn(false);
    setGuess(noGuess);
    setVerdict(null);
  }

  // At the start the coil lies flat (its plane along the field): AB on the right, CD on the left.
  const startUp = battery * magnet > 0; // force on AB at the start
  const answer = { ab: startUp ? "up" : "down", cd: startUp ? "down" : "up", spin: startUp ? "ccw" : "cw" } as const;
  const ready = Boolean(guess.ab && guess.cd && guess.spin);

  function toggle() {
    if (on) { setOn(false); return; }
    setOn(true);
    if (ready && !verdict && Math.abs(state.current.theta) < 0.01) {
      const result = { ab: guess.ab === answer.ab, cd: guess.cd === answer.cd, spin: guess.spin === answer.spin };
      setVerdict(result);
      if (result.ab && result.cd && result.spin) setRounds((n) => n + 1);
    }
  }

  function randomSetup() {
    const next = otherSetup(battery, magnet);
    restart({ battery: next[0], magnet: next[1] });
  }

  const { theta, omega } = view;
  const current = on ? motorCurrent(mode, theta, battery) : 0; // in AB, toward the student when positive
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const A = P(R * c, R * s, -HALF);
  const B = P(R * c, R * s, HALF);
  const C = P(-R * c, -R * s, HALF);
  const D = P(-R * c, -R * s, -HALF);
  const mid1 = P(R * c, R * s, 0);
  const mid2 = P(-R * c, -R * s, 0);
  const forceUp = current * magnet; // force on AB: up when positive
  const commCenter = P(0, 0, COMM_D);
  const leadA = P(COMM_R * c, COMM_R * s, COMM_D + 8);
  const leadD = P(-COMM_R * c, -COMM_R * s, COMM_D + 8);
  const rpm = Math.round((omega / (2 * Math.PI)) * 60);
  const northLeft = magnet === 1;

  // Current dots run D → C → B → A when the current in AB comes toward the student.
  const loop = current > 0 ? [D, C, B, A] : [A, B, C, D];
  const lengths = loop.slice(1).map((p, i) => Math.hypot(p[0] - loop[i][0], p[1] - loop[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  const dots = current ? Array.from({ length: 10 }, (_, k) => {
    let d = ((view.phase + k / 10) % 1) * total;
    let i = 0;
    while (i < 2 && d > lengths[i]) { d -= lengths[i]; i++; }
    const t = d / (lengths[i] || 1);
    return [loop[i][0] + (loop[i + 1][0] - loop[i][0]) * t, loop[i][1] + (loop[i + 1][1] - loop[i][1]) * t] as const;
  }) : [];
  const dirArrow = (from: Pt, to: Pt) => {
    const m: Pt = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    return <polygon points={pts([[m[0] + 11 * Math.cos(angle), m[1] + 11 * Math.sin(angle)], [m[0] + 11 * Math.cos(angle + 2.5), m[1] + 11 * Math.sin(angle + 2.5)], [m[0] + 11 * Math.cos(angle - 2.5), m[1] + 11 * Math.sin(angle - 2.5)]])} fill="#ffd23f" stroke="#8a5a00" strokeWidth={1.2} />;
  };

  const leftBrush = P(-COMM_R - 2, 0, COMM_D);
  const rightBrush = P(COMM_R + 2, 0, COMM_D);
  const plusLeft = battery === 1;
  const done = [rounds >= 2, seen.rocked, seen.reversed, seen.half];

  return (
    <div className={styles.lab}>
      <div className={styles.row} role="group" aria-label="Loại động cơ">
        {modes.map((item) => <button key={item.key} type="button" className={styles.chip} aria-pressed={mode === item.key} onClick={() => restart({ mode: item.key })}>{item.label}</button>)}
      </div>
      <div className={styles.stage} ref={stage}>
        <svg viewBox="0 0 640 380" role="img" aria-label={`Khung dây ABCD giữa hai cực nam châm, cực N bên ${northLeft ? "trái" : "phải"}. ${current ? `Dòng điện trong cạnh AB chạy ${current > 0 ? "từ B về A" : "từ A sang B"}.` : "Chưa có dòng điện."}`}>
          <rect width={640} height={380} fill="#f6f1e7" />
          <Box P={P} x0={-170} x1={-120} y0={-85} y1={85} d0={-65} d1={65} fill={northLeft ? NORTH : SOUTH} label={northLeft ? "N" : "S"} />
          {[-50, 50].flatMap((y) => [-40, 40].map((d) => (
            <Arrow key={`${y}${d}`} from={P(northLeft ? -114 : 114, y, d)} to={P(northLeft ? 114 : -114, y, d)} color="rgba(214, 40, 40, .45)" width={2} label="" />
          )))}
          <text x={16} y={26} fontSize={12} fontWeight={800} fill="#a32117">Mũi tên đỏ: đường sức từ, đi từ cực N sang cực S</text>
          {/* Speed and direction live inside the picture: text below it that changes every frame would make the page jump. */}
          <text x={16} y={46} fontSize={13} fontWeight={900} fill="#171717">Tốc độ: {Math.abs(rpm)} vòng/phút{slow ? " (quay chậm)" : ""}</text>
          <text x={16} y={64} fontSize={13} fontWeight={900} fill="#171717">Chiều quay: {Math.abs(rpm) < 3 ? "đứng yên / lắc" : rpm > 0 ? "ngược chiều kim đồng hồ" : "cùng chiều kim đồng hồ"}</text>
          {/* Axle, then coil ABCD; the side DA is open where it joins the commutator. */}
          <line x1={P(0, 0, COMM_D - 10)[0]} y1={P(0, 0, COMM_D - 10)[1]} x2={P(0, 0, HALF + 40)[0]} y2={P(0, 0, HALF + 40)[1]} stroke="#555" strokeWidth={3} strokeDasharray="6 5" />
          <polyline points={pts([D, C, B, A])} fill="none" stroke="#b8692e" strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
          <line x1={A[0]} y1={A[1]} x2={leadA[0]} y2={leadA[1]} stroke="#b8692e" strokeWidth={4} />
          <line x1={D[0]} y1={D[1]} x2={leadD[0]} y2={leadD[1]} stroke="#b8692e" strokeWidth={4} />
          {current > 0 ? <>{dirArrow(B, A)}{dirArrow(D, C)}</> : current < 0 ? <>{dirArrow(A, B)}{dirArrow(C, D)}</> : null}
          {dots.map(([x, y], k) => <circle key={k} cx={x} cy={y} r={3.5} fill="#ffd23f" stroke="#8a5a00" strokeWidth={1} />)}
          {([["A", A], ["B", B], ["C", C], ["D", D]] as const).map(([name, p]) => <text key={name} x={p[0] + 8} y={p[1] - 8} fontSize={15} fontWeight={900} fill="#6b3a10" stroke="#fff" strokeWidth={3} paintOrder="stroke">{name}</text>)}
          {/* Commutator (two half rings), slip rings, or the half-scraped axle. */}
          {mode === "commutator" ? (
            <>
              <polyline points={pts(ring(commCenter, theta - 1.35, theta + 1.35))} fill="none" stroke="#c8841c" strokeWidth={7} strokeLinecap="round" />
              <polyline points={pts(ring(commCenter, theta + Math.PI - 1.35, theta + Math.PI + 1.35))} fill="none" stroke="#c8841c" strokeWidth={7} strokeLinecap="round" />
            </>
          ) : mode === "none" ? (
            <>
              <polyline points={pts(ring(P(0, 0, COMM_D + 6), 0, Math.PI * 2))} fill="none" stroke="#c8841c" strokeWidth={5} />
              <polyline points={pts(ring(commCenter, 0, Math.PI * 2))} fill="none" stroke="#c8841c" strokeWidth={5} />
            </>
          ) : (
            <>
              <polyline points={pts(ring(commCenter, theta - Math.PI / 2, theta + Math.PI / 2))} fill="none" stroke="#c8841c" strokeWidth={7} />
              <polyline points={pts(ring(commCenter, theta + Math.PI / 2, theta + (3 * Math.PI) / 2))} fill="none" stroke="#6e1f1a" strokeWidth={7} />
            </>
          )}
          <rect x={leftBrush[0] - 16} y={leftBrush[1] - 5} width={14} height={10} fill="#333" />
          <rect x={rightBrush[0] + 2} y={rightBrush[1] - 5} width={14} height={10} fill="#333" />
          <polyline points={pts([[leftBrush[0] - 16, leftBrush[1]], [leftBrush[0] - 40, leftBrush[1]], [leftBrush[0] - 40, 350], [250, 350]])} fill="none" stroke="#555" strokeWidth={2} />
          <polyline points={pts([[rightBrush[0] + 16, rightBrush[1]], [rightBrush[0] + 40, rightBrush[1]], [rightBrush[0] + 40, 350], [362, 350]])} fill="none" stroke="#555" strokeWidth={2} />
          <rect x={250} y={338} width={70} height={24} rx={3} fill="#333f48" />
          <rect x={plusLeft ? 250 : 306} y={338} width={14} height={24} fill="#d98b1f" />
          <text x={257} y={355} textAnchor="middle" fill="#fff" fontSize={14} fontWeight={900}>{plusLeft ? "+" : "–"}</text>
          <text x={313} y={355} textAnchor="middle" fill="#fff" fontSize={14} fontWeight={900}>{plusLeft ? "–" : "+"}</text>
          <line x1={320} y1={350} x2={on ? 362 : 356} y2={on ? 350 : 333} stroke="#171717" strokeWidth={3} strokeLinecap="round" />
          <text x={340} y={330} textAnchor="middle" fontSize={12} fontWeight={800}>K</text>
          <text x={commCenter[0] + 46} y={commCenter[1] + 30} fontSize={11} fontWeight={800} fill="#6c6a65">{mode === "commutator" ? "cổ góp + chổi than" : mode === "none" ? "hai vành khuyên" : "trục cạo nửa (nâu: còn sơn)"}</text>
          {/* Forces on the two long sides, or question marks while the class predicts. */}
          {current ? (
            <>
              <Arrow from={mid1} to={[mid1[0], mid1[1] - 62 * Math.sign(forceUp)]} color="#171717" width={6} label="F" />
              <Arrow from={mid2} to={[mid2[0], mid2[1] + 62 * Math.sign(forceUp)]} color="#171717" width={6} label="F" />
            </>
          ) : !on && Math.abs(theta) < 0.01 ? (
            <>
              <text x={mid1[0] + 6} y={mid1[1] - 16} fontSize={17} fontWeight={900} fill="#6c6a65" stroke="#fff" strokeWidth={3} paintOrder="stroke">F = ?</text>
              <text x={mid2[0] - 50} y={mid2[1] - 16} fontSize={17} fontWeight={900} fill="#6c6a65" stroke="#fff" strokeWidth={3} paintOrder="stroke">F = ?</text>
            </>
          ) : null}
          {/* Right pole last: it sits in front of the far end of the coil. */}
          <g opacity={0.6}><Box P={P} x0={120} x1={170} y0={-85} y1={85} d0={-65} d1={65} fill={northLeft ? SOUTH : NORTH} label={northLeft ? "S" : "N"} /></g>
          <text x={16} y={372} fontSize={12} fontWeight={800} fill="#6c6a65">Nhìn từ phía em (phía cổ góp)</text>
        </svg>
      </div>

      <div className={styles.quiz} style={{ background: "#fff8e6" }}>
        <h3>Trước khi đóng K: dùng quy tắc bàn tay trái, xác định lực lên từng cạnh</h3>
        <div className={styles.row}>
          <span className={styles.label}>Lực lên cạnh AB:</span>
          {(["up", "down"] as const).map((v) => <button key={v} type="button" className={styles.chip} disabled={on || Boolean(verdict)} aria-pressed={guess.ab === v} onClick={() => setGuess((old) => ({ ...old, ab: v }))}>{v === "up" ? "↑ Hướng lên" : "↓ Hướng xuống"}</button>)}
        </div>
        <div className={styles.row}>
          <span className={styles.label}>Lực lên cạnh CD:</span>
          {(["up", "down"] as const).map((v) => <button key={v} type="button" className={styles.chip} disabled={on || Boolean(verdict)} aria-pressed={guess.cd === v} onClick={() => setGuess((old) => ({ ...old, cd: v }))}>{v === "up" ? "↑ Hướng lên" : "↓ Hướng xuống"}</button>)}
        </div>
        <div className={styles.row}>
          <span className={styles.label}>Vậy khung quay:</span>
          {(["ccw", "cw"] as const).map((v) => <button key={v} type="button" className={styles.chip} disabled={on || Boolean(verdict)} aria-pressed={guess.spin === v} onClick={() => setGuess((old) => ({ ...old, spin: v }))}>{v === "ccw" ? "↺ Ngược chiều kim đồng hồ" : "↻ Cùng chiều kim đồng hồ"}</button>)}
        </div>
        <p className={styles.label}>Gợi ý: dòng điện đi từ cực + của pin, qua chổi than vào khung. Lúc khung nằm ngang, cạnh BC song song với đường sức từ nên không chịu lực; chỉ cần xét AB và CD.</p>
      </div>

      <div className={styles.row}>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={toggle}>{on ? "Mở khoá K" : "Đóng khoá K"}</button>
        <button type="button" className={styles.chip} onClick={() => restart()}>Đặt khung nằm ngang lại</button>
        <button type="button" className={styles.chip} onClick={randomSetup}>Đề mới ngẫu nhiên</button>
        <button type="button" className={styles.chip} onClick={() => restart({ battery: battery === 1 ? -1 : 1 })}>⇄ Đảo cực pin</button>
        <button type="button" className={styles.chip} onClick={() => restart({ magnet: magnet === 1 ? -1 : 1 })}>⇄ Đổi chỗ hai cực nam châm</button>
        <button type="button" className={styles.chip} aria-pressed={slow} onClick={() => setSlow(!slow)}>Quay chậm</button>
      </div>
      <div aria-live="polite">
        {verdict ? (
          <p className={styles.feedback} data-tone={verdict.ab && verdict.cd && verdict.spin ? "good" : "bad"}>
            Cạnh AB: lực hướng {answer.ab === "up" ? "lên" : "xuống"} {verdict.ab ? "✓" : "✗"} · Cạnh CD: lực hướng {answer.cd === "up" ? "lên" : "xuống"} {verdict.cd ? "✓" : "✗"} · Khung quay {answer.spin === "ccw" ? "ngược" : "cùng"} chiều kim đồng hồ {verdict.spin ? "✓" : "✗"}.
            {" "}Dòng điện trong AB và CD ngược chiều nhau nên hai lực ngược chiều, làm khung quay.
          </p>
        ) : !ready ? <p className={styles.feedback}>Chọn đủ 3 câu trả lời rồi đóng khoá K để kiểm tra. (Đóng K khi chưa chọn thì chỉ để xem.)</p> : null}
      </div>
      <div className={styles.readout}>
        <span>{modes.find((item) => item.key === mode)?.note}</span>
      </div>
      <Missions items={[
        { text: `Xác định đúng lực lên 2 cạnh và chiều quay (${Math.min(2, rounds)}/2 lượt)`, done: done[0] },
        { text: "Bỏ cổ góp: đóng K và xem khung có quay mãi không", done: done[1] },
        { text: "Làm động cơ quay theo chiều ngược lại", done: done[2] },
        { text: "Động cơ của em (cạo nửa trục): cho quay được", done: done[3] },
      ]} />
      <Conclusion
        ready={done.every(Boolean)}
        question="Trong động cơ điện một chiều, bộ phận nào giúp khung dây quay liên tục theo một chiều?"
        options={[
          "Cổ góp: cứ mỗi nửa vòng lại đổi chiều dòng điện trong khung, nên lực luôn làm khung quay cùng một chiều",
          "Nam châm: hút cạnh khung về phía nó",
          "Pin: đẩy khung quay",
        ]}
        right="Không có cổ góp, quay quá nửa vòng thì lực lại kéo khung ngược lại, nên khung chỉ lắc rồi dừng. Động cơ pin – nam châm của em cạo sơn nửa trục cũng nhằm việc đó: nửa vòng có dòng điện đẩy khung, nửa vòng còn lại khung quay nhờ đà."
        wrong="Chọn “Bỏ cổ góp”, đóng K, xem khung dừng ở đâu; rồi so với động cơ có cổ góp."
      />
    </div>
  );
}
