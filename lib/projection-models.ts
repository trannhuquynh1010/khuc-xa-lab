// Vật thể mẫu cho mô phỏng Hình chiếu vuông góc (Công nghệ 8 – Bài 2).
// Hệ trục theo mm: x – chiều dài (sang phải), y – chiều rộng (ra sau), z – chiều cao (lên trên).
// Mọi vật thể nằm trong hộp [0, L] × [0, D] × [0, H].
// Các hình chiếu dùng phương pháp chiếu góc thứ nhất:
//  - Hình chiếu đứng: u = x, v = z.
//  - Hình chiếu bằng: u = x, v = y (mặt trước của vật ở phía dưới hình).
//  - Hình chiếu cạnh: u = D − y (mặt trước của vật ở bên phải hình), v = z.

export type Pt = [number, number];
export type LineKind = "visible" | "hidden" | "center";
export type Stroke = { kind: LineKind; pts: Pt[]; closed?: boolean } | { kind: LineKind; circle: [number, number, number] };
export type View = Stroke[];

export type Part =
  | { type: "box"; at: [number, number, number]; size: [number, number, number] }
  | { type: "extrudeX"; x0: number; length: number; outline: Pt[]; holes?: { c: Pt; r: number }[] }
  | { type: "extrudeY"; y0: number; length: number; outline: Pt[]; holes?: { c: Pt; r: number }[] }
  | { type: "extrudeZ"; z0: number; length: number; outline: Pt[]; holes?: { c: Pt; r: number }[] }
  | { type: "cylinderZ"; c: Pt; z0: number; r: number; h: number }
  | { type: "coneZ"; c: Pt; z0: number; r: number; h: number; sides?: number };

export type ViewKey = "front" | "top" | "left";

/**
 * Kích thước ghi trên một hình chiếu (toạ độ u, v của hình chiếu đó).
 * dir "h": đường kích thước nằm ngang, off > 0 đặt phía trên, off < 0 phía dưới.
 * dir "v": đường kích thước thẳng đứng, off > 0 đặt bên trái, off < 0 bên phải.
 * off = 0: đường kích thước đi qua chính hai điểm (không có đường gióng).
 */
export type Dim = { view: ViewKey; dir: "h" | "v"; a: Pt; b: Pt; off: number; text?: string };

export type ProjectionModel = {
  id: string;
  name: string;
  group: "basic" | "combined" | "hidden";
  note: string;
  size: [number, number, number];
  parts: Part[];
  views: { front: View; top: View; left: View };
  dims: Dim[];
};

const rect = (x0: number, y0: number, x1: number, y1: number, kind: LineKind = "visible"): Stroke =>
  ({ kind, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], closed: true });
const line = (a: Pt, b: Pt, kind: LineKind = "visible"): Stroke => ({ kind, pts: [a, b] });
const poly = (pts: Pt[], kind: LineKind = "visible"): Stroke => ({ kind, pts, closed: true });
const circle = (cx: number, cy: number, r: number, kind: LineKind = "visible"): Stroke => ({ kind, circle: [cx, cy, r] });
const cross = (cx: number, cy: number, r: number, ext = 4): Stroke[] => [
  line([cx - r - ext, cy], [cx + r + ext, cy], "center"),
  line([cx, cy - r - ext], [cx, cy + r + ext], "center"),
];
const vAxis = (u: number, v0: number, v1: number, ext = 4) => line([u, v0 - ext], [u, v1 + ext], "center");
const hAxis = (v: number, u0: number, u1: number, ext = 4) => line([u0 - ext, v], [u1 + ext, v], "center");

const hd = (view: ViewKey, a: Pt, b: Pt, off: number, text?: string): Dim => ({ view, dir: "h", a, b, off, text });
const vd = (view: ViewKey, a: Pt, b: Pt, off: number, text?: string): Dim => ({ view, dir: "v", a, b, off, text });

const TRI_B = 20 * Math.sqrt(3); // chiều cao tam giác đều cạnh 40

