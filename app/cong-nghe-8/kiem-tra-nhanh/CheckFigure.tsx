import type { FigEl, Figure, LineK, Pt } from "@/lib/cn8-checks";

// Vẽ hình minh hoạ của câu hỏi (toạ độ y hướng lên, như bản vẽ kĩ thuật).
// Với câu "bấm vào hình": phần tử có hit bấm được; selected / marks tô màu.

const cls = (k: LineK = "thick") => `ck-l ${k}`;
const P = ([x, y]: Pt) => `${x},${-y}`;

type HitProps = { onHit?: (id: string) => void; selected?: string[]; marks?: Record<string, "right" | "wrong" | "missed"> };

function shape(e: FigEl, i: number | string, extra?: string) {
  const c = (k?: LineK) => `${cls(k)}${extra ? " " + extra : ""}`;
  switch (e.t) {
    case "line":
      return <line key={i} x1={e.a[0]} y1={-e.a[1]} x2={e.b[0]} y2={-e.b[1]} className={c(e.k)} />;
    case "poly":
      return e.closed
        ? <polygon key={i} points={e.pts.map(P).join(" ")} className={c(e.k)} style={e.fill ? { fill: e.fill } : undefined} />
        : <polyline key={i} points={e.pts.map(P).join(" ")} className={c(e.k)} />;
    case "circle":
      return <circle key={i} cx={e.c[0]} cy={-e.c[1]} r={e.r} className={c(e.k)} style={e.fill ? { fill: e.fill } : undefined} />;
    case "arc": {
      const rad = (a: number) => (a * Math.PI) / 180;
      const s: Pt = [e.c[0] + e.r * Math.cos(rad(e.a0)), e.c[1] + e.r * Math.sin(rad(e.a0))];
      const t: Pt = [e.c[0] + e.r * Math.cos(rad(e.a1)), e.c[1] + e.r * Math.sin(rad(e.a1))];
      const large = Math.abs(e.a1 - e.a0) > 180 ? 1 : 0;
      return <path key={i} d={`M ${s[0]} ${-s[1]} A ${e.r} ${e.r} 0 ${large} 0 ${t[0]} ${-t[1]}`} className={c(e.k)} />;
    }
    default:
      return null;
  }
}

