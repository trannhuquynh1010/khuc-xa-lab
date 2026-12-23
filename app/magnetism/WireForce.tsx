"use client";

import { useRef, useState } from "react";
import { rodForce } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Arrow, Box, makeProject, pts, type Pt } from "./oblique";
import { Conclusion, Missions, NORTH, SOUTH, useFrame } from "./shared";

// Oblique 3-D drawing: x to the right, y up, d = depth away from the student (drawn up and to the right).
const CX = 290;
const CY = 225;
const P = makeProject(CX, CY);

const RAIL_X = 120;
const RAIL_NEAR = -150;
const RAIL_FAR = 150;
const ROD_HALF = 128;
const ROD_LIMIT = 140;

type Setup = { northTop: boolean; currentRight: boolean };

// ---------- The left hand, drawn lying flat just above the rod ----------
// Local coordinates on the hand: u along the fingers (from the wrist), v toward the thumb.
const HAND_Y = 34;
type UV = [number, number];

function capsule(u0: number, v0: number, u1: number, v1: number, w: number): UV[] {
  const a = Math.atan2(v1 - v0, u1 - u0);
  const nu = -Math.sin(a) * w;
  const nv = Math.cos(a) * w;
  const tip = Array.from({ length: 7 }, (_, i) => {
    const t = a - Math.PI / 2 + (i * Math.PI) / 6;
    return [u1 + Math.cos(t) * w, v1 + Math.sin(t) * w] as UV;
  });
  return [[u0 - nu, v0 - nv], ...tip, [u0 + nu, v0 + nv]];
}

function rounded(u0: number, u1: number, v0: number, v1: number, r: number): UV[] {
  const out: UV[] = [];
  const corners: [number, number, number][] = [[u1 - r, v0 + r, -Math.PI / 2], [u1 - r, v1 - r, 0], [u0 + r, v1 - r, Math.PI / 2], [u0 + r, v0 + r, Math.PI]];
  for (const [cu, cv, start] of corners) for (let i = 0; i <= 4; i++) out.push([cu + Math.cos(start + (i * Math.PI) / 8) * r, cv + Math.sin(start + (i * Math.PI) / 8) * r]);
  return out;
}

const FINGERS: [number, number][] = [[15, 50], [5, 56], [-5, 53], [-15, 44]]; // [v, tip u]: index finger next to the thumb

/**
 * A left hand for the left-hand rule. Palm faces where the field lines come from,
 * fingers run along the current, the thumb along the force.
 */
function LeftHand({ rod, along, force, palmUp, thumb }: { rod: number; along: number; force: number; palmUp: boolean; thumb: boolean }) {
  const map = ([u, v]: UV): Pt => P(along * (1.25 * u + 30), HAND_Y, rod + force * 1.25 * v);
  const poly = (list: UV[]) => pts(list.map(map));
  const skin = palmUp ? "#f7cfa6" : "#e3a878";
  const line = { stroke: "#8a4f24", strokeWidth: 1.6, strokeLinejoin: "round" as const };
  const thumbEnd = thumb ? 78 : 34;
  const tip = map([-24, thumbEnd + 16]);
  return (
    <g>
      <polygon points={poly(rounded(-110, -46, -17, 17, 4))} fill="#7a5ea8" {...line} />
      <polygon points={poly(capsule(-24, 16, -24, thumbEnd, 9))} fill={skin} {...line} />
      {FINGERS.map(([v, end]) => <polygon key={v} points={poly(capsule(0, v, end, v, 5.2))} fill={skin} {...line} />)}
      <polygon points={poly(rounded(-50, 6, -22, 23, 9))} fill={skin} {...line} />
      {palmUp ? <polyline points={poly([[-40, 10], [-20, 4], [0, 8]])} fill="none" stroke="#c98a5c" strokeWidth={1.4} /> : null}
      {thumb ? null : <text x={tip[0]} y={tip[1] + 6} textAnchor="middle" fontSize={20} fontWeight={900} fill="#171717" stroke="#fff" strokeWidth={4} paintOrder="stroke">?</text>}
    </g>
  );
}

