"use client";

import { useRef, useState } from "react";
import { rodForce } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Conclusion, Missions, NORTH, SOUTH, useFrame } from "./shared";

// Oblique 3-D drawing: x to the right, y up, d = depth away from the student (drawn up and to the right).
const CX = 290;
const CY = 225;
const P = (x: number, y: number, d: number) => [CX + x + 0.55 * d, CY - y - 0.38 * d] as const;
const pts = (list: (readonly [number, number])[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

const RAIL_X = 120;
const RAIL_NEAR = -150;
const RAIL_FAR = 150;
const ROD_HALF = 128;
const ROD_LIMIT = 140;

type Setup = { northTop: boolean; currentRight: boolean };

/** A box (pole piece or yoke) drawn with its top, front and right faces. */
function Box({ x0, x1, y0, y1, d0, d1, fill, label }: { x0: number; x1: number; y0: number; y1: number; d0: number; d1: number; fill: string; label?: string }) {
  const top = [P(x0, y1, d0), P(x1, y1, d0), P(x1, y1, d1), P(x0, y1, d1)];
  const front = [P(x0, y0, d0), P(x1, y0, d0), P(x1, y1, d0), P(x0, y1, d0)];
  const side = [P(x1, y0, d0), P(x1, y0, d1), P(x1, y1, d1), P(x1, y1, d0)];
  const [lx, ly] = P((x0 + x1) / 2, (y0 + y1) / 2, d0);
  return (
    <g stroke="#171717" strokeWidth={1.5} strokeLinejoin="round">
      <polygon points={pts(top)} fill={fill} />
      <polygon points={pts(side)} fill={fill} style={{ filter: "brightness(.75)" }} />
      <polygon points={pts(front)} fill={fill} style={{ filter: "brightness(.9)" }} />
      {label ? <text x={lx} y={ly + 7} textAnchor="middle" fill="#fff" stroke="none" fontSize={20} fontWeight={900}>{label}</text> : null}
    </g>
  );
}

function Arrow({ from, to, color, width = 5, label, labelAt }: { from: readonly [number, number]; to: readonly [number, number]; color: string; width?: number; label: string; labelAt?: readonly [number, number] }) {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const head = 13;
  const base = [to[0] - Math.cos(angle) * head, to[1] - Math.sin(angle) * head];
  const at = labelAt ?? [to[0] + Math.cos(angle) * 14, to[1] + Math.sin(angle) * 14];
  return (
    <g>
      <line x1={from[0]} y1={from[1]} x2={base[0]} y2={base[1]} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <polygon points={pts([to, [base[0] + Math.cos(angle + Math.PI / 2) * 7, base[1] + Math.sin(angle + Math.PI / 2) * 7], [base[0] - Math.cos(angle + Math.PI / 2) * 7, base[1] - Math.sin(angle + Math.PI / 2) * 7]])} fill={color} />
      <text x={at[0]} y={at[1] + 5} textAnchor="middle" fontSize={15} fontWeight={900} fill={color} stroke="#fff" strokeWidth={3} paintOrder="stroke">{label}</text>
    </g>
  );
}

export default function WireForce() {
  const [setup, setSetup] = useState<Setup>({ northTop: true, currentRight: true });
  const [closed, setClosed] = useState(false);
  const [amps, setAmps] = useState(2);
  const [guess, setGuess] = useState<"away" | "toward" | null>(null);
  const [verdict, setVerdict] = useState<boolean | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [cases, setCases] = useState<Set<string>>(new Set());
  const [faster, setFaster] = useState(false);
  const [view, setView] = useState({ rod: 0, phase: 0 });
  const motion = useRef({ rod: 0, v: 0, phase: 0 });
  const stage = useRef<HTMLDivElement | null>(null);

  const force = rodForce(setup.northTop, setup.currentRight);
  const sign = force === "away" ? 1 : -1;

  useFrame(stage, (dt) => {
    const m = motion.current;
    if (closed) {
      const inField = Math.abs(m.rod) < 70; // the force acts only between the poles
      m.v += (inField ? sign * amps * 60 : 0) * dt - m.v * 0.6 * dt;
      m.phase = (m.phase + dt * amps * 0.5) % 1;
    } else m.v *= Math.max(0, 1 - dt * 4);
    m.rod += m.v * dt;
    if (Math.abs(m.rod) > ROD_LIMIT) { m.rod = Math.sign(m.rod) * ROD_LIMIT; m.v = 0; }
    if (Math.abs(m.rod - view.rod) > 0.05 || closed) setView({ rod: m.rod, phase: m.phase });
  });

  function reset(next?: Setup) {
    motion.current = { rod: 0, v: 0, phase: 0 };
    setView({ rod: 0, phase: 0 });
    setClosed(false);
    setGuess(null);
    setVerdict(null);
    if (next) setSetup(next);
  }

  function close() {
    if (closed) { setClosed(false); return; }
    setClosed(true);
    if (guess && verdict === null) {
      const right = guess === force;
      setVerdict(right);
      setScore((old) => ({ right: old.right + (right ? 1 : 0), total: old.total + 1 }));
      if (right) setCases((old) => new Set(old).add(`${setup.northTop}-${setup.currentRight}`));
    }
  }

  function random() {
    let next: Setup;
    do next = { northTop: Math.random() < 0.5, currentRight: Math.random() < 0.5 };
    while (next.northTop === setup.northTop && next.currentRight === setup.currentRight);
    reset(next);
  }

  const rod = view.rod;
  const leftPlus = setup.currentRight; // current leaves + and runs along the rod away from the + rail
  const topColor = setup.northTop ? NORTH : SOUTH;
  const bottomColor = setup.northTop ? SOUTH : NORTH;
  const fieldDown = setup.northTop;
  const rodMid = P(0, 6, rod);

  // Moving dots: + terminal → near end of one rail → rod → other rail → – terminal.
  const path: (readonly [number, number])[] = leftPlus
    ? [P(-RAIL_X, 0, RAIL_NEAR), P(-RAIL_X, 0, rod), P(RAIL_X, 0, rod), P(RAIL_X, 0, RAIL_NEAR)]
    : [P(RAIL_X, 0, RAIL_NEAR), P(RAIL_X, 0, rod), P(-RAIL_X, 0, rod), P(-RAIL_X, 0, RAIL_NEAR)];
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const dots = closed ? Array.from({ length: 12 }, (_, k) => {
    let s = ((view.phase + k / 12) % 1) * total;
    let i = 0;
    while (i < lengths.length - 1 && s > lengths[i]) { s -= lengths[i]; i++; }
    const t = lengths[i] ? s / lengths[i] : 0;
    return [path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t] as const;
  }) : [];

  // Three arrows of the left-hand rule, drawn in the same directions as in the scene.
  const ax = (x: number, y: number, d: number) => { const [px, py] = P(x, y, d); return [px - CX + 535, py - CY + 92] as const; };
  const o = ax(0, 0, 0);
  const done = [score.right >= 5, cases.size >= 4, faster];

  return (
    <div className={styles.lab}>
      <div className={styles.row}>
        <button type="button" className={styles.chip} onClick={() => reset({ ...setup, northTop: !setup.northTop })}>⇅ Lật nam châm</button>
        <button type="button" className={styles.chip} onClick={() => reset({ ...setup, currentRight: !setup.currentRight })}>⇄ Đảo cực pin</button>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={random}>Đề mới ngẫu nhiên</button>
        <label className={styles.slider}>Cường độ dòng điện: {amps} A<input type="range" min={1} max={4} value={amps} onChange={(event) => { const v = Number(event.target.value); setAmps(v); if (v > amps && closed) setFaster(true); }} /></label>
      </div>
      <div className={styles.stage} ref={stage}>
        <svg viewBox="0 0 640 380" role="img" aria-label={`Thanh đồng đặt trên hai thanh ray, nằm giữa hai cực nam châm chữ U, cực ${setup.northTop ? "N" : "S"} ở trên. Dòng điện trong thanh chạy từ ${setup.currentRight ? "trái sang phải" : "phải sang trái"}.`}>
          <rect width={640} height={380} fill="#f6f1e7" />
          {/* U magnet lying on its side: the yoke is on the left, outside the rails, so the rod can roll both ways. */}
          <Box x0={-165} x1={-138} y0={-84} y1={84} d0={-55} d1={55} fill="#9aa3ad" />
          <Box x0={-165} x1={95} y0={-84} y1={-60} d0={-55} d1={55} fill={bottomColor} label={setup.northTop ? "S" : "N"} />
          {/* Field lines between the poles. */}
          {[-60, 0, 60].flatMap((x) => [-30, 30].map((d) => {
            const a = P(x, fieldDown ? 58 : -58, d);
            const b = P(x, fieldDown ? -58 : 58, d);
            return <Arrow key={`${x}${d}`} from={a} to={b} color="rgba(214, 40, 40, .55)" width={2} label="" />;
          }))}
          {/* Rails and the circuit. */}
          {[-RAIL_X, RAIL_X].map((x) => <line key={x} x1={P(x, 0, RAIL_NEAR)[0]} y1={P(x, 0, RAIL_NEAR)[1]} x2={P(x, 0, RAIL_FAR)[0]} y2={P(x, 0, RAIL_FAR)[1]} stroke="#7d8790" strokeWidth={6} strokeLinecap="round" />)}
          {/* Battery and switch K below the near end of the rails. */}
          <polyline points={pts([P(-RAIL_X, 0, RAIL_NEAR), [P(-RAIL_X, 0, RAIL_NEAR)[0], 362], [160, 362]])} fill="none" stroke="#555" strokeWidth={2} />
          <polyline points={pts([[272, 362], [P(RAIL_X, 0, RAIL_NEAR)[0], 362], P(RAIL_X, 0, RAIL_NEAR)])} fill="none" stroke="#555" strokeWidth={2} />
          <rect x={160} y={350} width={70} height={24} rx={3} fill="#333f48" />
          <rect x={leftPlus ? 160 : 216} y={350} width={14} height={24} fill="#d98b1f" />
          <text x={167} y={367} textAnchor="middle" fill="#fff" fontSize={14} fontWeight={900}>{leftPlus ? "+" : "–"}</text>
          <text x={223} y={367} textAnchor="middle" fill="#fff" fontSize={14} fontWeight={900}>{leftPlus ? "–" : "+"}</text>
          <line x1={230} y1={362} x2={closed ? 272 : 266} y2={closed ? 362 : 345} stroke="#171717" strokeWidth={3} strokeLinecap="round" />
          <text x={251} y={344} textAnchor="middle" fontSize={12} fontWeight={800}>K</text>
          {/* The copper rod. */}
          <line x1={P(-ROD_HALF, 6, rod)[0]} y1={P(-ROD_HALF, 6, rod)[1]} x2={P(ROD_HALF, 6, rod)[0]} y2={P(ROD_HALF, 6, rod)[1]} stroke="#b8692e" strokeWidth={11} strokeLinecap="round" />
          <line x1={P(-ROD_HALF, 8, rod)[0]} y1={P(-ROD_HALF, 8, rod)[1] - 2} x2={P(ROD_HALF, 8, rod)[0]} y2={P(ROD_HALF, 8, rod)[1] - 2} stroke="#f3c08b" strokeWidth={3} strokeLinecap="round" />
          {dots.map(([x, y], k) => <circle key={k} cx={x} cy={y} r={3.5} fill="#ffd23f" stroke="#8a5a00" strokeWidth={1} />)}
          {/* Upper pole last so it sits in front of the field lines. */}
          <Box x0={-165} x1={95} y0={60} y1={84} d0={-55} d1={55} fill={topColor} label={setup.northTop ? "N" : "S"} />
          {closed ? (
            <>
              <Arrow from={P(setup.currentRight ? -70 : 70, -16, rod)} to={P(setup.currentRight ? 70 : -70, -16, rod)} color="#c77700" label="I" />
              <Arrow from={rodMid} to={P(0, 6, rod + sign * 95)} color="#171717" width={6} label="F" />
            </>
          ) : null}
          {/* Left-hand rule card, same directions as the scene. */}
          <g>
            <rect x={452} y={8} width={182} height={178} rx={12} fill="#fff" stroke="#ded8ce" />
            <text x={543} y={28} textAnchor="middle" fontSize={12} fontWeight={900}>Bàn tay trái</text>
            <Arrow from={ax(0, fieldDown ? 45 : -45, 0)} to={ax(0, fieldDown ? -45 : 45, 0)} color="#d62828" width={3} label="B" labelAt={ax(-14, fieldDown ? -40 : 40, 0)} />
            <Arrow from={o} to={ax(setup.currentRight ? 55 : -55, 0, 0)} color="#c77700" width={3} label="I" />
            {closed || verdict !== null ? <Arrow from={o} to={ax(0, 0, sign * 75)} color="#171717" width={3} label="F" /> : <text x={o[0] + 18} y={o[1] - 30} fontSize={18} fontWeight={900} fill="#6c6a65">F = ?</text>}
            <text x={464} y={162} fontSize={10.5} fontWeight={700} fill="#6c6a65">B: hướng vào lòng bàn tay</text>
            <text x={464} y={177} fontSize={10.5} fontWeight={700} fill="#6c6a65">I: theo 4 ngón · F: ngón cái</text>
          </g>
          <text x={150} y={22} fontSize={12} fontWeight={800} fill="#6c6a65">↗ phía xa em</text>
          <text x={14} y={330} fontSize={12} fontWeight={800} fill="#6c6a65">↙ phía em</text>
        </svg>
      </div>
      <div className={styles.row} role="group" aria-label="Dự đoán">
        <span className={styles.label}>Trước khi đóng K, em đoán thanh đồng sẽ:</span>
        <button type="button" className={styles.chip} disabled={closed || verdict !== null} aria-pressed={guess === "away"} onClick={() => setGuess("away")}>↗ Lăn ra xa</button>
        <button type="button" className={styles.chip} disabled={closed || verdict !== null} aria-pressed={guess === "toward"} onClick={() => setGuess("toward")}>↙ Lăn lại gần em</button>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={close}>{closed ? "Mở khoá K" : "Đóng khoá K"}</button>
        <button type="button" className={styles.chip} onClick={() => reset()}>Đặt lại thanh</button>
        <span className={styles.readout}><span><em>Đoán đúng</em> {score.right}/{score.total}</span></span>
      </div>
      <div aria-live="polite">
        {verdict !== null ? <p className={styles.feedback} data-tone={verdict ? "good" : "bad"}>{verdict ? "Chính xác! " : "Chưa đúng. "}Thanh đồng lăn {force === "away" ? "ra xa" : "lại gần em"}. Lực chỉ có khi thanh nằm giữa hai cực; ra khỏi nam châm thì thanh lăn chậm dần. Bấm “Đề mới ngẫu nhiên” để làm tiếp.</p> : !guess ? <p className={styles.feedback}>Chọn dự đoán trước rồi đóng khoá K. (Đóng K mà không đoán thì chỉ để xem, không tính điểm.)</p> : null}
      </div>
      <p className={styles.rule}><strong>Quy tắc bàn tay trái:</strong> đặt bàn tay trái sao cho các đường sức từ hướng vào lòng bàn tay, chiều từ cổ tay đến ngón tay giữa hướng theo chiều dòng điện thì ngón tay cái choãi ra 90° chỉ chiều của lực từ. Em hãy giơ tay trái lên, xoay theo hình “Bàn tay trái” ở góc trên.</p>
      <Missions items={[
        { text: `Dự đoán đúng 5 lần (${Math.min(5, score.right)}/5)`, done: done[0] },
        { text: `Đúng ở đủ 4 trường hợp nam châm × chiều dòng điện (${cases.size}/4)`, done: done[1] },
        { text: "Tăng cường độ dòng điện khi K đang đóng, xem thanh lăn thế nào", done: done[2] },
      ]} />
      <Conclusion
        ready={done.every(Boolean)}
        question="Chiều của lực từ tác dụng lên dây dẫn phụ thuộc vào gì?"
        options={["Chiều dòng điện và chiều đường sức từ", "Chỉ phụ thuộc chiều dòng điện", "Chỉ phụ thuộc cường độ dòng điện"]}
        right="Đảo cực pin hoặc lật nam châm thì thanh lăn ngược lại; đổi cả hai thì giữ nguyên chiều. Cường độ dòng điện lớn hơn chỉ làm lực mạnh hơn (thanh lăn nhanh hơn), không đổi chiều lực. Đây là cách động cơ điện tạo ra chuyển động."
        wrong="Giữ nguyên pin, chỉ lật nam châm rồi đóng K: thanh có lăn ngược lại không? Tăng cường độ dòng điện thì chiều có đổi không?"
      />
    </div>
  );
}
