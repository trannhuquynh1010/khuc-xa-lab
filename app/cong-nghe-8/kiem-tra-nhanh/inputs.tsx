"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { FillQ, HotspotQ, Opt, PlaceQ, RulerQ, TfQ } from "@/lib/cn8-checks";
import CheckFigure from "./CheckFigure";

// Các kiểu trả lời tương tác: xếp thẻ, bấm vào hình, đúng/sai, điền lên hình, kéo thước.

type P<Q, V> = { q: Q; value: V | undefined; onChange: (v: unknown) => void; disabled: boolean; reveal: boolean };

export function NumBox({ value, onChange, disabled, label, wide }: { value: unknown; onChange: (v: unknown) => void; disabled: boolean; label: string; wide?: boolean }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      className={`ck-numbox ${wide ? "wide" : ""}`}
      value={typeof value === "number" ? String(value).replace(".", ",") : (value as string) ?? ""}
      onChange={(e) => {
        const t = e.target.value.replace(/[^0-9.,-]/g, "");
        const n = Number(t.replace(",", "."));
        onChange(t === "" ? undefined : t.endsWith(",") || t.endsWith(".") || Number.isNaN(n) ? t : n);
      }}
      disabled={disabled}
      aria-label={label}
      placeholder="?"
    />
  );
}

function OptView({ o }: { o: Opt }) {
  return (
    <>
      {o.fig ? <CheckFigure fig={o.fig} label={o.text ?? "Hình"} /> : null}
      {o.text ? <span>{o.text}</span> : null}
    </>
  );
}

