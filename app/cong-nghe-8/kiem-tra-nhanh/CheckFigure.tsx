import type { FigEl, Figure, LineK, Pt } from "@/lib/cn8-checks";

// Vẽ hình minh hoạ của câu hỏi (toạ độ y hướng lên, như bản vẽ kĩ thuật).

const cls = (k: LineK = "thick") => `ck-l ${k}`;
const P = ([x, y]: Pt) => `${x},${-y}`;

function el(e: FigEl, i: number) {
  switch (e.t) {
    case "line":
      return <line key={i} x1={e.a[0]} y1={-e.a[1]} x2={e.b[0]} y2={-e.b[1]} className={cls(e.k)} />;
    case "poly":
      return e.closed
        ? <polygon key={i} points={e.pts.map(P).join(" ")} className={cls(e.k)} style={e.fill ? { fill: e.fill } : undefined} />
        : <polyline key={i} points={e.pts.map(P).join(" ")} className={cls(e.k)} />;
    case "circle":
      return <circle key={i} cx={e.c[0]} cy={-e.c[1]} r={e.r} className={cls(e.k)} style={e.fill ? { fill: e.fill } : undefined} />;
    case "arc": {
      const rad = (a: number) => (a * Math.PI) / 180;
      const s: Pt = [e.c[0] + e.r * Math.cos(rad(e.a0)), e.c[1] + e.r * Math.sin(rad(e.a0))];
      const t: Pt = [e.c[0] + e.r * Math.cos(rad(e.a1)), e.c[1] + e.r * Math.sin(rad(e.a1))];
      const large = Math.abs(e.a1 - e.a0) > 180 ? 1 : 0;
      return <path key={i} d={`M ${s[0]} ${-s[1]} A ${e.r} ${e.r} 0 ${large} 0 ${t[0]} ${-t[1]}`} className={cls(e.k)} />;
    }
    case "text":
      return <text key={i} x={e.at[0]} y={-e.at[1]} fontSize={e.size ?? 6} textAnchor={e.anchor ?? "middle"} fontWeight={e.bold ? 700 : 500} fill={e.color ?? "#222"}>{e.s}</text>;
    case "dim": {
      // kích thước nằm ngang: đường gióng, đường kích thước có mũi tên, chữ số ở trên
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
  }
}

export default function CheckFigure({ fig, label }: { fig: Figure; label?: string }) {
  const [x0, y0, x1, y1] = fig.box;
  return (
    <svg className="ck-fig" viewBox={`${x0} ${-y1} ${x1 - x0} ${y1 - y0}`} style={{ maxWidth: fig.maxW ?? 360 }} role="img" aria-label={label ?? "Hình minh hoạ"}>
      {fig.els.map(el)}
    </svg>
  );
}
