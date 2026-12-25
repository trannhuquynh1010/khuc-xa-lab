"use client";

import { useRef, useState, type PointerEvent } from "react";
import { GRID_RANK, GRID_STYLE_LABEL, alignDrawn, visibleSegs, type DrawnSeg, type GridQ, type GridSeg, type GridStyle } from "@/lib/cn8-checks";

// Lưới vẽ: chọn loại nét, bấm điểm đầu rồi điểm cuối để kẻ (tự nắn thẳng ngang/đứng).
// Sau mỗi đoạn, điểm cuối thành điểm đầu của đoạn tiếp theo; bấm lại điểm đang chọn để dừng.

const CELL = 24;
const M = 14;
const DASH: Record<GridStyle, string | undefined> = { thick: undefined, thin: undefined, hidden: "7 4", center: "16 4 3 4" };
const WIDTH: Record<GridStyle, number> = { thick: 3.6, thin: 1.4, hidden: 1.6, center: 1.4 };

type Tool = GridStyle | "erase";

function segLine(key: string | number, x1: number, y1: number, x2: number, y2: number, k: GridStyle, rows: number, className?: string) {
  const X = (x: number) => M + x * CELL, Y = (y: number) => M + (rows - y) * CELL;
  return <line key={key} x1={X(x1)} y1={Y(y1)} x2={X(x2)} y2={Y(y2)} strokeWidth={WIDTH[k]} strokeDasharray={DASH[k]} className={className} />;
}