/** Small arrowheads moving along the circuit, pointing the way the current flows. */
function currentArrows(path: Pt[], phase: number) {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const count = Math.max(1, Math.round(total / 30));
  return Array.from({ length: count }, (_, k) => {
    let s = ((phase + k / count) % 1) * total;
    let i = 0;
    while (i < lengths.length - 1 && s > lengths[i]) { s -= lengths[i]; i++; }
    const t = lengths[i] ? s / lengths[i] : 0;
    const x = path[i][0] + (path[i + 1][0] - path[i][0]) * t;
    const y = path[i][1] + (path[i + 1][1] - path[i][1]) * t;
    const a = Math.atan2(path[i + 1][1] - path[i][1], path[i + 1][0] - path[i][0]);
    const c = Math.cos(a);
    const sn = Math.sin(a);
    return pts([[x + c * 8, y + sn * 8], [x - c * 5 - sn * 6, y - sn * 5 + c * 6], [x - c * 2, y - sn * 2], [x - c * 5 + sn * 6, y - sn * 5 - c * 6]]);
  });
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
  const [hand, setHand] = useState(false);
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
    setHand(false);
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

  // Current: + terminal → wire → near end of one rail → rod → other rail → wire → K → – terminal.
  const nearL = P(-RAIL_X, 0, RAIL_NEAR);
  const nearR = P(RAIL_X, 0, RAIL_NEAR);
  const loop: Pt[] = [[160, 362], [nearL[0], 362], nearL, P(-RAIL_X, 0, rod), P(RAIL_X, 0, rod), nearR, [nearR[0], 362], [230, 362]];
  const arrows = closed ? currentArrows(leftPlus ? loop : [...loop].reverse(), view.phase) : [];
  const showHand = hand || closed || verdict !== null;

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
          <Box P={P} x0={-165} x1={-138} y0={-84} y1={84} d0={-55} d1={55} fill="#9aa3ad" />
          <Box P={P} x0={-165} x1={95} y0={-84} y1={-60} d0={-55} d1={55} fill={bottomColor} label={setup.northTop ? "S" : "N"} />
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
          {arrows.map((points, k) => <polygon key={k} points={points} fill="#e07b00" stroke="#fff" strokeWidth={1.2} strokeLinejoin="round" />)}
          {/* Upper pole last so it sits in front of the field lines. */}
          <Box P={P} x0={-165} x1={95} y0={60} y1={84} d0={-55} d1={55} fill={topColor} label={setup.northTop ? "N" : "S"} />
          {closed ? <Arrow from={P(setup.currentRight ? -70 : 70, -16, rod)} to={P(setup.currentRight ? 70 : -70, -16, rod)} color="#c77700" label="I" /> : null}
          {showHand ? <LeftHand rod={rod} along={setup.currentRight ? 1 : -1} force={sign} palmUp={fieldDown} thumb={closed || verdict !== null} /> : null}
          {closed ? <Arrow from={rodMid} to={P(0, 6, rod + sign * 95)} color="#171717" width={6} label="F" /> : null}
          {showHand ? (
            <g fontSize={12} fontWeight={800}>
              <text x={14} y={46} fontSize={13} fontWeight={900} fill="#8a4f24">✋ Bàn tay trái đặt trên thanh đồng</text>
              <text x={14} y={64} fill="#d62828">• Lòng bàn tay {fieldDown ? "ngửa lên" : "úp xuống"}:</text>
              <text x={24} y={78} fill="#d62828">đường sức đi vào lòng bàn tay</text>
              <text x={14} y={95} fill="#c77700">• 4 ngón tay: theo chiều I</text>
              <text x={14} y={112} fill="#171717">• Ngón cái choãi ra: {closed || verdict !== null ? "chiều F" : "chiều F = ?"}</text>
            </g>
          ) : null}
          {/* Left-hand rule card, same directions as the scene. */}
          <g>
            <rect x={452} y={8} width={182} height={200} rx={12} fill="#fff" stroke="#ded8ce" />
            <text x={543} y={28} textAnchor="middle" fontSize={12} fontWeight={900}>Bàn tay trái</text>
            <Arrow from={ax(0, fieldDown ? 45 : -45, 0)} to={ax(0, fieldDown ? -45 : 45, 0)} color="#d62828" width={3} label="Đường sức" size={12} labelAt={ax(-36, fieldDown ? -12 : 12, 0)} />
            <Arrow from={o} to={ax(setup.currentRight ? 55 : -55, 0, 0)} color="#c77700" width={3} label="I" />
            {closed || verdict !== null ? <Arrow from={o} to={ax(0, 0, sign * 75)} color="#171717" width={3} label="F" /> : <text x={o[0] + 18} y={o[1] - 30} fontSize={18} fontWeight={900} fill="#6c6a65">F = ?</text>}
            <text x={462} y={160} fontSize={10} fontWeight={700} fill="#6c6a65">Đường sức: vào lòng bàn tay</text>
            <text x={462} y={176} fontSize={10} fontWeight={700} fill="#6c6a65">I (dòng điện): theo 4 ngón tay</text>
            <text x={462} y={192} fontSize={10} fontWeight={700} fill="#6c6a65">F (lực từ): ngón tay cái</text>
          </g>
          <text x={300} y={22} fontSize={12} fontWeight={800} fill="#6c6a65">↗ phía xa em</text>
          <text x={14} y={330} fontSize={12} fontWeight={800} fill="#6c6a65">↙ phía em</text>
        </svg>
      </div>
      <div className={styles.row} role="group" aria-label="Dự đoán">
        <span className={styles.label}>Trước khi đóng K, em đoán thanh đồng sẽ:</span>
        <button type="button" className={styles.chip} disabled={closed || verdict !== null} aria-pressed={guess === "away"} onClick={() => setGuess("away")}>↗ Lăn ra xa</button>
        <button type="button" className={styles.chip} disabled={closed || verdict !== null} aria-pressed={guess === "toward"} onClick={() => setGuess("toward")}>↙ Lăn lại gần em</button>
        <button type="button" className={styles.chip} aria-pressed={showHand} disabled={closed || verdict !== null} onClick={() => setHand(!hand)}>✋ Đặt bàn tay trái lên dây</button>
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
