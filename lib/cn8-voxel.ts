// Vật thể ghép từ các khối lập phương nhỏ (để sinh đề ngẫu nhiên):
// tính 3 hình chiếu vuông góc (nét thấy / nét khuất) và vẽ hình 3D (trục đo đẳng góc).
// Quy ước: x sang phải, y ra phía sau (mặt trước y = 0), z hướng lên.
// Phương pháp chiếu góc thứ nhất: đứng nhìn từ trước, bằng nhìn từ trên, cạnh nhìn từ trái.

import type { FigEl, Figure, Pt } from "./cn8-checks";

export type Vox = { nx: number; ny: number; nz: number; cells: Uint8Array };
export type ViewKey = "front" | "top" | "side";
export type ViewSeg = { a: Pt; b: Pt; k: "thick" | "hidden" };
export type View = { w: number; h: number; segs: ViewSeg[] };

export const VIEW_NAME: Record<ViewKey, string> = { front: "hình chiếu đứng", top: "hình chiếu bằng", side: "hình chiếu cạnh" };
export const VIEW_DIR: Record<ViewKey, string> = { front: "từ trước tới", top: "từ trên xuống", side: "từ trái sang" };

export function makeVox(nx: number, ny: number, nz: number): Vox {
  return { nx, ny, nz, cells: new Uint8Array(nx * ny * nz) };
}
export function occ(v: Vox, x: number, y: number, z: number) {
  if (x < 0 || y < 0 || z < 0 || x >= v.nx || y >= v.ny || z >= v.nz) return false;
  return v.cells[(z * v.ny + y) * v.nx + x] === 1;
}
export function setBox(v: Vox, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, on = true) {
  for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (x >= 0 && y >= 0 && z >= 0 && x < v.nx && y < v.ny && z < v.nz) v.cells[(z * v.ny + y) * v.nx + x] = on ? 1 : 0;
  }
}
/** Vật thể từ bảng chiều cao: h[y][x], y = 0 là hàng phía trước. */
export function fromHeights(h: number[][]): Vox {
  const ny = h.length, nx = h[0].length, nz = Math.max(...h.flat());
  const v = makeVox(nx, ny, nz);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) setBox(v, x, y, 0, x + 1, y + 1, h[y][x]);
  return v;
}
export function cloneVox(v: Vox): Vox {
  return { ...v, cells: new Uint8Array(v.cells) };
}
export function voxKey(v: Vox) {
  return `${v.nx}.${v.ny}.${v.nz}.${Array.from(v.cells).join("")}`;
}
export function mirrorX(v: Vox): Vox {
  const m = makeVox(v.nx, v.ny, v.nz);
  for (let z = 0; z < v.nz; z++) for (let y = 0; y < v.ny; y++) for (let x = 0; x < v.nx; x++) if (occ(v, x, y, z)) setBox(m, v.nx - 1 - x, y, z, v.nx - x, y + 1, z + 1);
  return m;
}
export function voxCount(v: Vox) {
  return v.cells.reduce((s, c) => s + c, 0);
}

/* ------------------------------------------------------------ hình chiếu */
function viewAccess(v: Vox, key: ViewKey) {
  // o(u, w, k): ô (u, w) trên hình chiếu, lớp sâu k (k = 0 gần người nhìn nhất)
  if (key === "front") return { W: v.nx, H: v.nz, D: v.ny, o: (u: number, w: number, k: number) => occ(v, u, k, w) };
  if (key === "top") return { W: v.nx, H: v.ny, D: v.nz, o: (u: number, w: number, k: number) => occ(v, u, w, v.nz - 1 - k) };
  return { W: v.ny, H: v.nz, D: v.nx, o: (u: number, w: number, k: number) => occ(v, k, v.ny - 1 - u, w) };
}

const isEdge = (a: boolean, b: boolean, c: boolean, d: boolean) => {
  // 4 khối quanh một đường thẳng (a,b cùng lớp trước; c,d lớp sau; a,c cùng phía)
  const n = +a + +b + +c + +d;
  return n === 1 || n === 3 || (n === 2 && a === d);
};