export const projectionModels: ProjectionModel[] = [
  {
    id: "hop", name: "Hình hộp chữ nhật", group: "basic",
    note: "Ba hình chiếu đều là hình chữ nhật, thể hiện chiều dài, chiều rộng và chiều cao của hình hộp.",
    size: [60, 40, 30],
    parts: [{ type: "box", at: [0, 0, 0], size: [60, 40, 30] }],
    views: { front: [rect(0, 0, 60, 30)], top: [rect(0, 0, 60, 40)], left: [rect(0, 0, 40, 30)] },
    dims: [hd("front", [0, 0], [60, 0], -8), vd("front", [0, 0], [0, 30], 8), vd("top", [0, 0], [0, 40], 8)],
  },
  {
    id: "lang-tru", name: "Lăng trụ tam giác đều", group: "basic",
    note: "Hình chiếu bằng là tam giác đều; hình chiếu đứng và hình chiếu cạnh là hình chữ nhật.",
    size: [40, TRI_B, 50],
    parts: [{ type: "extrudeZ", z0: 0, length: 50, outline: [[0, TRI_B], [20, 0], [40, TRI_B]] }],
    views: {
      front: [rect(0, 0, 40, 50), line([20, 0], [20, 50])],
      top: [poly([[0, TRI_B], [20, 0], [40, TRI_B]])],
      left: [rect(0, 0, TRI_B, 50)],
    },
    dims: [vd("front", [0, 0], [0, 50], 8), hd("top", [0, TRI_B], [40, TRI_B], 8)],
  },
  {
    id: "chop", name: "Hình chóp tứ giác đều", group: "basic",
    note: "Hình chiếu đứng và hình chiếu cạnh là tam giác cân; hình chiếu bằng là hình vuông có hai đường chéo.",
    size: [40, 40, 50],
    parts: [{ type: "coneZ", c: [20, 20], z0: 0, r: 20 * Math.SQRT2, h: 50, sides: 4 }],
    views: {
      front: [poly([[0, 0], [40, 0], [20, 50]]), vAxis(20, 0, 50)],
      top: [rect(0, 0, 40, 40), line([0, 0], [40, 40]), line([0, 40], [40, 0])],
      left: [poly([[0, 0], [40, 0], [20, 50]]), vAxis(20, 0, 50)],
    },
    dims: [vd("front", [0, 0], [20, 50], 8), hd("top", [0, 0], [40, 0], -8), vd("top", [0, 0], [0, 40], 8)],
  },
  {
    id: "tru", name: "Hình trụ", group: "basic",
    note: "Hình chiếu đứng và hình chiếu cạnh là hình chữ nhật; hình chiếu bằng là hình tròn. Luôn vẽ đường tâm, đường trục.",
    size: [40, 40, 50],
    parts: [{ type: "cylinderZ", c: [20, 20], z0: 0, r: 20, h: 50 }],
    views: {
      front: [rect(0, 0, 40, 50), vAxis(20, 0, 50)],
      top: [circle(20, 20, 20), ...cross(20, 20, 20)],
      left: [rect(0, 0, 40, 50), vAxis(20, 0, 50)],
    },
    dims: [hd("front", [0, 50], [40, 50], 8, "Ø40"), vd("front", [0, 0], [0, 50], 8)],
  },
  {
    id: "non", name: "Hình nón", group: "basic",
    note: "Hình chiếu đứng và hình chiếu cạnh là tam giác cân; hình chiếu bằng là hình tròn.",
    size: [40, 40, 50],
    parts: [{ type: "coneZ", c: [20, 20], z0: 0, r: 20, h: 50 }],
    views: {
      front: [poly([[0, 0], [40, 0], [20, 50]]), vAxis(20, 0, 50)],
      top: [circle(20, 20, 20), ...cross(20, 20, 20)],
      left: [poly([[0, 0], [40, 0], [20, 50]]), vAxis(20, 0, 50)],
    },
    dims: [hd("front", [0, 0], [40, 0], -8, "Ø40"), vd("front", [0, 0], [20, 50], 8)],
  },
  {
    id: "goi-do", name: "Gối đỡ", group: "combined",
    note: "Ghép từ khối hộp 80 × 70 × 30 và khối trụ Ø60 cao 40, đặt chính giữa. Đây cũng là vật thể của bài KTTX lần 2 – bật “Hiện kích thước” để xem đủ kích thước.",
    size: [80, 70, 70],
    parts: [{ type: "box", at: [0, 0, 0], size: [80, 70, 30] }, { type: "cylinderZ", c: [40, 35], z0: 30, r: 30, h: 40 }],
    views: {
      front: [rect(0, 0, 80, 30), rect(10, 30, 70, 70), vAxis(40, 30, 70)],
      top: [rect(0, 0, 80, 70), circle(40, 35, 30), ...cross(40, 35, 30)],
      left: [rect(0, 0, 70, 30), rect(5, 30, 65, 70), vAxis(35, 30, 70)],
    },
    dims: [hd("front", [10, 70], [70, 70], 8, "Ø60"), vd("front", [0, 0], [0, 30], 8), vd("front", [0, 30], [10, 70], 8), vd("front", [0, 0], [10, 70], 18), hd("top", [0, 0], [80, 0], -8), vd("top", [0, 0], [0, 70], 8)],
  },
  {
    id: "gia-chu-l", name: "Giá chữ L", group: "combined",
    note: "Tấm đế 80 × 50 × 20 và thành đứng dày 20 ở phía sau, cao 70.",
    size: [80, 50, 70],
    parts: [{ type: "extrudeX", x0: 0, length: 80, outline: [[0, 0], [50, 0], [50, 70], [30, 70], [30, 20], [0, 20]] }],
    views: {
      front: [rect(0, 0, 80, 70), line([0, 20], [80, 20])],
      top: [rect(0, 0, 80, 50), line([0, 30], [80, 30])],
      left: [poly([[0, 0], [50, 0], [50, 20], [20, 20], [20, 70], [0, 70]])],
    },
    dims: [hd("front", [0, 0], [80, 0], -8), vd("front", [0, 0], [0, 70], 8), hd("left", [0, 0], [50, 0], -8), hd("left", [0, 70], [20, 70], 8), vd("left", [50, 0], [50, 20], -8)],
  },
  {
    id: "khuyet-sau", name: "Khối khuyết phía sau", group: "hidden",
    note: "Phần khuyết ở phía sau bị mặt trước che khuất: trên hình chiếu đứng, đáy chỗ khuyết vẽ bằng nét đứt.",
    size: [60, 50, 50],
    parts: [{ type: "extrudeX", x0: 0, length: 60, outline: [[0, 0], [50, 0], [50, 30], [25, 30], [25, 50], [0, 50]] }],
    views: {
      front: [rect(0, 0, 60, 50), line([0, 30], [60, 30], "hidden")],
      top: [rect(0, 0, 60, 50), line([0, 25], [60, 25])],
      left: [poly([[0, 0], [50, 0], [50, 50], [25, 50], [25, 30], [0, 30]])],
    },
    dims: [hd("front", [0, 0], [60, 0], -8), vd("front", [0, 0], [0, 50], 8), hd("left", [0, 0], [50, 0], -8), vd("left", [0, 0], [0, 30], 8), hd("left", [25, 50], [50, 50], 8)],
  },
  {
    id: "khoi-co-lo", name: "Khối có lỗ trụ", group: "hidden",
    note: "Lỗ Ø30 khoan suốt từ trái sang phải. Nhìn từ trước và từ trên, lỗ bị che nên vẽ bằng nét đứt. Đây cũng là vật thể của bài KTTX lần 3 – bật “Hiện kích thước” để xem đủ kích thước.",
    size: [70, 40, 50],
    parts: [{ type: "extrudeX", x0: 0, length: 70, outline: [[0, 0], [40, 0], [40, 50], [0, 50]], holes: [{ c: [20, 25], r: 15 }] }],
    views: {
      front: [rect(0, 0, 70, 50), line([0, 10], [70, 10], "hidden"), line([0, 40], [70, 40], "hidden"), hAxis(25, 0, 70)],
      top: [rect(0, 0, 70, 40), line([0, 5], [70, 5], "hidden"), line([0, 35], [70, 35], "hidden"), hAxis(20, 0, 70)],
      left: [rect(0, 0, 40, 50), circle(20, 25, 15), ...cross(20, 25, 15)],
    },
    dims: [hd("front", [0, 0], [70, 0], -8), vd("front", [0, 0], [0, 50], 8), vd("front", [70, 10], [70, 40], -9, "Ø30"), hd("left", [0, 0], [40, 0], -8)],
  },
  {
    id: "ong-lot", name: "Ống lót", group: "hidden",
    note: "Ống trụ Ø50, lỗ Ø30, dài 70 (SGK Hình 1.6). Lỗ bên trong là cạnh khuất ở hình chiếu đứng và hình chiếu bằng.",
    size: [70, 50, 50],
    parts: [{ type: "extrudeX", x0: 0, length: 70, outline: circlePts(25, 25, 25), holes: [{ c: [25, 25], r: 15 }] }],
    views: {
      front: [rect(0, 0, 70, 50), line([0, 10], [70, 10], "hidden"), line([0, 40], [70, 40], "hidden"), hAxis(25, 0, 70)],
      top: [rect(0, 0, 70, 50), line([0, 10], [70, 10], "hidden"), line([0, 40], [70, 40], "hidden"), hAxis(25, 0, 70)],
      left: [circle(25, 25, 25), circle(25, 25, 15), ...cross(25, 25, 25)],
    },
    dims: [hd("front", [0, 0], [70, 0], -8), vd("front", [70, 10], [70, 40], -9, "Ø30"), vd("front", [70, 0], [70, 50], -20, "Ø50")],
  },
];