/* ------------------------------------------------------------ xếp thẻ */
export function PlaceInput({ q, value, onChange, disabled, reveal }: P<PlaceQ, number[]>) {
  const val = value ?? q.targets.map(() => -1);
  const [pick, setPick] = useState<number | null>(null);
  const used = new Set(val.filter((x) => x >= 0));
  const put = (t: number) => {
    if (disabled) return;
    if (pick === null) {
      if (val[t] >= 0) { const nx = [...val]; nx[t] = -1; onChange(nx); }
      return;
    }
    const nx = q.reuse ? [...val] : val.map((x) => (x === pick ? -1 : x));
    nx[t] = pick;
    onChange(nx);
    setPick(null);
  };
  const target = (t: number, cls = "") => {
    const c = val[t];
    const wrong = reveal && c !== q.answer[t];
    return (
      <button key={t} data-slot={t} type="button" className={`ck-slot ${cls} ${c >= 0 ? "filled" : ""} ${pick !== null && !disabled ? "armed" : ""} ${wrong ? "fix" : ""}`} onClick={() => put(t)} disabled={disabled} aria-label={`Ô ${t + 1}`}>
        <span className="ck-slot-label"><OptView o={q.targets[t]} /></span>
        <span className="ck-slot-drop">{c >= 0 ? <OptView o={q.chips[c]} /> : <em>{pick !== null ? "bấm để đặt vào đây" : "trống"}</em>}</span>
        {wrong ? <span className="ck-right-val">Đúng là: {q.chips[q.answer[t]].text ?? "hình khác (xem màu xanh)"}</span> : null}
      </button>
    );
  };
  return (
    <div className={`ck-place ${q.board ? "board" : ""}`}>
      <div className="ck-chips" role="toolbar" aria-label="Các thẻ">
        {q.chips.map((c, i) => (q.reuse || !used.has(i) ? (
          <button key={i} data-chip={i} type="button" className={`ck-chip ${pick === i ? "on" : ""} ${c.fig ? "fig" : ""}`} disabled={disabled} onClick={() => setPick(pick === i ? null : i)} aria-pressed={pick === i}>
            <OptView o={c} />
          </button>
        ) : null))}
        {!disabled && !q.reuse && used.size === q.chips.length ? <span className="ck-muted">Đã đặt hết thẻ. Bấm vào ô để gỡ thẻ ra nếu muốn đổi.</span> : null}
      </div>
      <p className="ck-note">{pick === null ? "Bấm chọn một thẻ ở trên, rồi bấm vào ô muốn đặt. Bấm ô đã có thẻ để gỡ ra." : "Giờ bấm vào ô muốn đặt thẻ."}</p>
      {q.board === "views" ? (
        <div className="ck-views-board">
          {target(0, "tl")}
          {target(1, "tr")}
          {target(2, "bl")}
          <div className="ck-slot br fixed">{q.fig ? <CheckFigure fig={q.fig} label="Vật thể" /> : null}<span className="ck-slot-label"><span>Vật thể</span></span></div>
        </div>
      ) : (
        <div className="ck-slots">{q.targets.map((_, t) => target(t))}</div>
      )}
      {reveal && q.board ? <p className="ck-right-val">Đứng: trên trái · Cạnh: trên phải · Bằng: dưới trái.</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------ bấm vào hình */
export function HotspotInput({ q, value, onChange, disabled, reveal }: P<HotspotQ, string[]>) {
  const sel = value ?? [];
  const marks: Record<string, "right" | "wrong" | "missed"> = {};
  if (reveal) {
    for (const a of q.answer) marks[a] = sel.includes(a) ? "right" : "missed";
    for (const s of sel) if (!q.answer.includes(s)) marks[s] = "wrong";
  }
  return (
    <div className="ck-spot">
      <p className="ck-note">{q.multi ? `Đã chọn ${sel.length} chỗ. Bấm lại để bỏ chọn.` : "Bấm vào một chỗ trên hình."}</p>
      <CheckFigure
        fig={q.spot}
        label="Hình để bấm"
        selected={sel}
        marks={marks}
        onHit={disabled ? undefined : (id) => onChange(q.multi ? (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]) : [id])}
      />
      {reveal ? <p className="ck-right-val">Màu xanh: chỗ đúng · màu đỏ: chọn nhầm.</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------ đúng / sai */
export function TfInput({ q, value, onChange, disabled, reveal }: P<TfQ, (boolean | undefined)[]>) {
  const val = value ?? q.statements.map(() => undefined);
  const set = (i: number, b: boolean) => { const nx = [...val]; nx[i] = b; onChange(nx); };
  return (
    <div className="ck-tf">
      {q.statements.map((s, i) => (
        <div key={i} className={`ck-tf-row ${reveal && val[i] !== s.ok ? "fix" : ""}`}>
          <span>{s.s}</span>
          <div className="ck-tf-btns">
            <button type="button" className={`ck-tf-btn t ${val[i] === true ? "on" : ""} ${reveal && s.ok ? "right" : ""}`} disabled={disabled} onClick={() => set(i, true)} aria-pressed={val[i] === true}>Đúng</button>
            <button type="button" className={`ck-tf-btn f ${val[i] === false ? "on" : ""} ${reveal && !s.ok ? "right" : ""}`} disabled={disabled} onClick={() => set(i, false)} aria-pressed={val[i] === false}>Sai</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ điền số */
export function FillInput({ q, value, onChange, disabled, reveal }: P<FillQ, unknown[]>) {
  const val = value ?? q.blanks.map(() => undefined);
  return (
    <div className="ck-fill">
      {q.sheet ? <CheckFigure fig={q.sheet} label="Hình để đọc kích thước" /> : null}
      <div className="ck-fill-rows">
        {q.blanks.map((b, i) => (
          <label key={i} className={`ck-fill-row ${reveal && val[i] !== b.answer ? "fix" : ""}`}>
            <span>{b.label}</span>
            <NumBox value={val[i]} onChange={(v) => { const nx = [...val]; nx[i] = v; onChange(nx); }} disabled={disabled} label={b.label} />
            {b.unit ? <b>{b.unit}</b> : null}
            {reveal ? <em className="ck-right-val">= {b.answer}</em> : null}
          </label>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ kéo thước */
const PX = 5; // 1 mm = 5 đơn vị trên hình
const PAD = 16;
export function RulerInput({ q, value, onChange, disabled, reveal }: P<RulerQ, number>) {
  const ref = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState(false);
  const v = typeof value === "number" ? value : 0;
  const W = q.max * PX + PAD * 2, H = 92;
  const fromEvent = (e: PointerEvent<SVGSVGElement>) => {
    const svg = ref.current;
    if (!svg) return v;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return v;
    const p = pt.matrixTransform(ctm.inverse());
    return Math.max(0, Math.min(q.max, Math.round((p.x - PAD) / PX)));
  };
  const ticks = [];
  for (let mm = 0; mm <= q.max; mm++) {
    const x = PAD + mm * PX, big = mm % 10 === 0, mid = mm % 5 === 0;
    ticks.push(<line key={mm} x1={x} y1={52} x2={x} y2={52 + (big ? 16 : mid ? 11 : 6)} className="ck-ruler-tick" />);
    if (big) ticks.push(<text key={`t${mm}`} x={x} y={84} fontSize={9} textAnchor="middle" className="ck-ruler-num">{mm / 10}</text>);
  }
  return (
    <div className="ck-ruler">
      <p className="ck-note">{q.caption} · Kéo chấm tím hoặc bấm lên thước, chỉnh từng 1 mm bằng nút − / +.</p>
      <svg
        ref={ref}
        className={`ck-ruler-svg ${disabled ? "off" : ""}`}
        viewBox={`0 0 ${W} ${H}`}
        onPointerDown={(e) => { if (disabled) return; (e.target as Element).setPointerCapture?.(e.pointerId); setDrag(true); onChange(fromEvent(e)); }}
        onPointerMove={(e) => { if (drag && !disabled) onChange(fromEvent(e)); }}
        onPointerUp={() => setDrag(false)}
        onPointerCancel={() => setDrag(false)}
        role="slider"
        aria-valuemin={0}
        aria-valuemax={q.max}
        aria-valuenow={v}
        aria-label="Độ dài đoạn vẽ (mm)"
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); onChange(Math.min(q.max, v + 1)); }
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); onChange(Math.max(0, v - 1)); }
        }}
      >
        <rect x={PAD - 8} y={50} width={q.max * PX + 16} height={40} rx={4} className="ck-ruler-body" />
        {ticks}
        {reveal ? <line x1={PAD} y1={24} x2={PAD + q.answer * PX} y2={24} className="ck-ruler-ans" /> : null}
        <line x1={PAD} y1={36} x2={PAD + v * PX} y2={36} className="ck-ruler-seg" />
        <line x1={PAD} y1={28} x2={PAD} y2={44} className="ck-ruler-seg end" />
        <circle cx={PAD + v * PX} cy={36} r={8} className="ck-ruler-knob" />
        <text x={Math.min(W - 30, Math.max(30, PAD + v * PX))} y={16} fontSize={12} textAnchor="middle" className="ck-ruler-val">{v} mm</text>
      </svg>
      <div className="ck-ruler-btns">
        <button type="button" className="ck-btn" disabled={disabled} onClick={() => onChange(Math.max(0, v - 1))} aria-label="Bớt 1 mm">− 1 mm</button>
        <button type="button" className="ck-btn" disabled={disabled} onClick={() => onChange(Math.min(q.max, v + 1))} aria-label="Thêm 1 mm">+ 1 mm</button>
        {reveal ? <em className="ck-right-val">Độ dài đúng: {q.answer} mm (vạch xanh)</em> : null}
      </div>
    </div>
  );
}
