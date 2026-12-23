"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { flipBattery, flipMagnet, innerPole, runMagnetTrain, type MagnetSide, type TrainResult, type TrainSetup } from "@/lib/magnet-train";
import styles from "./MagnetTrainSimulator.module.css";

type SlotId = "left" | "battery" | "right";
type PartKind = "magnet" | "battery";
type MissionId = "station-a" | "station-b" | "balanced";
type Trial = { id: number; setup: TrainSetup; label: string; moved: boolean };

const slotIds: SlotId[] = ["left", "battery", "right"];
const slotLabels: Record<SlotId, string> = { left: "Nam châm trái", battery: "Pin", right: "Nam châm phải" };
const emptySetup: TrainSetup = { left: null, battery: null, right: null, wire: "enameled" };
const missions: { id: MissionId; text: string }[] = [
  { id: "station-b", text: "Cho tàu chạy tới Ga B" },
  { id: "station-a", text: "Cho tàu chạy tới Ga A" },
  { id: "balanced", text: "Tìm cách lắp có dòng điện mà tàu vẫn đứng yên" },
];
const quizOptions = [
  "Hai cực cùng tên hướng vào pin",
  "Hai cực khác tên hướng vào pin",
  "Hướng nào cũng được, miễn pin đủ mạnh",
];

const COIL = { left: 70, right: 890, top: 88, bottom: 222, turns: 41 };
const CENTER = 480;
const TRAVEL = 248;

/** One continuous helix seen from the side: front halves bulge left, back halves bulge right. */
function coilPaths() {
  const pitch = (COIL.right - COIL.left) / COIL.turns;
  const mid = (COIL.top + COIL.bottom) / 2;
  const half = (COIL.bottom - COIL.top) / 2;
  const rx = pitch * .5;
  const point = (psi: number) => `${(COIL.left + (pitch * psi) / (2 * Math.PI) - rx * Math.sin(psi)).toFixed(1)} ${(mid + half * Math.cos(psi)).toFixed(1)}`;
  const halfTurn = (start: number) => Array.from({ length: 13 }, (_, k) => `${k ? "L" : "M"}${point(start + (k / 12) * Math.PI)}`).join("");
  let back = "";
  let front = "";
  for (let i = 0; i < COIL.turns; i += 1) {
    front += halfTurn(2 * Math.PI * i);
    back += halfTurn(2 * Math.PI * i + Math.PI);
  }
  return { back, front };
}
const coil = coilPaths();

function Magnet({ x, side, y = 99, width = 62, height = 112 }: { x: number; side: MagnetSide; y?: number; width?: number; height?: number }) {
  const poles = side === "N-left" ? (["N", "S"] as const) : (["S", "N"] as const);
  return (
    <g>
      {poles.map((pole, index) => (
        <g key={pole}>
          <rect x={x + index * width / 2} y={y} width={width / 2} height={height} className={pole === "N" ? styles.north : styles.south} />
          <text x={x + (index + .5) * width / 2} y={y + height / 2 + 9} className={styles.poleText}>{pole}</text>
        </g>
      ))}
      <rect x={x} y={y} width={width} height={height} rx="4" className={styles.partOutline} />
    </g>
  );
}

function Battery({ x, y = 115, width = 190, height = 80, plusRight }: { x: number; y?: number; width?: number; height?: number; plusRight: boolean }) {
  const cap = width * .26;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx="7" className={styles.batteryBody} />
      <rect x={plusRight ? x + width - cap : x} y={y} width={cap} height={height} rx="7" className={styles.batteryPlus} />
      <text x={plusRight ? x + width - cap / 2 : x + cap / 2} y={y + height / 2 + 12} className={styles.signText}>+</text>
      <text x={plusRight ? x + cap / 2 : x + width - cap / 2} y={y + height / 2 + 11} className={styles.signText}>–</text>
    </g>
  );
}

function PartIcon({ kind, setup, slot }: { kind: PartKind; setup?: TrainSetup; slot?: SlotId }) {
  if (kind === "battery") return <svg viewBox="0 0 150 70" aria-hidden="true"><Battery x={6} y={8} width={138} height={54} plusRight={setup?.battery !== "plus-left"} /></svg>;
  const side = setup && slot && slot !== "battery" ? setup[slot] : null;
  return <svg viewBox="0 0 80 100" aria-hidden="true"><Magnet x={9} y={5} height={90} side={side ?? "N-left"} /></svg>;
}

function ForceArrow({ x, direction, label }: { x: number; direction: number; label: string }) {
  return (
    <g className={styles.force}>
      <path d={`M${x - direction * 34} 62H${x + direction * 18}`} />
      <path className={styles.forceHead} d={`M${x + direction * 38} 62l${-direction * 22} -12v24z`} />
      <text x={x} y="40">{label}</text>
    </g>
  );
}