function circlePts(cx: number, cy: number, r: number, n = 64): Pt[] {
  return Array.from({ length: n }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)] as Pt);
}

export const projectionGroups: { key: ProjectionModel["group"]; label: string }[] = [
  { key: "basic", label: "Khối cơ bản" },
  { key: "combined", label: "Vật thể ghép" },
  { key: "hidden", label: "Có cạnh khuất" },
];

export type DimShape = { segs: [Pt, Pt][]; text: string; at: Pt; vertical: boolean };

/** Dựng đường gióng, đường kích thước, mũi tên và vị trí chữ số của một kích thước (toạ độ hình chiếu). */
export function dimShape(d: Dim, arrow = 3, over = 2): DimShape {
  const segs: [Pt, Pt][] = [];
  const [a, b] = [d.a, d.b];
  const text = d.text ?? String(Math.round(Math.abs(d.dir === "h" ? b[0] - a[0] : b[1] - a[1]) * 10) / 10);
  const head = (p: Pt, dx: number, dy: number) => {
    // mũi tên hở tại p, hướng (dx, dy) chỉ vào p
    const w = arrow * 0.32;
    segs.push([p, [p[0] - dx * arrow - dy * w, p[1] - dy * arrow + dx * w]], [p, [p[0] - dx * arrow + dy * w, p[1] - dy * arrow - dx * w]]);
  };
  if (d.dir === "h") {
    const y = d.off === 0 ? a[1] : d.off > 0 ? Math.max(a[1], b[1]) + d.off : Math.min(a[1], b[1]) + d.off;
    const s = Math.sign(d.off);
    if (d.off !== 0) for (const p of [a, b]) segs.push([[p[0], p[1] + s * 1], [p[0], y + s * over]]);
    const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
    segs.push([[x0, y], [x1, y]]);
    head([x0, y], -1, 0); head([x1, y], 1, 0);
    return { segs, text, at: [(x0 + x1) / 2, y + 1.2], vertical: false };
  }
  const x = d.off === 0 ? a[0] : d.off > 0 ? Math.min(a[0], b[0]) - d.off : Math.max(a[0], b[0]) - d.off;
  const s = -Math.sign(d.off);
  if (d.off !== 0) for (const p of [a, b]) segs.push([[p[0] + s * 1, p[1]], [x + s * over, p[1]]]);
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  segs.push([[x, y0], [x, y1]]);
  head([x, y0], 0, -1); head([x, y1], 0, 1);
  return { segs, text, at: [x - 1.2, (y0 + y1) / 2], vertical: true };
}