/** Các nét của một hình chiếu, toạ độ theo ô (gốc ở góc dưới trái). */
export function viewOf(v: Vox, key: ViewKey): View {
  const { W, H, D, o } = viewAccess(v, key);
  const INF = 1e9;
  const depth = (u: number, w: number) => {
    if (u < 0 || w < 0 || u >= W || w >= H) return INF;
    for (let k = 0; k < D; k++) if (o(u, w, k)) return k;
    return INF;
  };
  const units: { a: Pt; b: Pt; k: "thick" | "hidden"; dir: "h" | "v" }[] = [];
  // đoạn ngang tại w = j, giữa ô (i, j-1) và (i, j)
  for (let j = 0; j <= H; j++) for (let i = 0; i < W; i++) {
    const dmin = Math.min(depth(i, j - 1), depth(i, j));
    let vis = false, any = false;
    for (let k = 0; k <= D; k++) {
      if (isEdge(o(i, j - 1, k - 1), o(i, j, k - 1), o(i, j - 1, k), o(i, j, k))) {
        any = true;
        if (k <= dmin) { vis = true; break; }
      }
    }
    if (any) units.push({ a: [i, j], b: [i + 1, j], k: vis ? "thick" : "hidden", dir: "h" });
  }
  // đoạn đứng tại u = i, giữa ô (i-1, j) và (i, j)
  for (let i = 0; i <= W; i++) for (let j = 0; j < H; j++) {
    const dmin = Math.min(depth(i - 1, j), depth(i, j));
    let vis = false, any = false;
    for (let k = 0; k <= D; k++) {
      if (isEdge(o(i - 1, j, k - 1), o(i, j, k - 1), o(i - 1, j, k), o(i, j, k))) {
        any = true;
        if (k <= dmin) { vis = true; break; }
      }
    }
    if (any) units.push({ a: [i, j], b: [i, j + 1], k: vis ? "thick" : "hidden", dir: "v" });
  }
  // nối các đoạn đơn vị thẳng hàng, cùng loại nét
  const segs: ViewSeg[] = [];
  const key2 = (p: Pt) => `${p[0]},${p[1]}`;
  const byStart = new Map<string, typeof units[number]>();
  for (const u of units) byStart.set(`${u.dir}${u.k}${key2(u.a)}`, u);
  const used = new Set<typeof units[number]>();
  for (const u of units) {
    if (used.has(u)) continue;
    // chỉ bắt đầu từ đoạn không có đoạn liền trước
    const prev: Pt = u.dir === "h" ? [u.a[0] - 1, u.a[1]] : [u.a[0], u.a[1] - 1];
    if (byStart.has(`${u.dir}${u.k}${key2(prev)}`)) continue;
    let end = u;
    used.add(u);
    for (;;) {
      const nx = byStart.get(`${u.dir}${u.k}${key2(end.b)}`);
      if (!nx) break;
      used.add(nx);
      end = nx;
    }
    segs.push({ a: u.a, b: end.b, k: u.k });
  }
  return { w: W, h: H, segs };
}

export function hasHidden(view: View) {
  return view.segs.some((s) => s.k === "hidden");
}
export function viewSig(view: View) {
  return `${view.w}x${view.h}|` + view.segs.map((s) => `${s.k[0]}${s.a.join(",")}-${s.b.join(",")}`).sort().join(";");
}

/* ------------------------------------------------------------ hình 3D */
const COS30 = Math.cos(Math.PI / 6);
const isoP = (x: number, y: number, z: number, s: number): Pt => [(x - y) * COS30 * s, ((x + y) * 0.5 + z) * s];

const FACE_FILL = { top: "#eef3f8", front: "#bfd0e2", left: "#8ea8c4" };