function explain(result: TrainResult) {
  switch (result.outcome) {
    case "no-battery": return { title: "Chưa có dòng điện", text: "Tàu chưa có pin. Không có dòng điện thì ống dây không thành nam châm." };
    case "open-circuit": return { title: "Mạch bị hở", text: "Pin nhỏ hơn ống dây nên không chạm vào dây đồng. Cần vật gì dẫn điện nối cả hai đầu pin với ống dây?" };
    case "insulated": return { title: "Không có dòng điện", text: "Dây đồng có lớp mạ cách điện bên ngoài nên dòng điện từ pin không truyền được vào ống dây. Hãy chọn dây đồng trần." };
    case "balanced": return { title: "Tàu đứng yên", text: "Có dòng điện, nhưng hai lực ngược chiều nhau nên triệt tiêu. Nhìn hai mũi tên đỏ: làm sao để chúng cùng chiều? Nhớ lấy tàu ra ngay, pin đang nóng lên!" };
    case "moves-left": return { title: "Tàu chạy tới Ga A!", text: "Hai lực cùng hướng sang trái: một đầu bị đẩy, một đầu bị hút." };
    case "moves-right": return { title: "Tàu chạy tới Ga B!", text: "Hai lực cùng hướng sang phải: một đầu bị đẩy, một đầu bị hút." };
  }
}

function magnetText(side: MagnetSide | null) {
  return side ? (side === "N-left" ? "N|S" : "S|N") : "…";
}