export default function GridSketch({ q, value, onChange, disabled, showExpected }: {
  q: GridQ;
  value: DrawnSeg[];
  onChange: (v: DrawnSeg[]) => void;
  disabled?: boolean;
  showExpected?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tool, setTool] = useState<Tool>(q.tools[0]);
  const [start, setStart] = useState<[number, number] | null>(null);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const W = M * 2 + q.cols * CELL, H = M * 2 + q.rows * CELL;
  // câu chấm không phụ thuộc vị trí: dời đáp án về chỗ học sinh đã vẽ
  let sx = 0, sy = 0;
  if (showExpected && q.free && value.length) {
    const al = alignDrawn(q, value);
    sx = value[0][0] - al[0][0];
    sy = value[0][1] - al[0][1];
  }

  const toGrid = (e: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const p = pt.matrixTransform(ctm.inverse());
    const fx = (p.x - M) / CELL, fy = q.rows - (p.y - M) / CELL;
    return { fx, fy, x: Math.max(0, Math.min(q.cols, Math.round(fx))), y: Math.max(0, Math.min(q.rows, Math.round(fy))) };
  };

  const snap = (a: [number, number], b: [number, number]): [number, number] =>
    Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? [b[0], a[1]] : [a[0], b[1]];

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    const g = toGrid(e);
    if (!g) return;
    if (tool === "erase") {
      // Tẩy nét đang nhìn thấy (nét mạnh nhất) trước; nét bị che bên dưới sẽ lộ ra.
      let best = -1, bestD = 0.45, bestRank = -1;
      value.forEach(([x1, y1, x2, y2, k], i) => {
        const [lx, hx] = [Math.min(x1, x2), Math.max(x1, x2)], [ly, hy] = [Math.min(y1, y2), Math.max(y1, y2)];
        const cx = Math.max(lx, Math.min(hx, g.fx)), cy = Math.max(ly, Math.min(hy, g.fy));
        const d = Math.hypot(g.fx - cx, g.fy - cy);
        if (d >= 0.45) return;
        const rank = GRID_RANK[k];
        if (rank > bestRank || (rank === bestRank && d < bestD)) { bestRank = rank; bestD = d; best = i; }
      });
      if (best >= 0) onChange(value.filter((_, i) => i !== best));
      return;
    }
    const p: [number, number] = [g.x, g.y];
    if (!start) { setStart(p); return; }
    const end = snap(start, p);
    if (end[0] === start[0] && end[1] === start[1]) { setStart(null); return; }
    onChange([...value, [start[0], start[1], end[0], end[1], tool]]);
    setStart(end);
  };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (disabled || !start || tool === "erase") { if (hover) setHover(null); return; }
    const g = toGrid(e);
    if (g) setHover(snap(start, [g.x, g.y]));
  };

  const pick = (t: Tool) => { setTool(t); setStart(null); setHover(null); };

  const dots = [];
  for (let x = 0; x <= q.cols; x++) for (let y = 0; y <= q.rows; y++) dots.push(<circle key={`${x}-${y}`} cx={M + x * CELL} cy={M + (q.rows - y) * CELL} r={1.3} className="ck-grid-dot" />);
  const vlines = Array.from({ length: q.cols + 1 }, (_, x) => <line key={`v${x}`} x1={M + x * CELL} y1={M} x2={M + x * CELL} y2={H - M} />);
  const hlines = Array.from({ length: q.rows + 1 }, (_, y) => <line key={`h${y}`} x1={M} y1={M + y * CELL} x2={W - M} y2={M + y * CELL} />);

  return (
    <div className="ck-grid">
      <div className="ck-grid-tools" role="toolbar" aria-label="Chọn loại nét">
        {q.tools.map((t) => (
          <button key={t} type="button" className={`ck-tool ${tool === t ? "on" : ""}`} onClick={() => pick(t)} disabled={disabled}>
            <svg viewBox="0 0 40 10" aria-hidden="true"><line x1="2" y1="5" x2="38" y2="5" strokeWidth={WIDTH[t] * 0.8} strokeDasharray={t === "hidden" ? "5 3" : t === "center" ? "11 3 2 3" : undefined} /></svg>
            {GRID_STYLE_LABEL[t]}
          </button>
        ))}
        <button type="button" className={`ck-tool ${tool === "erase" ? "on" : ""}`} onClick={() => pick("erase")} disabled={disabled}>Tẩy nét</button>
        <button type="button" className="ck-tool plain" onClick={() => { onChange(value.slice(0, -1)); setStart(null); }} disabled={disabled || !value.length}>↶ Hoàn tác</button>
        <button type="button" className="ck-tool plain" onClick={() => { onChange([]); setStart(null); }} disabled={disabled || !value.length}>Xoá hết</button>
      </div>
      <svg
        ref={svgRef}
        className={`ck-grid-svg ${disabled ? "off" : ""} ${tool === "erase" ? "erase" : ""}`}
        viewBox={`0 0 ${W} ${H}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Lưới vẽ ${q.cols} × ${q.rows} ô, ${q.cellLabel}`}
      >
        <g className="ck-grid-lines">{vlines}{hlines}</g>
        {dots}
        <g className="ck-guide">{(q.guide ?? []).map((s: GridSeg, i) => segLine(`g${i}`, s.a[0], s.a[1], s.b[0], s.b[1], s.k, q.rows))}</g>
        {showExpected ? <g className="ck-expected">{q.expect.map((s, i) => segLine(`e${i}`, s.a[0] + sx, s.a[1] + sy, s.b[0] + sx, s.b[1] + sy, s.k, q.rows))}</g> : null}
        {/* Chỗ chồng nét chỉ hiện nét mạnh nhất – đúng nét được chấm. */}
        <g className="ck-drawn">{visibleSegs(value).map(([x1, y1, x2, y2, k], i) => segLine(i, x1, y1, x2, y2, k, q.rows))}</g>
        {start && hover && tool !== "erase" ? <g className="ck-preview">{segLine("p", start[0], start[1], hover[0], hover[1], tool, q.rows)}</g> : null}
        {start ? <circle cx={M + start[0] * CELL} cy={M + (q.rows - start[1]) * CELL} r={5} className="ck-start" /> : null}
      </svg>
      <p className="ck-grid-foot">
        <span>{q.cellLabel}</span>
        <span>{tool === "erase" ? "Bấm vào nét cần xoá." : start ? "Bấm điểm tiếp theo để kẻ · bấm lại điểm đỏ để dừng." : "Bấm một điểm để bắt đầu kẻ."}</span>
      </p>
    </div>
  );
}