/** Biến một nét (đường thẳng, đa giác, đường tròn) thành các đoạn thẳng theo kiểu nét. */
export function strokeSegments(stroke: Stroke, scale = 1): [Pt, Pt][] {
  let pts: Pt[];
  if ("circle" in stroke) {
    const [cx, cy, r] = stroke.circle;
    pts = circlePts(cx, cy, r, 72);
    pts.push(pts[0]);
  } else {
    pts = stroke.closed ? [...stroke.pts, stroke.pts[0]] : stroke.pts;
  }
  const pattern = stroke.kind === "hidden" ? [4, 2] : stroke.kind === "center" ? [12, 2, 2, 2] : null;
  const segs: [Pt, Pt][] = [];
  if (!pattern) {
    for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
    return segs;
  }
  const pat = pattern.map((p) => p * scale);
  let idx = 0;
  let left = pat[0];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let pos = 0;
    while (pos < len - 1e-9) {
      const step = Math.min(left, len - pos);
      if (idx % 2 === 0) {
        const t0 = pos / len, t1 = (pos + step) / len;
        segs.push([[a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]]);
      }
      pos += step;
      left -= step;
      if (left <= 1e-9) { idx = (idx + 1) % pat.length; left = pat[idx]; }
    }
  }
  return segs;
}