export default function MagnetTrainSimulator({ presentation = false }: { presentation?: boolean }) {
  const [setup, setSetup] = useState<TrainSetup>(emptySetup);
  const [result, setResult] = useState<TrainResult | null>(null);
  const [running, setRunning] = useState(false);
  const [offset, setOffset] = useState(0);
  const [done, setDone] = useState<MissionId[]>([]);
  const [trials, setTrials] = useState<Trial[]>([]);
  const [notice, setNotice] = useState("");
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ kind: PartKind; x: number; y: number } | null>(null);
  const dragStart = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const frame = useRef(0);
  const trialId = useRef(0);
  const track = useRef<HTMLDivElement | null>(null);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function change(next: TrainSetup) {
    setSetup(next);
    setResult(null);
    setOffset(0);
    setNotice("");
  }

  function place(kind: PartKind, target?: SlotId) {
    if (running) return;
    const slot = target ?? (kind === "battery" ? "battery" : (["left", "right"] as const).find((item) => !setup[item]));
    if (!slot) return;
    if ((slot === "battery") !== (kind === "battery")) {
      setNotice(kind === "battery" ? "Pin phải nằm ở giữa hai nam châm." : "Chỗ giữa dành cho pin. Đặt nam châm vào hai đầu.");
      return;
    }
    if (setup[slot]) {
      setNotice("Chỗ này đã có rồi. Chạm vào để xoay đầu.");
      return;
    }
    change(slot === "battery" ? { ...setup, battery: "plus-right" } : { ...setup, [slot]: "N-left" });
  }

  function flip(slot: SlotId) {
    if (running) return;
    if (slot === "battery") {
      if (setup.battery) change({ ...setup, battery: flipBattery(setup.battery) });
      else setNotice("Kéo pin vào đây, hoặc chạm vào pin trong khay.");
      return;
    }
    const side = setup[slot];
    if (side) change({ ...setup, [slot]: flipMagnet(side) });
    else setNotice("Kéo nam châm vào đây, hoặc chạm vào nam châm trong khay.");
  }

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    suppressClick.current = false;
    dragStart.current = { x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>, kind: PartKind) {
    const start = dragStart.current;
    if (!start) return;
    if (!start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) return;
    start.moved = true;
    setDrag({ kind, x: event.clientX, y: event.clientY });
  }

  function endDrag(event: ReactPointerEvent<HTMLButtonElement>, kind: PartKind) {
    const moved = dragStart.current?.moved;
    dragStart.current = null;
    setDrag(null);
    if (!moved) return;
    suppressClick.current = true;
    const slot = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-slot]")?.dataset.slot;
    if (slot && slotIds.includes(slot as SlotId)) place(kind, slot as SlotId);
  }

  function finish(outcome: TrainResult) {
    setRunning(false);
    const text = explain(outcome);
    trialId.current += 1;
    const trial = { id: trialId.current, setup, label: text.title, moved: outcome.direction !== 0 };
    setTrials((current) => [trial, ...current].slice(0, 8));
    const mission: MissionId | null = outcome.outcome === "moves-left" ? "station-a" : outcome.outcome === "moves-right" ? "station-b" : outcome.outcome === "balanced" ? "balanced" : null;
    if (mission) setDone((current) => current.includes(mission) ? current : [...current, mission]);
  }

  function run() {
    if (running) return;
    const outcome = runMagnetTrain(setup);
    setNotice("");
    setOffset(0);
    setResult(outcome);
    setRunning(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Trên điện thoại nút chạy nằm dưới xa, nên đưa ống dây về giữa màn hình.
    const box = track.current?.getBoundingClientRect();
    if (box && (box.top < 90 || box.bottom > window.innerHeight)) track.current?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
    const duration = reduced ? 1 : outcome.direction ? 2200 : 700;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - startedAt) / duration));
      // Có lực: chạy nhanh dần. Hai lực triệt tiêu: chỉ rung nhẹ tại chỗ.
      setOffset(outcome.direction ? outcome.direction * TRAVEL * t * t : outcome.outcome === "balanced" && !reduced ? Math.sin(t * 40) * 3 * (1 - t) : 0);
      if (t < 1) frame.current = requestAnimationFrame(tick);
      else finish(outcome);
    };
    frame.current = requestAnimationFrame(tick);
  }

  function reset() {
    cancelAnimationFrame(frame.current);
    setRunning(false);
    change({ ...emptySetup, wire: setup.wire });
  }

  const magnetsLeft = 2 - Number(Boolean(setup.left)) - Number(Boolean(setup.right));
  const message = result ? explain(result) : null;
  const x = CENTER + offset;
  const activeLeft = Math.max(COIL.left, x - 130);
  const activeRight = Math.min(COIL.right, x + 130);
  const allDone = missions.every((mission) => done.includes(mission.id));
  const forceLabel = (position: "left" | "right") => {
    const side = setup[position];
    if (!result?.hasCurrent || !side) return "";
    const coilPole = (result.field === 1) === (position === "right") ? "N" : "S";
    return innerPole(position, side) === coilPole ? "đẩy" : "hút";
  };

  return (
    <section className={`${styles.sim} ${presentation ? styles.presentation : ""}`}>
      <ol className={styles.missions} aria-label="Nhiệm vụ">
        {missions.map((mission, index) => (
          <li key={mission.id} className={done.includes(mission.id) ? styles.missionDone : ""}>
            <b aria-hidden="true">{done.includes(mission.id) ? "✓" : index + 1}</b><span>{mission.text}{done.includes(mission.id) ? <i className={styles.srOnly}> (đã xong)</i> : null}</span>
          </li>
        ))}
      </ol>

      <div ref={track} className={styles.track}>
        <svg viewBox="0 0 960 300" role="img" aria-label={`Ống dây đồng nối Ga A bên trái với Ga B bên phải.${message && !running ? ` ${message.title}.` : ""}`}>
          <defs><clipPath id="train-active-coil"><rect x={activeLeft} y="60" width={Math.max(0, activeRight - activeLeft)} height="190" /></clipPath></defs>
          <text x="34" y="160" className={styles.station}>A</text>
          <text x="926" y="160" className={styles.station}>B</text>
          <path d={coil.back} className={`${styles.coilBack} ${setup.wire === "enameled" ? styles.enameled : ""}`} />
          <g transform={`translate(${offset} 0)`}>
            {setup.left ? <Magnet x={CENTER - 159} side={setup.left} /> : null}
            {setup.battery ? <Battery x={CENTER - 95} plusRight={setup.battery === "plus-right"} /> : null}
            {setup.right ? <Magnet x={CENTER + 97} side={setup.right} /> : null}
          </g>
          <path d={coil.front} className={`${styles.coilFront} ${setup.wire === "enameled" ? styles.enameled : ""}`} />
          {result?.hasCurrent ? (
            <>
              <path d={coil.front} clipPath="url(#train-active-coil)" className={styles.coilActive} />
              <g transform={`translate(${offset} 0)`}>
                <ForceArrow x={CENTER - 128} direction={result.leftForce} label={forceLabel("left")} />
                <ForceArrow x={CENTER + 128} direction={result.rightForce} label={forceLabel("right")} />
                <text x={CENTER - 112} y="266" className={result.field === -1 ? styles.coilNorth : styles.coilSouth}>{result.field === -1 ? "N" : "S"}</text>
                <text x={CENTER} y="264" className={styles.coilCaption}>đoạn dây có điện</text>
                <text x={CENTER + 112} y="266" className={result.field === 1 ? styles.coilNorth : styles.coilSouth}>{result.field === 1 ? "N" : "S"}</text>
              </g>
            </>
          ) : null}
        </svg>
      </div>

      <div className={styles.feedback} data-tone={running || !message ? "idle" : result?.direction ? "good" : "wait"} aria-live="polite">
        {running ? <p>Đang thả tàu…</p> : notice ? <p>{notice}</p> : message ? <p><strong>{message.title}</strong> {message.text}</p> : <p>Lắp pin và hai nam châm vào toa tàu, rồi bấm <strong>Cho tàu chạy</strong>.</p>}
      </div>

      <div className={styles.bench}>
        <div className={styles.tray}>
          <h3>Khay đồ</h3>
          <div className={styles.trayParts}>
            {(["magnet", "battery"] as const).map((kind) => {
              const count = kind === "magnet" ? magnetsLeft : setup.battery ? 0 : 1;
              return (
                <button key={kind} type="button" className={styles.part} disabled={!count || running} aria-label={`Lắp ${kind === "magnet" ? "nam châm" : "pin"}, còn ${count}`}
                  onPointerDown={startDrag} onPointerMove={(event) => moveDrag(event, kind)} onPointerUp={(event) => endDrag(event, kind)}
                  onPointerCancel={() => { dragStart.current = null; setDrag(null); }}
                  onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } place(kind); }}>
                  <PartIcon kind={kind} /><span>{kind === "magnet" ? "Nam châm" : "Pin"} × {count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={styles.assembly}>
          <h3>Toa tàu <small>Chạm vào để xoay đầu</small></h3>
          <div className={styles.slots}>
            {slotIds.map((slot) => {
              const filled = Boolean(setup[slot]);
              return (
                <div key={slot} className={`${styles.slot} ${slot === "battery" ? styles.slotWide : ""} ${filled ? styles.slotFilled : ""} ${drag && (drag.kind === "battery") === (slot === "battery") && !filled ? styles.slotTarget : ""}`} data-slot={slot}>
                  <button type="button" className={styles.slotMain} disabled={running} onClick={() => flip(slot)} aria-label={filled ? `Xoay đầu ${slotLabels[slot].toLowerCase()}` : `${slotLabels[slot]}: đang trống`}>
                    {filled ? <PartIcon kind={slot === "battery" ? "battery" : "magnet"} setup={setup} slot={slot} /> : <span>{slotLabels[slot]}</span>}
                  </button>
                  {filled ? <button type="button" className={styles.remove} disabled={running} onClick={() => change({ ...setup, [slot]: null })} aria-label={`Bỏ ${slotLabels[slot].toLowerCase()}`}>×</button> : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className={styles.controls}>
        <fieldset className={styles.wire} disabled={running}>
          <legend>Dây của ống</legend>
          {([["bare", "Đồng trần"], ["enameled", "Đồng có mạ cách điện"]] as const).map(([value, label]) => (
            <label key={value}><input type="radio" name="train-wire" checked={setup.wire === value} onChange={() => change({ ...setup, wire: value })} /><span>{label}</span></label>
          ))}
        </fieldset>
        <button type="button" className="secondary-button" onClick={reset}>Tháo ra lắp lại</button>
        <button type="button" className="primary-button" onClick={run} disabled={running}>▶ Cho tàu chạy</button>
      </div>

      {allDone ? (
        <div className={styles.quiz}>
          <h3>Em rút ra quy tắc gì? Muốn tàu chạy, hai nam châm phải gắn thế nào?</h3>
          <div className={styles.quizOptions}>
            {quizOptions.map((option, index) => (
              <button key={option} type="button" aria-pressed={quizChoice === index} className={quizChoice === index ? (index === 0 ? styles.quizRight : styles.quizWrong) : ""} onClick={() => setQuizChoice(index)}>{option}</button>
            ))}
          </div>
          <div aria-live="polite">
            {quizChoice === 0 ? <p><strong>Đúng rồi.</strong> Đoạn ống dây có điện là một nam châm có hai đầu khác cực. Khi hai cực cùng tên hướng vào pin, một đầu bị đẩy, đầu kia bị hút, nên hai lực cùng chiều. Đảo đầu pin hoặc lật cả hai nam châm thì tàu chạy ngược lại.</p> : null}
            {quizChoice !== null && quizChoice !== 0 ? <p><strong>Chưa đúng.</strong> Xem lại nhật kí: những lần tàu chạy, hai cực áp vào pin là gì?</p> : null}
          </div>
        </div>
      ) : null}

      {trials.length ? (
        <div className={styles.log}>
          <h3>Nhật kí thử</h3>
          <ol>
            {trials.map((trial) => (
              <li key={trial.id}>
                <b>Lần {trial.id}</b>
                <code>[{magnetText(trial.setup.left)}] {trial.setup.battery ? (trial.setup.battery === "plus-right" ? "– pin +" : "+ pin –") : "…"} [{magnetText(trial.setup.right)}]</code>
                <span className={trial.moved ? styles.logGood : ""}>{trial.label}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {drag ? <div className={styles.ghost} style={{ left: drag.x, top: drag.y }} aria-hidden="true"><PartIcon kind={drag.kind} /></div> : null}
    </section>
  );
}