/** Hình 3D trục đo đẳng góc của vật thể (thấy mặt trước, mặt trái, mặt trên). */
export function isoFigure(v: Vox, s = 10, maxW = 220, extra: FigEl[] = []): Figure {
  const els: FigEl[] = [];
  const list: [number, number, number][] = [];
  for (let z = 0; z < v.nz; z++) for (let y = 0; y < v.ny; y++) for (let x = 0; x < v.nx; x++) if (occ(v, x, y, z)) list.push([x, y, z]);
  list.sort((a, b) => (b[0] + b[1] - b[2]) - (a[0] + a[1] - a[2]));
  const P = (x: number, y: number, z: number) => isoP(x, y, z, s);
  const face = (pts: Pt[], fill: string, edges: boolean[]) => {
    els.push({ t: "poly", pts, closed: true, k: "none", fill });
    pts.forEach((p, i) => { if (edges[i]) els.push({ t: "line", a: p, b: pts[(i + 1) % pts.length], k: "edge" }); });
  };
  const cont = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => occ(v, x, y, z) && !occ(v, x + nx, y + ny, z + nz);
  for (const [x, y, z] of list) {
    if (!occ(v, x, y, z + 1)) {
      // mặt trên: các cạnh y = y, x = x+1, y = y+1, x = x
      face([P(x, y, z + 1), P(x + 1, y, z + 1), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], FACE_FILL.top, [
        !cont(x, y - 1, z, 0, 0, 1), !cont(x + 1, y, z, 0, 0, 1), !cont(x, y + 1, z, 0, 0, 1), !cont(x - 1, y, z, 0, 0, 1),
      ]);
    }
    if (!occ(v, x, y - 1, z)) {
      face([P(x, y, z), P(x + 1, y, z), P(x + 1, y, z + 1), P(x, y, z + 1)], FACE_FILL.front, [
        !cont(x, y, z - 1, 0, -1, 0), !cont(x + 1, y, z, 0, -1, 0), !cont(x, y, z + 1, 0, -1, 0), !cont(x - 1, y, z, 0, -1, 0),
      ]);
    }
    if (!occ(v, x - 1, y, z)) {
      face([P(x, y, z), P(x, y + 1, z), P(x, y + 1, z + 1), P(x, y, z + 1)], FACE_FILL.left, [
        !cont(x, y, z - 1, -1, 0, 0), !cont(x, y + 1, z, -1, 0, 0), !cont(x, y, z + 1, -1, 0, 0), !cont(x, y - 1, z, -1, 0, 0),
      ]);
    }
  }
  els.push(...extra);
  // khung bao
  const corners: Pt[] = [];
  for (const x of [0, v.nx]) for (const y of [0, v.ny]) for (const z of [0, v.nz]) corners.push(P(x, y, z));
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  const m = s * 0.6;
  return { box: [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m], els, maxW };
}
export { isoP };

/** Hình chiếu dạng hình vẽ (nét đậm / nét đứt), mỗi ô = s đơn vị. */
export function viewFigure(view: View, s = 10, maxW = 150, opts: { solidHidden?: boolean; dropHidden?: boolean; mono?: boolean } = {}): Figure {
  const els: FigEl[] = [];
  for (const g of view.segs) {
    if (g.k === "hidden" && opts.dropHidden) continue;
    const k = opts.mono ? "plain" : g.k === "hidden" && !opts.solidHidden ? "hidden" : "thick";
    els.push({ t: "line", a: [g.a[0] * s, g.a[1] * s], b: [g.b[0] * s, g.b[1] * s], k });
  }
  const m = s * 0.5;
  return { box: [-m, -m, view.w * s + m, view.h * s + m], els, maxW };
}

/* ------------------------------------------------------------ sinh vật thể ngẫu nhiên */
export type Rng = () => number;
export const ri = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
export const pick = <T,>(r: Rng, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)];

/** Bậc, khối chữ L, chữ T… ghép từ bảng chiều cao. */
export function randomHeights(r: Rng, nx: number, ny: number, maxH = 3): number[][] {
  for (let tries = 0; tries < 200; tries++) {
    const h = Array.from({ length: ny }, () => Array.from({ length: nx }, () => ri(r, 1, maxH)));
    // làm mượt: mỗi hàng có tối đa 2 mức để hình gọn, dễ đọc
    for (const row of h) {
      const cut = ri(r, 1, nx - 1);
      const a = row[0], b = row[nx - 1];
      for (let x = 0; x < nx; x++) row[x] = x < cut ? a : b;
    }
    const flat = h.flat();
    if (new Set(flat).size < 2) continue;
    return h;
  }
  return [[1, 2, 2], [2, 2, 3]];
}

