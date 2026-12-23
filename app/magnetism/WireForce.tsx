"use client";

import { useEffect, useRef, useState } from "react";
import { wireForce } from "@/lib/magnetism";
import styles from "./magnetism.module.css";
import { Conclusion, Missions, NORTH, SOUTH } from "./shared";

type Setup = { northTop: boolean; currentOut: boolean };

function Pole({ y, north }: { y: number; north: boolean }) {
  return (
    <g>
      <rect x={170} y={y} width={300} height={56} rx={8} fill={north ? NORTH : SOUTH} stroke="#171717" strokeWidth={2} />
      <text x={320} y={y + 37} textAnchor="middle" fill="#fff" fontSize={28} fontWeight={900}>{north ? "N" : "S"}</text>
    </g>
  );
}

export default function WireForce() {
  const [setup, setSetup] = useState<Setup>({ northTop: true, currentOut: true });
  const [guess, setGuess] = useState<"left" | "right" | null>(null);
  const [offset, setOffset] = useState(0);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [cases, setCases] = useState<Set<string>>(new Set());
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const force = wireForce(setup.northTop, setup.currentOut);
  const answered = guess !== null;

  function predict(side: "left" | "right") {
    if (answered) return;
    setGuess(side);
    const right = side === force;
    setScore((old) => ({ right: old.right + (right ? 1 : 0), total: old.total + 1 }));
    if (right) setCases((old) => new Set(old).add(`${setup.northTop}-${setup.currentOut}`));
    const start = performance.now();
    const sign = force === "right" ? 1 : -1;
    const animate = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      setOffset(sign * 90 * t * t);
      if (t < 1) frame.current = requestAnimationFrame(animate);
    };
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(animate);
  }

  function next(change: Partial<Setup> | "random") {
    cancelAnimationFrame(frame.current);
    setOffset(0);
    setGuess(null);
    if (change === "random") {
      let value: Setup;
      do value = { northTop: Math.random() < 0.5, currentOut: Math.random() < 0.5 };
      while (value.northTop === setup.northTop && value.currentOut === setup.currentOut);
      setSetup(value);
    } else setSetup({ ...setup, ...change });
  }

  const fieldDown = setup.northTop;
  const done = [score.right >= 5, cases.size >= 4];

  return (
    <div className={styles.lab}>
      <div className={styles.row}>
        <button type="button" className={styles.chip} onClick={() => next({ northTop: !setup.northTop })}>⇅ Lật nam châm</button>
        <button type="button" className={styles.chip} onClick={() => next({ currentOut: !setup.currentOut })}>⇄ Đổi chiều dòng điện</button>
        <button type="button" className={`${styles.chip} ${styles.go}`} onClick={() => next("random")}>Đề mới ngẫu nhiên</button>
      </div>
      <div className={styles.stage}>
        <svg viewBox="0 0 640 360" role="img" aria-label={`Dây dẫn đặt giữa hai cực nam châm, cực ${setup.northTop ? "N" : "S"} ở trên. Dòng điện ${setup.currentOut ? "đi ra khỏi màn hình" : "đi vào màn hình"}.`}>
          <defs>
            <marker id="wf-field" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#d62828" /></marker>
            <marker id="wf-force" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#171717" /></marker>
          </defs>
          <rect width={640} height={360} fill="#f6f1e7" />
          <Pole y={20} north={setup.northTop} />
          <Pole y={284} north={!setup.northTop} />
          {[200, 250, 390, 440].map((x) => (
            <line key={x} x1={x} x2={x} y1={fieldDown ? 86 : 274} y2={fieldDown ? 270 : 90} stroke="#d62828" strokeWidth={2} strokeDasharray="7 5" markerEnd="url(#wf-field)" opacity={0.75} />
          ))}
          <text x={180} y={190} fontSize={13} fontWeight={800} fill="#a32117" textAnchor="middle">B</text>
          <g transform={`translate(${320 + offset} 180)`}>
            <circle r={26} fill="#f3c08b" stroke="#8a4b17" strokeWidth={3} />
            {setup.currentOut ? <circle r={6} fill="#171717" /> : <path d="M-12 -12 L12 12 M12 -12 L-12 12" stroke="#171717" strokeWidth={4} strokeLinecap="round" />}
            {answered ? <line x1={0} x2={force === "right" ? 80 : -80} y1={-40} y2={-40} stroke="#171717" strokeWidth={6} markerEnd="url(#wf-force)" /> : null}
            {answered ? <text x={force === "right" ? 40 : -40} y={-54} textAnchor="middle" fontSize={16} fontWeight={900}>F</text> : null}
          </g>
          <text x={320} y={252} textAnchor="middle" fontSize={13} fontWeight={700} fill="#6c6a65">{setup.currentOut ? "⊙ dòng điện đi ra phía em" : "⊗ dòng điện đi vào trong màn hình"}</text>
        </svg>
      </div>
      <div className={styles.row} role="group" aria-label="Dự đoán chiều lực">
        <span className={styles.label}>Đóng mạch: dây bị đẩy về phía nào?</span>
        <button type="button" className={styles.chip} disabled={answered} aria-pressed={guess === "left"} onClick={() => predict("left")}>← Sang trái</button>
        <button type="button" className={styles.chip} disabled={answered} aria-pressed={guess === "right"} onClick={() => predict("right")}>Sang phải →</button>
        <span className={styles.readout}><span><em>Đúng</em> {score.right}/{score.total}</span></span>
      </div>
      <div aria-live="polite">
        {answered ? <p className={styles.feedback} data-tone={guess === force ? "good" : "bad"}>{guess === force ? "Chính xác! " : "Chưa đúng. "}Dây bị đẩy sang {force === "right" ? "phải" : "trái"}. Bấm “Đề mới ngẫu nhiên” để làm tiếp.</p> : null}
      </div>
      <p className={styles.rule}><strong>Quy tắc bàn tay trái:</strong> đặt bàn tay trái sao cho các đường sức từ hướng vào lòng bàn tay, chiều từ cổ tay đến ngón tay giữa hướng theo chiều dòng điện thì ngón tay cái choãi ra 90° chỉ chiều của lực từ.</p>
      <Missions items={[
        { text: `Dự đoán đúng 5 lần (${Math.min(5, score.right)}/5)`, done: done[0] },
        { text: `Đúng ở đủ 4 trường hợp nam châm × dòng điện (${cases.size}/4)`, done: done[1] },
      ]} />
      <Conclusion
        ready={done.every(Boolean)}
        question="Chiều của lực từ tác dụng lên dây dẫn phụ thuộc vào gì?"
        options={["Chiều dòng điện và chiều đường sức từ", "Chỉ phụ thuộc chiều dòng điện", "Chỉ phụ thuộc dây dẫn dài hay ngắn"]}
        right="Đổi chiều dòng điện hoặc lật nam châm thì lực đổi chiều; đổi cả hai thì lực giữ nguyên chiều. Đây chính là cách động cơ điện tạo ra chuyển động."
        wrong="Thử giữ nguyên dòng điện rồi chỉ lật nam châm: dây có đổi hướng không?"
      />
    </div>
  );
}