function el(e: FigEl, i: number, hp: HitProps) {
  switch (e.t) {
    case "line": case "poly": case "circle": case "arc": {
      if (!e.hit || !hp.onHit) return shape(e, i);
      const id = e.hit;
      const on = hp.selected?.includes(id);
      const mark = hp.marks?.[id];
      const state = `${on ? "sel" : ""} ${mark ?? ""}`.trim();
      // vùng bấm rộng hơn nét thật
      const hitEl = e.t === "poly" && e.closed
        ? <polygon points={e.pts.map(P).join(" ")} className="ck-hit-area" />
        : e.t === "circle" ? <circle cx={e.c[0]} cy={-e.c[1]} r={e.r} className="ck-hit-line" />
          : shape({ ...e, k: "none" }, "h", "ck-hit-line");
      return (
        <g key={i} data-hit={id} className={`ck-hit ${state}`} onClick={() => hp.onHit?.(id)} role="button" aria-pressed={on} tabIndex={0}
          onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); hp.onHit?.(id); } }}>
          {shape(e, "s")}
          {hitEl}
        </g>
      );
    }
    case "text":
      return <text key={i} x={e.at[0]} y={-e.at[1]} fontSize={e.size ?? 6} textAnchor={e.anchor ?? "middle"} fontWeight={e.bold ? 700 : 500} fill={e.color ?? "#222"}>{e.s}</text>;
    case "dim": {
      if (e.vertical) {
        // kích thước thẳng đứng: đường gióng nằm ngang, chữ số bên trái, đọc từ dưới lên
        const x = e.a[0] + e.off, s = Math.sign(e.off) || -1, ar = 3;
        const [y0, y1] = [Math.min(e.a[1], e.b[1]), Math.max(e.a[1], e.b[1])];
        const ym = (y0 + y1) / 2;
        return (
          <g key={i}>
            <line x1={e.a[0] + s} y1={-y0} x2={x + s * 2} y2={-y0} className="ck-l thin" />
            <line x1={e.b[0] + s} y1={-y1} x2={x + s * 2} y2={-y1} className="ck-l thin" />
            <line x1={x} y1={-y0} x2={x} y2={-y1} className="ck-l thin" />
            <polyline points={`${x - 1},${-(y0 + ar)} ${x},${-y0} ${x + 1},${-(y0 + ar)}`} className="ck-l thin" />
            <polyline points={`${x - 1},${-(y1 - ar)} ${x},${-y1} ${x + 1},${-(y1 - ar)}`} className="ck-l thin" />
            <text x={x - 1.3} y={-ym} fontSize={5.5} textAnchor="middle" fill="#222" transform={`rotate(-90 ${x - 1.3} ${-ym})`}>{e.s}</text>
          </g>
        );
      }
      const y = e.a[1] + e.off, s = Math.sign(e.off) || -1, ar = 3;
      const [x0, x1] = [Math.min(e.a[0], e.b[0]), Math.max(e.a[0], e.b[0])];
      return (
        <g key={i}>
          <line x1={x0} y1={-(e.a[1] + s)} x2={x0} y2={-(y + s * 2)} className="ck-l thin" />
          <line x1={x1} y1={-(e.b[1] + s)} x2={x1} y2={-(y + s * 2)} className="ck-l thin" />
          <line x1={x0} y1={-y} x2={x1} y2={-y} className="ck-l thin" />
          <polyline points={`${x0 + ar},${-y - 1} ${x0},${-y} ${x0 + ar},${-y + 1}`} className="ck-l thin" />
          <polyline points={`${x1 - ar},${-y - 1} ${x1},${-y} ${x1 - ar},${-y + 1}`} className="ck-l thin" />
          <text x={(x0 + x1) / 2} y={-(y + 1.3)} fontSize={5.5} textAnchor="middle" fill="#222">{e.s}</text>
        </g>
      );
    }
    case "tag":
      return (
        <g key={i} className="ck-tag">
          <line x1={e.at[0]} y1={-e.at[1]} x2={e.to[0]} y2={-e.to[1]} />
          <circle cx={e.to[0]} cy={-e.to[1]} r={1.1} className="dot" />
          <circle cx={e.at[0]} cy={-e.at[1]} r={4.6} />
          <text x={e.at[0]} y={-e.at[1] + 2.1} fontSize={6} textAnchor="middle">{e.s}</text>
        </g>
      );
    case "arrow": {
      const [ax, ay] = e.a, [bx, by] = e.b;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const ux = (bx - ax) / len, uy = (by - ay) / len;
      const h = 7, w = 4;
      const head = `${bx},${-by} ${bx - ux * h - uy * w},${-(by - uy * h + ux * w)} ${bx - ux * h + uy * w},${-(by - uy * h - ux * w)}`;
      const lx = ax - ux * 7, ly = ay - uy * 7;
      const id = e.hit;
      const live = Boolean(id && hp.onHit);
      const on = id ? hp.selected?.includes(id) : false;
      const mark = id ? hp.marks?.[id] : undefined;
      return (
        <g key={i} data-hit={live ? id : undefined} className={`ck-arrow ${live ? "ck-hit" : ""} ${on ? "sel" : ""} ${mark ?? ""}`} onClick={live ? () => hp.onHit?.(id!) : undefined} role={live ? "button" : undefined} aria-pressed={live ? on : undefined} aria-label={e.s ? `Mũi tên ${e.s}` : undefined}>
          <line x1={ax} y1={-ay} x2={bx - ux * h} y2={-(by - uy * h)} className="ck-arrow-line" />
          <polygon points={head} className="ck-arrow-head" />
          {e.s ? <><circle cx={lx} cy={-ly} r={6} className="ck-arrow-badge" /><text x={lx} y={-ly + 2.6} fontSize={7.5} textAnchor="middle" className="ck-arrow-text">{e.s}</text></> : null}
          {live ? <line x1={ax - ux * 12} y1={-(ay - uy * 12)} x2={bx} y2={-by} className="ck-hit-line wide" /> : null}
        </g>
      );
    }
  }
}

export default function CheckFigure({ fig, label, ...hp }: { fig: Figure; label?: string } & HitProps) {
  const [x0, y0, x1, y1] = fig.box;
  return (
    <svg className={`ck-fig ${hp.onHit ? "spot" : ""}`} viewBox={`${x0} ${-y1} ${x1 - x0} ${y1 - y0}`} style={{ maxWidth: fig.maxW ?? 360 }} role="img" aria-label={label ?? "Hình minh hoạ"}>
      {fig.els.map((e, i) => el(e, i, hp))}
    </svg>
  );
}