/** Vật thể có các hình chiếu đều khác nhau, không có nét khuất (cho bài hình chiếu cơ bản). */
export function randomPlainObject(r: Rng): Vox {
  for (let t = 0; t < 400; t++) {
    const v = fromHeights(randomHeights(r, ri(r, 3, 4), ri(r, 2, 3)));
    const views = (["front", "top", "side"] as ViewKey[]).map((k) => viewOf(v, k));
    if (views.some(hasHidden)) continue;
    const sigs = new Set(views.map(viewSig));
    if (sigs.size < 3) continue;
    // hình chiếu phải có ít nhất 1 nét bên trong (không chỉ là hình chữ nhật)
    if (views.filter((vw) => vw.segs.length > 4).length < 2) continue;
    if (viewSig(viewOf(mirrorX(v), "front")) === viewSig(views[0]) && viewSig(viewOf(mirrorX(v), "top")) === viewSig(views[1])) continue;
    return v;
  }
  return fromHeights([[1, 1, 2], [2, 2, 2]]);
}

/** Vật thể có cạnh khuất (rãnh, lỗ vuông xuyên suốt, bậc phía sau thấp hơn). */
export function randomHiddenObject(r: Rng): Vox {
  for (let t = 0; t < 400; t++) {
    const kind = ri(r, 0, 2);
    let nx = ri(r, 3, 4), ny = ri(r, 2, 3);
    let v: Vox;
    if (kind === 0) {
      // khối hộp có lỗ vuông xuyên suốt (lỗ nằm hẳn bên trong)
      ny = 3; nx = ri(r, 3, 4);
      const nz = 3;
      v = makeVox(nx, ny, nz);
      setBox(v, 0, 0, 0, nx, ny, nz);
      const axis = ri(r, 0, 2);
      const x = ri(r, 1, nx - 2);
      if (axis === 0) setBox(v, 0, 1, 1, nx, 2, 2, false);
      else if (axis === 1) setBox(v, x, 0, 1, x + 1, ny, 2, false);
      else setBox(v, x, 1, 0, x + 1, 2, nz, false);
      // bậc phía trên để vật thể không chỉ là hình hộp
      if (r() < 0.5) setBox(v, 0, 0, nz - 1, 1, ny, nz, false);
    } else if (kind === 1) {
      // khối có rãnh ở mặt đáy chạy suốt
      const nz = ri(r, 2, 3);
      v = makeVox(nx, ny, nz);
      setBox(v, 0, 0, 0, nx, ny, nz);
      if (r() < 0.5) { const x = ri(r, 1, nx - 2); setBox(v, x, 0, 0, x + 1, ny, 1, false); }
      else { const y = ny > 2 ? 1 : 0; setBox(v, 0, y, 0, nx, y + 1, 1, false); }
      // thêm bậc phía trên cho đỡ đơn điệu
      if (r() < 0.6) setBox(v, 0, 0, nz - 1, ri(r, 1, nx - 1), ny, nz, false);
    } else {
      // phía trước cao hơn phía sau → nét khuất ở hình chiếu đứng / cạnh
      const h = randomHeights(r, nx, ny);
      for (let x = 0; x < nx; x++) h[0][x] = Math.max(...h.map((row) => row[x])) + (r() < 0.5 ? 1 : 0);
      v = fromHeights(h.map((row) => row.map((c) => Math.min(4, c))));
    }
    if (voxCount(v) < 6) continue;
    const views = (["front", "top", "side"] as ViewKey[]).map((k) => viewOf(v, k));
    if (!views.some(hasHidden)) continue;
    if (new Set(views.map(viewSig)).size < 3) continue;
    return v;
  }
  const v = makeVox(4, 2, 3);
  setBox(v, 0, 0, 0, 4, 2, 3);
  setBox(v, 0, 0, 1, 4, 2, 2, false);
  setBox(v, 0, 0, 1, 4, 1, 2, true);
  return v;
}

/** Thay đổi nhẹ vật thể (thêm / bớt một khối) – dùng làm phương án nhiễu. */
export function mutate(r: Rng, v: Vox): Vox | null {
  for (let t = 0; t < 60; t++) {
    const m = cloneVox(v);
    const x = ri(r, 0, v.nx - 1), y = ri(r, 0, v.ny - 1);
    // tìm cột, đổi chiều cao cột đó ±1
    let h = 0;
    while (h < v.nz && occ(v, x, y, h)) h++;
    const up = r() < 0.5;
    if (up && h < v.nz && h > 0) setBox(m, x, y, h, x + 1, y + 1, h + 1);
    else if (!up && h > 1) setBox(m, x, y, h - 1, x + 1, y + 1, h, false);
    else continue;
    if (voxKey(m) !== voxKey(v)) return m;
  }
  return null;
}
