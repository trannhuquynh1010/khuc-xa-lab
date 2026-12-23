// Oblique 3-D drawing helpers: x to the right, y up, d = depth away from the student (drawn up and to the right).

export type Pt = readonly [number, number];
export type Project = (x: number, y: number, d: number) => Pt;

export const makeProject = (cx: number, cy: number, kx = 0.55, ky = 0.38): Project => (x, y, d) => [cx + x + kx * d, cy - y - ky * d] as const;
export const pts = (list: Pt[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** A box (pole piece or yoke) drawn with its top, front and right faces. */
export function Box({ P, x0, x1, y0, y1, d0, d1, fill, label }: { P: Project; x0: number; x1: number; y0: number; y1: number; d0: number; d1: number; fill: string; label?: string }) {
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

export function Arrow({ from, to, color, width = 5, label, labelAt, size = 15 }: { from: readonly [number, number]; to: readonly [number, number]; color: string; width?: number; label: string; labelAt?: readonly [number, number]; size?: number }) {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const head = 13;
  const base = [to[0] - Math.cos(angle) * head, to[1] - Math.sin(angle) * head];
  const at = labelAt ?? [to[0] + Math.cos(angle) * 14, to[1] + Math.sin(angle) * 14];
  return (
    <g>
      <line x1={from[0]} y1={from[1]} x2={base[0]} y2={base[1]} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <polygon points={pts([to, [base[0] + Math.cos(angle + Math.PI / 2) * 7, base[1] + Math.sin(angle + Math.PI / 2) * 7], [base[0] - Math.cos(angle + Math.PI / 2) * 7, base[1] - Math.sin(angle + Math.PI / 2) * 7]])} fill={color} />
      <text x={at[0]} y={at[1] + 5} textAnchor="middle" fontSize={size} fontWeight={900} fill={color} stroke="#fff" strokeWidth={3} paintOrder="stroke">{label}</text>
    </g>
  );
}

