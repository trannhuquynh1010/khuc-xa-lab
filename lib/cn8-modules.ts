// Nội dung 5 module "Kiểm tra nhanh trước thực hành" – Công nghệ 8, Vẽ kĩ thuật.
// Mỗi câu là một "slot": mỗi lần làm, make(r) sinh một đề khác (số liệu, vật thể, cách hỏi, thứ tự phương án).

import type { CheckModule, FigEl, Figure, GridSeg, GridStyle, LineK, Opt, Pt, Rng, Slot } from "./cn8-checks";
import {
  VIEW_DIR, VIEW_NAME, hasHidden, isoFigure, isoP, mirrorX, mutate, pick, randomHiddenObject, randomPlainObject, ri,
  viewFigure, viewOf, viewSig, type ViewKey, type Vox,
} from "./cn8-voxel";

/* ================================================================ tiện ích */
function shuffle<T>(r: Rng, arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const sample = <T,>(r: Rng, arr: readonly T[], n: number) => shuffle(r, arr).slice(0, n);
const fmt = (n: number) => n.toLocaleString("vi-VN").replace(/\./g, " ");

/** Trộn phương án, trả về đáp án mới. options[0] là phương án đúng. */
function mixChoice(r: Rng, options: Opt[]) {
  const order = shuffle(r, options.map((_, i) => i));
  return { options: order.map((i) => options[i]), answer: order.indexOf(0) };
}
function mixMulti(r: Rng, options: { o: Opt; ok: boolean }[]) {
  const s = shuffle(r, options);
  return { options: s.map((x) => x.o), answer: s.flatMap((x, i) => (x.ok ? [i] : [])) };
}
/** Xếp thẻ: targets[i] đúng với chips[i]; extra = thẻ nhiễu. */
function mixPlace(r: Rng, targets: Opt[], chips: Opt[], extra: Opt[] = []) {
  const all = [...chips, ...extra];
  const order = shuffle(r, all.map((_, i) => i));
  return { targets, chips: order.map((i) => all[i]), answer: targets.map((_, i) => order.indexOf(i)) };
}
function mixOrder(r: Rng, items: string[]) {
  let mix = shuffle(r, items.map((_, i) => i));
  if (mix.every((v, i) => v === i)) mix = [...mix.slice(1), mix[0]];
  return { items, mix };
}

/* ================================================================ hình vẽ */
const L = (a: Pt, b: Pt, k: LineK = "thick", hit?: string): FigEl => ({ t: "line", a, b, k, hit });
const R = (x: number, y: number, w: number, h: number, k: LineK = "thick", hit?: string): FigEl => ({ t: "poly", pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true, k, hit });
const C = (x: number, y: number, r: number, k: LineK = "thick", hit?: string): FigEl => ({ t: "circle", c: [x, y], r, k, hit });
const T = (x: number, y: number, s: string, size = 6, extra: Partial<Extract<FigEl, { t: "text" }>> = {}): FigEl => ({ t: "text", at: [x, y], s, size, ...extra });
const axH = (y: number, x0: number, x1: number, e = 4, hit?: string) => L([x0 - e, y], [x1 + e, y], "center", hit);
const axV = (x: number, y0: number, y1: number, e = 4, hit?: string) => L([x, y0 - e], [x, y1 + e], "center", hit);
const cross = (x: number, y: number, r: number, e = 4) => [axH(y, x - r, x + r, e), axV(x, y - r, y + r, e)];
const fig = (box: [number, number, number, number], els: FigEl[], maxW?: number): Figure => ({ box, els, maxW });
const dimH = (x0: number, x1: number, y: number, off: number, s: string): FigEl => ({ t: "dim", a: [x0, y], b: [x1, y], off, s });
const dimV = (y0: number, y1: number, x: number, off: number, s: string): FigEl => ({ t: "dim", a: [x, y0], b: [x, y1], off, s, vertical: true });

/** Phóng to toạ độ hình (giữ nguyên độ dày nét) – cho mặt bằng vẽ theo đơn vị 100 mm. */
function scaleFig(f: Figure, k: number): Figure {
  const S = (p: Pt): Pt => [p[0] * k, p[1] * k];
  const els = f.els.map((e): FigEl => {
    switch (e.t) {
      case "line": return { ...e, a: S(e.a), b: S(e.b) };
      case "poly": return { ...e, pts: e.pts.map(S) };
      case "circle": return { ...e, c: S(e.c), r: e.r * k };
      case "arc": return { ...e, c: S(e.c), r: e.r * k };
      case "text": return { ...e, at: S(e.at) };
      default: return e;
    }
  });
  return { ...f, box: [f.box[0] * k, f.box[1] * k, f.box[2] * k, f.box[3] * k], els };
}

/** Tấm có lỗ (vuông hoặc tròn) ở giữa: hình chiếu đứng + hình chiếu cạnh, mọi nét có hit riêng. */
function plateDrawing(W: number, H: number, hole: number, round: boolean, wrong?: { id: string; k: LineK }) {
  const els: FigEl[] = [];
  const types: Record<string, LineK> = {};
  const add = (id: string, k: LineK, make: (k: LineK) => FigEl | FigEl[]) => {
    types[id] = k;
    const kk = wrong?.id === id ? wrong.k : k;
    const e = make(kk);
    els.push(...(Array.isArray(e) ? e : [e]));
  };
  const cx = W / 2, cy = H / 2, gap = 22, sw = 16, sx = W + gap;
  add("bao", "thick", (k) => R(0, 0, W, H, k, "bao"));
  add("lo", "thick", (k) => (round ? C(cx, cy, hole / 2, k, "lo") : R(cx - hole / 2, cy - hole / 2, hole, hole, k, "lo")));
  add("truc-ngang", "center", (k) => L([-5, cy], [W + 5, cy], k, "truc-ngang"));
  add("truc-dung", "center", (k) => L([cx, -5], [cx, H + 5], k, "truc-dung"));
  add("canh-bao", "thick", (k) => R(sx, 0, sw, H, k, "canh-bao"));
  add("khuat-tren", "hidden", (k) => L([sx, cy + hole / 2], [sx + sw, cy + hole / 2], k, "khuat-tren"));
  add("khuat-duoi", "hidden", (k) => L([sx, cy - hole / 2], [sx + sw, cy - hole / 2], k, "khuat-duoi"));
  add("truc-canh", "center", (k) => L([sx - 5, cy], [sx + sw + 5, cy], k, "truc-canh"));
  // kích thước chiều dài (đường gióng + đường kích thước riêng để bấm được)
  const dy = -12;
  add("giong-trai", "thin", (k) => L([0, -2], [0, dy - 3], k, "giong-trai"));
  add("giong-phai", "thin", (k) => L([W, -2], [W, dy - 3], k, "giong-phai"));
  add("duong-kt", "thin", (k) => L([0, dy], [W, dy], k, "duong-kt"));
  els.push(
    { t: "poly", pts: [[3, dy + 1], [0, dy], [3, dy - 1]], k: "thin" },
    { t: "poly", pts: [[W - 3, dy + 1], [W, dy], [W - 3, dy - 1]], k: "thin" },
    T(W / 2, dy + 1.5, String(W)),
  );
  return { figure: fig([-10, dy - 8, sx + sw + 10, H + 10], els, 460), types };
}

/* --- kí hiệu cửa trên tường ngang (tường dày 6, lỗ cửa rộng w, từ x0) --- */
function openingEls(kind: "door1" | "door2" | "win1" | "win2", x0: number, w: number, y: number, t: number, flip = false, hit?: string): FigEl[] {
  const els: FigEl[] = [L([x0, y], [x0, y + t], "thick"), L([x0 + w, y], [x0 + w, y + t], "thick")];
  if (kind === "win1") els.push(L([x0, y], [x0 + w, y], "thin", hit), L([x0, y + t / 2], [x0 + w, y + t / 2], "thin", hit), L([x0, y + t], [x0 + w, y + t], "thin", hit));
  if (kind === "win2") for (let i = 0; i < 4; i++) els.push(L([x0, y + (t * i) / 3], [x0 + w, y + (t * i) / 3], "thin", hit));
  const yo = flip ? y : y + t, s = flip ? -1 : 1;
  if (kind === "door1") els.push(L([x0, yo], [x0, yo + s * w], "thin", hit), { t: "arc", c: [x0, yo], r: w, a0: flip ? -90 : 0, a1: flip ? 0 : 90, k: "thin", hit });
  if (kind === "door2") {
    const h = w / 2;
    els.push(L([x0, yo], [x0, yo + s * h], "thin", hit), { t: "arc", c: [x0, yo], r: h, a0: flip ? -90 : 0, a1: flip ? 0 : 90, k: "thin", hit });
    els.push(L([x0 + w, yo], [x0 + w, yo + s * h], "thin", hit), { t: "arc", c: [x0 + w, yo], r: h, a0: flip ? 180 : 90, a1: flip ? 270 : 180, k: "thin", hit });
  }
  if (hit) els.push({ t: "poly", pts: [[x0, y - (flip ? w * 0.6 : 0)], [x0 + w, y - (flip ? w * 0.6 : 0)], [x0 + w, y + t + (flip ? 0 : w * 0.6)], [x0, y + t + (flip ? 0 : w * 0.6)]], closed: true, k: "none", fill: "transparent", hit });
  return els;
}
function symbolFig(kind: "door1" | "door2" | "win1" | "win2", mirror = false): Figure {
  const els: FigEl[] = [L([0, 0], [20, 0]), L([0, 6], [20, 6]), L([44, 0], [64, 0]), L([44, 6], [64, 6]), ...openingEls(kind, 20, 24, 0, 6)];
  if (mirror) for (const e of els) if (e.t === "arc") { e.c = [64 - e.c[0], e.c[1]]; const a0 = 180 - e.a1, a1 = 180 - e.a0; e.a0 = a0; e.a1 = a1; } else if (e.t === "line") { e.a = [64 - e.a[0], e.a[1]]; e.b = [64 - e.b[0], e.b[1]]; }
  return fig([-2, -6, 68, 38], els, 150);
}
const SYMBOL_NAME = { door1: "Cửa đi một cánh", door2: "Cửa đi đơn hai cánh", win1: "Cửa sổ đơn", win2: "Cửa sổ kép" } as const;

/* --- kí hiệu đồ đạc (đơn vị: 100 mm), góc dưới trái tại (x, y) --- */
type Furn = "giuong-doi" | "giuong-don" | "sofa" | "ban-tra" | "be-xi" | "chau-rua" | "bep" | "tu";
const FURN: Record<Furn, { name: string; w: number; h: number; draw: (x: number, y: number) => FigEl[] }> = {
  "giuong-doi": { name: "Giường đôi", w: 16, h: 20, draw: (x, y) => [R(x, y, 16, 20, "thin"), R(x + 1.5, y + 15.5, 5.5, 3, "thin"), R(x + 9, y + 15.5, 5.5, 3, "thin"), L([x, y + 13], [x + 16, y + 13], "thin")] },
  "giuong-don": { name: "Giường đơn", w: 10, h: 20, draw: (x, y) => [R(x, y, 10, 20, "thin"), R(x + 2, y + 15.5, 6, 3, "thin"), L([x, y + 13], [x + 10, y + 13], "thin")] },
  sofa: { name: "Sofa", w: 20, h: 8, draw: (x, y) => [R(x, y, 20, 8, "thin"), R(x, y, 2.5, 8, "thin"), R(x + 17.5, y, 2.5, 8, "thin"), R(x + 2.5, y + 5.5, 15, 2.5, "thin"), L([x + 10, y], [x + 10, y + 5.5], "thin")] },
  "ban-tra": { name: "Bàn trà", w: 10, h: 6, draw: (x, y) => [R(x, y, 10, 6, "thin"), R(x + 1, y + 1, 8, 4, "thin")] },
  "be-xi": { name: "Bệ xí", w: 4, h: 7, draw: (x, y) => [R(x, y + 5, 4, 2, "thin"), { t: "poly", pts: Array.from({ length: 24 }, (_, i) => [x + 2 + 1.8 * Math.cos((i / 24) * 2 * Math.PI), y + 2.6 + 2.5 * Math.sin((i / 24) * 2 * Math.PI)] as Pt), closed: true, k: "thin" }] },
  "chau-rua": { name: "Chậu rửa", w: 5, h: 4, draw: (x, y) => [R(x, y, 5, 4, "thin"), { t: "poly", pts: Array.from({ length: 24 }, (_, i) => [x + 2.5 + 1.8 * Math.cos((i / 24) * 2 * Math.PI), y + 1.8 + 1.3 * Math.sin((i / 24) * 2 * Math.PI)] as Pt), closed: true, k: "thin" }, C(x + 2.5, y + 3.4, 0.3, "thin")] },
  bep: { name: "Bếp nấu", w: 12, h: 6, draw: (x, y) => [R(x, y, 12, 6, "thin"), C(x + 3.5, y + 3, 1.6, "thin"), C(x + 8.5, y + 3, 1.6, "thin")] },
  tu: { name: "Tủ quần áo", w: 12, h: 6, draw: (x, y) => [R(x, y, 12, 6, "thin"), L([x, y], [x + 12, y + 6], "thin"), L([x, y + 6], [x + 12, y], "thin")] },
};
function furnFig(k: Furn): Figure {
  const f = FURN[k];
  return scaleFig(fig([-2, -2, f.w + 2, f.h + 2], f.draw(0, 0), Math.max(70, f.w * 7)), 4);
}

/* --- vật thể ghép khối --- */
const VS = 20; // 1 cạnh khối = 20 đơn vị hình
const isoOf = (v: Vox, maxW = 230, extra: FigEl[] = []) => isoFigure(v, VS, maxW, extra);
const viewFig = (v: Vox, k: ViewKey, opts: Parameters<typeof viewFigure>[3] = {}) => {
  const vw = viewOf(v, k);
  return viewFigure(vw, VS, (vw.w * VS + VS) * 1.7, opts);
};
/** Ba hình chiếu đặt đúng vị trí trên một hình. */
function threeViews(v: Vox): Figure {
  const f = viewOf(v, "front"), t = viewOf(v, "top"), s = viewOf(v, "side");
  const g = VS * 1.2;
  const els: FigEl[] = [];
  const put = (vw: typeof f, ox: number, oy: number) => {
    for (const sg of vw.segs) els.push(L([ox + sg.a[0] * VS, oy + sg.a[1] * VS], [ox + sg.b[0] * VS, oy + sg.b[1] * VS], sg.k === "hidden" ? "hidden" : "thick"));
  };
  const topY = 0, frontY = t.h * VS + g;
  put(t, 0, topY);
  put(f, 0, frontY);
  put(s, f.w * VS + g, frontY);
  const W = f.w * VS + g + s.w * VS, H = frontY + f.h * VS;
  return fig([-10, -10, W + 10, H + 10], els, Math.min(360, (W + 20) * 1.5));
}

/** Hai khối khác nhau về hình dạng nhìn thấy (so theo 3 hình chiếu). */
const voxSig = (v: Vox) => (["front", "top", "side"] as ViewKey[]).map((k) => viewSig(viewOf(v, k))).join("#");

/* --- khối có lỗ trụ (tham số), hình 3D --- */
function blockWithHoleIso(L0: number, W0: number, H0: number, d: number, axis: "x" | "y" | "z"): Figure {
  const s = 1;
  const P = (x: number, y: number, z: number) => isoP(x, y, z, s);
  const els: FigEl[] = [];
  const face = (pts: Pt[], fill: string) => { els.push({ t: "poly", pts, closed: true, k: "none", fill }); els.push({ t: "poly", pts, closed: true, k: "edge" }); };
  face([P(0, 0, H0), P(L0, 0, H0), P(L0, W0, H0), P(0, W0, H0)], "#eef3f8");
  face([P(0, 0, 0), P(L0, 0, 0), P(L0, 0, H0), P(0, 0, H0)], "#bfd0e2");
  face([P(0, 0, 0), P(0, W0, 0), P(0, W0, H0), P(0, 0, H0)], "#8ea8c4");
  const n = 40, rr = d / 2;
  const ring = (f: (a: number) => [number, number, number]) => Array.from({ length: n }, (_, i) => { const p = f((i / n) * 2 * Math.PI); return P(...p); });
  let pts: Pt[];
  if (axis === "x") pts = ring((a) => [0, W0 / 2 + rr * Math.cos(a), H0 / 2 + rr * Math.sin(a)]);
  else if (axis === "y") pts = ring((a) => [L0 / 2 + rr * Math.cos(a), 0, H0 / 2 + rr * Math.sin(a)]);
  else pts = ring((a) => [L0 / 2 + rr * Math.cos(a), W0 / 2 + rr * Math.sin(a), H0]);
  els.push({ t: "poly", pts, closed: true, k: "edge", fill: "#3b4a5c" });
  const corners = [P(0, 0, 0), P(L0, 0, 0), P(0, W0, 0), P(L0, W0, H0), P(0, W0, H0), P(L0, 0, H0)];
  const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  return fig([Math.min(...xs) - 6, Math.min(...ys) - 6, Math.max(...xs) + 6, Math.max(...ys) + 6], els, 230);
}

/* ================================================================ module 1 */
const LINE_TYPES = ["Nét liền đậm", "Nét liền mảnh", "Nét đứt mảnh", "Nét gạch dài – chấm – mảnh"];
const LINE_K: LineK[] = ["thick", "thin", "hidden", "center"];

const m1: Slot[] = [
  {
    id: "kho-giay", type: "hotspot", skill: "Khổ giấy, khung bản vẽ, khung tên", about: "Bấm vào vị trí khung tên / lề vẽ sai trên tờ A4",
    make: (r) => {
      const land = r() < 0.5;
      const [PW, PH] = land ? [297, 210] : [210, 297];
      const s = 0.5;
      const els: FigEl[] = [R(0, 0, PW * s, PH * s, "thin")];
      const askName = r() < 0.5;
      // Lề 10 mm cả bốn phía. Câu hỏi lề: một lề bị vẽ sai (rộng gấp đôi hoặc hẹp một nửa).
      const sides = ["trai", "phai", "tren", "duoi"] as const;
      const wrong = askName ? null : sides[ri(r, 0, 3)];
      const wrongMm = r() < 0.5 ? 20 : 5;
      const mg = (side: (typeof sides)[number]) => (side === wrong ? wrongMm : 10) * s;
      const fx = mg("trai"), fy = mg("duoi"), fw = PW * s - fx - mg("phai"), fh = PH * s - fy - mg("tren");
      els.push(R(fx, fy, fw, fh, "thick"));
      let answer: string[];
      if (askName) {
        const kw = 70, kh = 16;
        const spots: [string, number, number][] = [["br", fx + fw - kw, fy], ["bl", fx, fy], ["tr", fx + fw - kw, fy + fh - kh], ["tl", fx, fy + fh - kh], ["bm", fx + (fw - kw) / 2, fy]];
        for (const [id, x, y] of spots) els.push({ t: "poly", pts: [[x, y], [x + kw, y], [x + kw, y + kh], [x, y + kh]], closed: true, k: "plain", fill: "#f2efe6", hit: id });
        answer = ["br"];
      } else {
        els.push(
          { t: "poly", pts: [[0, 0], [fx, fy], [fx, fy + fh], [0, PH * s]], closed: true, k: "none", fill: "#f2efe6", hit: "trai" },
          { t: "poly", pts: [[PW * s, 0], [fx + fw, fy], [fx + fw, fy + fh], [PW * s, PH * s]], closed: true, k: "none", fill: "#f2efe6", hit: "phai" },
          { t: "poly", pts: [[0, PH * s], [fx, fy + fh], [fx + fw, fy + fh], [PW * s, PH * s]], closed: true, k: "none", fill: "#f2efe6", hit: "tren" },
          { t: "poly", pts: [[0, 0], [fx, fy], [fx + fw, fy], [PW * s, 0]], closed: true, k: "none", fill: "#f2efe6", hit: "duoi" },
        );
        answer = [wrong!];
      }
      return {
        type: "hotspot", spot: fig([-4, -4, PW * s + 4, PH * s + 4], els, land ? 420 : 300), answer,
        prompt: askName
          ? `Tờ giấy A4 đặt ${land ? "nằm ngang" : "đứng"}, đã kẻ khung bản vẽ. Bấm vào ô là vị trí ĐÚNG của khung tên.`
          : `Tờ giấy A4 đặt ${land ? "nằm ngang" : "đứng"}, đã kẻ khung bản vẽ. Theo quy định, khung bản vẽ cách mép giấy 10 mm ở cả bốn phía. Có MỘT lề bị vẽ sai – bấm vào lề đó.`,
        hint: askName ? "Khung tên nằm sát một góc phía dưới của khung bản vẽ." : "So bốn khoảng trống giữa mép giấy và khung bản vẽ: ba lề bằng nhau, một lề khác hẳn.",
        explain: askName ? "Khung tên (140 × 32 mm) đặt ở góc phải phía dưới khung bản vẽ – dù giấy đặt đứng hay nằm ngang." : `Lề ${({ trai: "trái", phai: "phải", tren: "trên", duoi: "dưới" } as const)[wrong!]} đang ${wrongMm} mm (${wrongMm > 10 ? "rộng" : "hẹp"} quá). Khung bản vẽ phải cách đều mép giấy 10 mm ở cả bốn lề.`,
      };
    },
  },
  {
    id: "khung-so", type: "number", skill: "Kích thước khung bản vẽ", about: "Tính chiều rộng / chiều cao khung bản vẽ trên A4",
    make: (r) => {
      const land = r() < 0.5, askW = r() < 0.5;
      const [PW, PH] = land ? [297, 210] : [210, 297];
      const ans = askW ? PW - 20 : PH - 20;
      return {
        type: "number", answer: ans, unit: "mm",
        prompt: `Giấy A4 (210 × 297 mm) đặt ${land ? "NẰM NGANG" : "ĐỨNG"}. Khung bản vẽ cách mép giấy 10 mm ở cả bốn lề. Khung bản vẽ ${askW ? "RỘNG (theo chiều ngang)" : "CAO (theo chiều đứng)"} bao nhiêu mm?`,
        hint: askW ? "Chiều ngang tờ giấy trừ lề trái và lề phải." : "Chiều đứng tờ giấy trừ lề trên và lề dưới.",
        explain: askW ? `${PW} − 10 − 10 = ${ans} mm.` : `${PH} − 10 − 10 = ${ans} mm.`,
      };
    },
  },
  {
    id: "tim-net", type: "hotspot", skill: "Nhận biết loại nét", about: "Bấm vào tất cả các nét thuộc một loại nét",
    make: (r) => {
      const W = pick(r, [70, 80, 90]), H = pick(r, [40, 50]), hole = pick(r, [20, 24]);
      const { figure, types } = plateDrawing(W, H, hole, r() < 0.5);
      const ti = ri(r, 0, 3);
      const answer = Object.keys(types).filter((id) => types[id] === LINE_K[ti]);
      return {
        type: "hotspot", multi: true, spot: figure, answer,
        prompt: `Bấm vào TẤT CẢ các ${LINE_TYPES[ti].toUpperCase()} trên bản vẽ (bấm lại để bỏ chọn).`,
        hint: ["Nét liền đậm vẽ những gì nhìn thấy: đường bao ngoài và cả lỗ.", "Nét liền mảnh dùng khi ghi kích thước: có cả đường gióng.", "Nét đứt là cạnh bị che – chỉ có ở hình nhìn từ bên cạnh.", "Đường trục đi qua tâm lỗ – có ở cả hai hình."][ti],
        explain: [
          "Nét liền đậm: đường bao ngoài, đường bao của lỗ (hình bên trái) và đường bao hình bên phải.",
          "Nét liền mảnh: đường kích thước và 2 đường gióng.",
          "Nét đứt mảnh: 2 cạnh khuất của lỗ trên hình bên phải.",
          "Nét gạch dài – chấm – mảnh: 2 đường trục của lỗ (hình trái) và đường trục trên hình phải.",
        ][ti],
      };
    },
  },
  {
    id: "cong-dung", type: "place", skill: "Công dụng của nét vẽ", about: "Xếp loại nét cho từng công dụng",
    make: (r) => {
      const bank: [string, number][] = [
        ["Đường bao thấy", 0], ["Cạnh thấy", 0], ["Đường kích thước", 1], ["Đường gióng", 1],
        ["Cạnh khuất", 2], ["Đường bao khuất", 2], ["Đường tâm", 3], ["Đường trục đối xứng", 3],
      ];
      let picks = sample(r, bank, 4);
      while (new Set(picks.map((p) => p[1])).size < 3) picks = sample(r, bank, 4);
      const chips: Opt[] = LINE_TYPES.map((t) => ({ text: t }));
      return {
        type: "place", reuse: true, targets: picks.map((p) => ({ text: p[0] })), chips, answer: picks.map((p) => p[1]),
        prompt: "Bấm một loại nét rồi bấm vào ô công dụng phù hợp. Một loại nét có thể dùng cho nhiều ô.",
        hint: "Thấy → liền đậm · ghi kích thước → liền mảnh · bị che → đứt · tâm, trục → gạch chấm.",
        explain: picks.map((p) => `${p[0]}: ${LINE_TYPES[p[1]].toLowerCase()}`).join(" · ") + ".",
      };
    },
  },
  {
    id: "ghi-kt", type: "tf", skill: "Quy định ghi kích thước", about: "Đúng / sai nhanh về ghi kích thước, tỉ lệ",
    make: (r) => {
      const bank = [
        { s: "Con số kích thước là kích thước thật của vật, không phụ thuộc tỉ lệ bản vẽ.", ok: true },
        { s: "Kích thước trên bản vẽ phải ghi kèm đơn vị “mm”.", ok: false },
        { s: "Đường kích thước vẽ bằng nét liền mảnh.", ok: true },
        { s: "Đường kích thước vẽ bằng nét liền đậm.", ok: false },
        { s: "Đường gióng kẻ vượt quá đường kích thước khoảng 2 – 4 mm.", ok: true },
        { s: "Chữ số kích thước đứng ghi ở bên phải đường kích thước.", ok: false },
        { s: "Kích thước đường kính hình tròn ghi kí hiệu Ø trước con số.", ok: true },
        { s: "Đường trục, đường tâm kẻ vượt ra ngoài đường bao 3 – 5 mm.", ok: true },
        { s: "Tỉ lệ 1:2 là tỉ lệ phóng to.", ok: false },
        { s: "Tỉ lệ 2:1 là tỉ lệ phóng to.", ok: true },
        { s: "Nét đứt mảnh dùng để vẽ đường tâm.", ok: false },
      ];
      let st = sample(r, bank, 4);
      while (st.every((x) => x.ok) || st.every((x) => !x.ok)) st = sample(r, bank, 4);
      return {
        type: "tf", statements: st,
        prompt: "Mỗi nhận định sau ĐÚNG hay SAI?",
        hint: "Có cả nhận định đúng và sai. Đọc kĩ từng chữ: “đậm” hay “mảnh”, “trái” hay “phải”, “phóng to” hay “thu nhỏ”.",
        explain: st.map((x) => `${x.ok ? "Đ" : "S"} – ${x.s}`).join(" "),
      };
    },
  },
  {
    id: "ti-le", type: "ruler", skill: "Tỉ lệ bản vẽ", about: "Kéo thước vẽ đoạn thẳng theo tỉ lệ",
    make: (r) => {
      const sc = pick(r, ["1:2", "2:1", "1:5", "1:1"] as const);
      const len = sc === "1:2" ? pick(r, [80, 100, 120, 140, 160, 180]) : sc === "2:1" ? pick(r, [20, 25, 30, 35, 40, 45]) : sc === "1:5" ? pick(r, [200, 250, 300, 400, 450]) : pick(r, [45, 55, 65, 75, 85]);
      const ans = sc === "1:2" ? len / 2 : sc === "2:1" ? len * 2 : sc === "1:5" ? len / 5 : len;
      return {
        type: "ruler", max: 120, answer: ans, tol: 1,
        caption: `Đoạn dài ${len} mm, tỉ lệ ${sc}`,
        prompt: `Một cạnh của chi tiết dài ${len} mm. Vẽ theo tỉ lệ ${sc}: kéo đầu thước (hoặc bấm − / +) để đoạn vẽ trên giấy dài đúng.`,
        hint: sc === "2:1" ? "2:1 là phóng to: bản vẽ lớn gấp đôi vật thật." : sc === "1:1" ? "1:1 là tỉ lệ nguyên hình." : `Tỉ lệ ${sc} là thu nhỏ: chia kích thước thật cho ${sc.slice(2)}.`,
        explain: `Tỉ lệ ${sc} → ${len} ${sc === "2:1" ? "× 2" : sc === "1:1" ? "× 1" : ": " + sc.slice(2)} = ${ans} mm trên giấy. Con số ghi kích thước vẫn là ${len}.`,
      };
    },
  },
  {
    id: "sai-net", type: "hotspot", skill: "Phát hiện nét vẽ sai", about: "Bấm vào nét vẽ sai loại nét",
    make: (r) => {
      const W = pick(r, [70, 80, 90]), H = pick(r, [40, 50]), hole = pick(r, [20, 24]);
      const errs: { id: string; k: LineK; why: string }[] = [
        { id: "truc-ngang", k: "thick", why: "đường trục phải là nét gạch dài – chấm – mảnh" },
        { id: "truc-dung", k: "thin", why: "đường trục phải là nét gạch dài – chấm – mảnh" },
        { id: "khuat-tren", k: "thick", why: "cạnh khuất phải là nét đứt mảnh" },
        { id: "khuat-duoi", k: "thick", why: "cạnh khuất phải là nét đứt mảnh" },
        { id: "duong-kt", k: "thick", why: "đường kích thước phải là nét liền mảnh" },
        { id: "lo", k: "hidden", why: "lỗ nhìn thấy được nên phải là nét liền đậm" },
        { id: "truc-canh", k: "hidden", why: "đường trục phải là nét gạch dài – chấm – mảnh" },
      ];
      const e = pick(r, errs);
      const { figure } = plateDrawing(W, H, hole, r() < 0.5, e);
      return {
        type: "hotspot", spot: figure, answer: [e.id],
        prompt: "Bản vẽ này có MỘT nét vẽ SAI loại nét. Bấm vào nét đó.",
        hint: "Kiểm tra lần lượt: đường bao, lỗ, cạnh khuất, đường trục, đường kích thước – mỗi loại phải đúng nét của nó.",
        explain: `Nét sai: ${e.why}.`,
      };
    },
  },
  {
    id: "do-kt", type: "fill", skill: "Đọc kích thước theo ô lưới", about: "Đếm ô lưới, điền kích thước lên hình",
    make: (r) => {
      const cell = pick(r, [5, 10]);
      const w = ri(r, 10, 15), h = ri(r, 6, 9), hole = ri(r, 2, 4);
      const hx = ri(r, 2, w - hole - 2), hy = ri(r, 2, h - hole - 2);
      const G = 8;
      const els: FigEl[] = [];
      for (let x = 0; x <= w + 2; x++) els.push(L([x * G, 0], [x * G, (h + 2) * G], "grid"));
      for (let y = 0; y <= h + 2; y++) els.push(L([0, y * G], [(w + 2) * G, y * G], "grid"));
      els.push(R(G, G, w * G, h * G, "thick"), R((1 + hx) * G, (1 + hy) * G, hole * G, hole * G, "thick"));
      els.push(T((1 + w / 2) * G, (h + 1.3) * G + 2, "a", 7, { bold: true, color: "#c42d21" }));
      els.push(T(G * 0.5 - 2, (1 + h / 2) * G, "b", 7, { bold: true, color: "#c42d21" }));
      els.push(T((1 + hx + hole / 2) * G, (1 + hy + hole / 2) * G - 2, "c", 7, { bold: true, color: "#c42d21" }));
      return {
        type: "fill", sheet: fig([-2, -2, (w + 2) * G + 2, (h + 2) * G + 2], els, 440),
        blanks: [
          { label: "a – chiều dài", answer: w * cell, unit: "mm" },
          { label: "b – chiều cao", answer: h * cell, unit: "mm" },
          { label: "c – cạnh lỗ vuông", answer: hole * cell, unit: "mm" },
        ],
        prompt: `Tấm phẳng có lỗ vuông vẽ trên lưới, mỗi ô = ${cell} mm. Điền các kích thước a, b, c (mm).`,
        hint: `Đếm số ô rồi nhân với ${cell}.`,
        explain: `a = ${w} ô × ${cell} = ${w * cell}; b = ${h} ô × ${cell} = ${h * cell}; c = ${hole} ô × ${cell} = ${hole * cell}.`,
      };
    },
  },
  {
    id: "ve-tam", type: "grid", skill: "Vẽ đúng loại nét", about: "Vẽ tấm có lỗ vuông với 2 đường trục trên lưới",
    make: (r) => {
      const W = pick(r, [12, 14, 16]), H = pick(r, [8, 10]), s = pick(r, [2, 4]);
      const x0 = 2, y0 = 2, x1 = x0 + W, y1 = y0 + H, cx = x0 + W / 2, cy = y0 + H / 2, h = s / 2;
      const expect: GridSeg[] = [
        { k: "thick", a: [x0, y0], b: [x1, y0] }, { k: "thick", a: [x1, y0], b: [x1, y1] }, { k: "thick", a: [x1, y1], b: [x0, y1] }, { k: "thick", a: [x0, y1], b: [x0, y0] },
        { k: "thick", a: [cx - h, cy - h], b: [cx + h, cy - h] }, { k: "thick", a: [cx + h, cy - h], b: [cx + h, cy + h] }, { k: "thick", a: [cx + h, cy + h], b: [cx - h, cy + h] }, { k: "thick", a: [cx - h, cy + h], b: [cx - h, cy - h] },
        { k: "center", a: [x0, cy], b: [x1, cy] }, { k: "center", a: [x0 - 1, cy], b: [x0, cy], opt: true }, { k: "center", a: [x1, cy], b: [x1 + 1, cy], opt: true },
        { k: "center", a: [cx, y0], b: [cx, y1] }, { k: "center", a: [cx, y0 - 1], b: [cx, y0], opt: true }, { k: "center", a: [cx, y1], b: [cx, y1 + 1], opt: true },
      ];
      const mm = (n: number) => n * 5;
      return {
        type: "grid", cols: W + 4, rows: H + 4, cellLabel: "1 ô = 5 mm", tools: ["thick", "thin", "hidden", "center"], expect, free: true,
        fig: fig([-14, -16, mm(W) + 14, mm(H) + 8], [R(0, 0, mm(W), mm(H), "plain"), R(mm(W) / 2 - mm(s) / 2, mm(H) / 2 - mm(s) / 2, mm(s), mm(s), "plain"), dimH(0, mm(W), 0, -9, String(mm(W))), dimV(0, mm(H), 0, -9, String(mm(H))), dimH(mm(W) / 2 - mm(s) / 2, mm(W) / 2 + mm(s) / 2, mm(H) / 2 + mm(s) / 2, 4, String(mm(s)))], 300),
        prompt: `Hình phác bên trên chưa đúng loại nét. Vẽ lại TẤM ${mm(W)} × ${mm(H)} có LỖ VUÔNG ${mm(s)} × ${mm(s)} ở chính giữa trên lưới (1 ô = 5 mm), chọn đúng loại nét và vẽ 2 đường trục (vượt ra ngoài 1 ô). Vẽ ở chỗ nào trên lưới cũng được.`,
        hint: `Bao ngoài ${W} × ${H} ô, lỗ ${s} × ${s} ô ở giữa: nét liền đậm. Hai đường trục qua tâm: nét gạch dài – chấm – mảnh.`,
        explain: "Đường bao và lỗ vuông: nét liền đậm. Hai đường trục ngang, đứng qua tâm: nét gạch dài – chấm – mảnh, vượt ra ngoài 3 – 5 mm (1 ô).",
      };
    },
  },
];

/* ================================================================ module 2 */
const VIEWS: ViewKey[] = ["front", "top", "side"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function viewOptions(r: Rng, v: Vox, ask: ViewKey, opts: Parameters<typeof viewFigure>[3] = {}): { options: Opt[]; answer: number } {
  const correct = viewOf(v, ask);
  const seen = new Set([viewSig(correct)]);
  const out: Opt[] = [{ fig: viewFig(v, ask, opts) }];
  const cands: Figure[] = [];
  for (const k of VIEWS) if (k !== ask) { const s = viewSig(viewOf(v, k)); if (!seen.has(s)) { seen.add(s); cands.push(viewFig(v, k, opts)); } }
  const mv = viewOf(mirrorX(v), ask);
  if (!seen.has(viewSig(mv)) && (hasHidden(correct) || !hasHidden(mv))) { seen.add(viewSig(mv)); cands.push(viewFig(mirrorX(v), ask, opts)); }
  for (let t = 0; t < 30 && cands.length < 3; t++) {
    const m = mutate(r, v);
    if (!m) continue;
    const mv2 = viewOf(m, ask);
    if (hasHidden(mv2) && !hasHidden(correct)) continue;
    const s = viewSig(mv2);
    if (!seen.has(s)) { seen.add(s); cands.push(viewFig(m, ask, opts)); }
  }
  out.push(...cands.slice(0, 3).map((f) => ({ fig: f })));
  return mixChoice(r, out);
}

function arrowsOn(v: Vox): { els: FigEl[]; ids: Record<string, string> } {
  const s = VS, cx = v.nx / 2, cy = v.ny / 2, cz = v.nz / 2;
  const P = (x: number, y: number, z: number) => isoP(x, y, z, s);
  const A = (from: [number, number, number], to: [number, number, number], label: string, id: string): FigEl => ({ t: "arrow", a: P(...from), b: P(...to), s: label, hit: id });
  const labels = ["A", "B", "C", "D"];
  const defs: [ViewKey | "right", [number, number, number], [number, number, number]][] = [
    ["front", [cx, -2.2, cz], [cx, -0.4, cz]],
    ["top", [cx, cy, v.nz + 2.2], [cx, cy, v.nz + 0.4]],
    ["side", [-2.2, cy, cz], [-0.4, cy, cz]],
    ["right", [v.nx + 2.2, cy, cz], [v.nx + 0.4, cy, cz]],
  ];
  const ids: Record<string, string> = {};
  const els = defs.map(([k, f, t], i) => { ids[k] = labels[i]; return A(f, t, labels[i], labels[i]); });
  return { els, ids };
}

const m2: Slot[] = [
  {
    id: "huong", type: "place", skill: "Hướng chiếu và kích thước", about: "Xếp hướng chiếu / kích thước cho 3 hình chiếu",
    make: (r) => {
      const dims = r() < 0.5;
      const targets = VIEWS.map((k) => ({ text: cap(VIEW_NAME[k]) }));
      return dims
        ? {
          type: "place", ...mixPlace(r, targets, [{ text: "Chiều dài và chiều cao" }, { text: "Chiều dài và chiều rộng" }, { text: "Chiều rộng và chiều cao" }]),
          prompt: "Mỗi hình chiếu thể hiện hai kích thước nào của vật? Bấm thẻ rồi bấm vào ô.",
          hint: "Nhìn từ trước tới thì không thấy chiều sâu (chiều rộng) của vật.",
          explain: "Đứng: dài × cao · Bằng: dài × rộng · Cạnh: rộng × cao.",
        }
        : {
          type: "place", ...mixPlace(r, targets, [{ text: "Từ trước tới" }, { text: "Từ trên xuống" }, { text: "Từ trái sang" }], [{ text: "Từ phải sang" }]),
          prompt: "Mỗi hình chiếu có hướng chiếu nào? Bấm thẻ rồi bấm vào ô (có 1 thẻ thừa).",
          hint: "Hình chiếu cạnh đặt bên PHẢI hình chiếu đứng, nhưng hướng chiếu thì ngược lại.",
          explain: "Đứng: từ trước tới · Bằng: từ trên xuống · Cạnh: từ trái sang.",
        };
    },
  },
  {
    id: "mui-ten", type: "hotspot", skill: "Hướng chiếu trên hình 3D", about: "Bấm mũi tên chỉ hướng chiếu của một hình chiếu",
    make: (r) => {
      const v = randomPlainObject(r);
      const { els, ids } = arrowsOn(v);
      const ask = pick(r, VIEWS);
      const base = isoOf(v, 400, els);
      const pad = VS * 2.6;
      base.box = [base.box[0] - pad, base.box[1] - pad, base.box[2] + pad, base.box[3] + pad];
      return {
        type: "hotspot", spot: base, answer: [ids[ask]],
        prompt: `Mũi tên nào chỉ hướng chiếu để được ${VIEW_NAME[ask].toUpperCase()}? Bấm vào mũi tên đó.`,
        hint: "Hình chiếu đứng: từ trước tới · bằng: từ trên xuống · cạnh: từ trái sang.",
        explain: `${cap(VIEW_NAME[ask])} có hướng chiếu ${VIEW_DIR[ask]} → mũi tên ${ids[ask]}.`,
      };
    },
  },
  {
    id: "bo-tri", type: "place", skill: "Vị trí các hình chiếu", about: "Đặt 3 hình chiếu vào đúng vị trí trên bản vẽ",
    make: (r) => {
      const v = randomPlainObject(r);
      // ô: 0 = trên trái (đứng), 1 = trên phải (cạnh), 2 = dưới trái (bằng)
      const order: ViewKey[] = ["front", "side", "top"];
      return {
        type: "place", board: "views", fig: isoOf(v, 200),
        ...mixPlace(r, order.map((k) => ({ text: cap(VIEW_NAME[k]) })), order.map((k) => ({ fig: viewFig(v, k) }))),
        prompt: "Vật thể ở góc dưới bên phải. Bấm từng hình chiếu rồi bấm vào ô đúng vị trí của nó trên bản vẽ.",
        hint: "Mỗi ô có ghi tên. Hình chiếu bằng ở dưới hình chiếu đứng, hình chiếu cạnh ở bên phải. Xác định hướng nhìn trước rồi so hình.",
        explain: "Đứng (nhìn từ trước) ở trên bên trái · bằng (nhìn từ trên) ở dưới · cạnh (nhìn từ trái) ở bên phải hình chiếu đứng.",
      };
    },
  },
  {
    id: "chon-hc", type: "choice", skill: "Nhận ra hình chiếu", about: "Chọn hình chiếu đúng của vật thể (vật thể ngẫu nhiên)",
    make: (r) => {
      const v = randomPlainObject(r);
      const ask = pick(r, VIEWS);
      return {
        type: "choice", fig: isoOf(v, 230), ...viewOptions(r, v, ask),
        prompt: `Hình nào là ${VIEW_NAME[ask].toUpperCase()} của vật thể?`,
        hint: `${cap(VIEW_NAME[ask])} nhìn ${VIEW_DIR[ask]}. Đếm số khối theo từng chiều và tìm chỗ bậc.`,
        explain: `${cap(VIEW_NAME[ask])}: tưởng tượng đứng nhìn ${VIEW_DIR[ask]}, mỗi chỗ vật thể đổi độ cao/độ sâu là một nét liền đậm.`,
      };
    },
  },
  {
    id: "chon-vat", type: "choice", skill: "Đọc ba hình chiếu", about: "Từ 3 hình chiếu chọn đúng vật thể",
    make: (r) => {
      const v = randomPlainObject(r);
      const seen = new Set([voxSig(v)]);
      const opts: Opt[] = [{ fig: isoOf(v, 190) }];
      const m0 = mirrorX(v);
      if (!seen.has(voxSig(m0))) { seen.add(voxSig(m0)); opts.push({ fig: isoOf(m0, 190) }); }
      for (let t = 0; t < 60 && opts.length < 4; t++) {
        const m = mutate(r, v);
        if (!m || seen.has(voxSig(m))) continue;
        seen.add(voxSig(m));
        opts.push({ fig: isoOf(m, 190) });
      }
      return {
        type: "choice", fig: threeViews(v), ...mixChoice(r, opts),
        prompt: "Đây là 3 hình chiếu của một vật thể (đứng ở trên trái, bằng ở dưới, cạnh ở bên phải). Vật thể nào đúng?",
        hint: "Đối chiếu lần lượt từng hình chiếu: chỗ cao, chỗ thấp nằm ở bên nào, phía trước hay phía sau?",
        explain: "Hình chiếu đứng cho biết chỗ cao thấp theo chiều dài, hình chiếu bằng cho biết phía trước/sau, hình chiếu cạnh kiểm tra lại chiều rộng và chiều cao.",
      };
    },
  },
  {
    id: "doc-kt", type: "fill", skill: "Kích thước trên từng hình chiếu", about: "Điền 2 kích thước thể hiện trên một hình chiếu",
    make: (r) => {
      const v = randomPlainObject(r);
      const u = pick(r, [10, 15, 20]);
      const ask = pick(r, VIEWS);
      const dl = v.nx * u, dr = v.ny * u, dc = v.nz * u;
      const blanks = ask === "front"
        ? [{ label: "chiều ngang (dài)", answer: dl }, { label: "chiều đứng (cao)", answer: dc }]
        : ask === "top" ? [{ label: "chiều ngang (dài)", answer: dl }, { label: "chiều đứng (rộng)", answer: dr }]
          : [{ label: "chiều ngang (rộng)", answer: dr }, { label: "chiều đứng (cao)", answer: dc }];
      return {
        type: "fill", fig: isoOf(v, 230), blanks: blanks.map((b) => ({ ...b, unit: "mm" })),
        prompt: `Vật thể ghép từ các khối lập phương nhỏ cạnh ${u} mm. Hình bao ngoài của ${VIEW_NAME[ask].toUpperCase()} có kích thước bao nhiêu?`,
        hint: `${cap(VIEW_NAME[ask])} nhìn ${VIEW_DIR[ask]} – nó thể hiện ${ask === "front" ? "dài và cao" : ask === "top" ? "dài và rộng" : "rộng và cao"}. Đếm số khối rồi nhân ${u}.`,
        explain: `Vật dài ${v.nx} khối = ${dl}, rộng ${v.ny} khối = ${dr}, cao ${v.nz} khối = ${dc} mm. ${cap(VIEW_NAME[ask])}: ${blanks.map((b) => b.answer).join(" × ")}.`,
      };
    },
  },
  {
    id: "goi-do", type: "choice", skill: "Hình chiếu của gối đỡ", about: "Chọn hình chiếu bằng / đứng đúng của gối đỡ (vật thể KTTX2)",
    make: (r) => {
      const top = r() < 0.5;
      const G = (extra: FigEl[], box: [number, number, number, number] = [-8, -8, 88, 78]) => fig(box, extra, 150);
      const opts: Opt[] = top
        ? [
          { fig: G([R(0, 0, 80, 70), C(40, 35, 30), ...cross(40, 35, 30)]) },
          { fig: G([R(0, 0, 80, 70), R(10, 15, 60, 40)]) },
          { fig: G([C(40, 35, 30), ...cross(40, 35, 30)]) },
          { fig: G([R(0, 0, 80, 70), C(40, 35, 30)]) },
        ]
        : [
          { fig: G([R(0, 0, 80, 30), R(10, 30, 60, 40), axV(40, 30, 70)], [-8, -8, 88, 78]) },
          { fig: G([R(0, 0, 80, 30), C(40, 50, 20), ...cross(40, 50, 20)], [-8, -8, 88, 78]) },
          { fig: G([R(0, 0, 80, 30), R(10, 30, 60, 40)], [-8, -8, 88, 78]) },
          { fig: G([R(0, 0, 80, 70), R(10, 0, 60, 70, "hidden"), axV(40, 0, 70)], [-8, -8, 88, 78]) },
        ];
      return {
        type: "choice", img: { src: "/cong-nghe-8/k2b-iso.png", alt: "Gối đỡ: đế 80 × 70 × 30, khối trụ Ø60 cao 40", maxW: 380 }, ...mixChoice(r, opts),
        prompt: `Hình nào là HÌNH CHIẾU ${top ? "BẰNG" : "ĐỨNG"} đúng của gối đỡ?`,
        hint: top ? "Từ trên nhìn xuống, khối trụ thành hình gì? Đừng quên đường tâm." : "Nhìn từ trước, khối trụ đứng thành hình gì? Trụ tròn thì có thêm đường nào?",
        explain: top
          ? "Nhìn từ trên: đế là hình chữ nhật 80 × 70, khối trụ là hình tròn Ø60 có 2 đường tâm vuông góc."
          : "Nhìn từ trước: đế là hình chữ nhật 80 × 30, khối trụ là hình chữ nhật 60 × 40 ở giữa, có đường trục (gạch chấm).",
      };
    },
  },
  {
    id: "goi-so", type: "number", skill: "Đọc kích thước gối đỡ", about: "Đọc một kích thước của gối đỡ trên hình chiếu",
    make: (r) => {
      const qs: [string, number, string, string][] = [
        ["Trên hình chiếu đứng, gối đỡ cao tất cả bao nhiêu mm?", 70, "Cộng chiều cao đế với chiều cao khối trụ.", "30 + 40 = 70 mm."],
        ["Trên hình chiếu cạnh, phần đế rộng bao nhiêu mm (theo chiều ngang của hình chiếu cạnh)?", 70, "Hình chiếu cạnh thể hiện chiều rộng và chiều cao.", "Hình chiếu cạnh thể hiện chiều rộng: đế rộng 70 mm."],
        ["Trên hình chiếu bằng, đường tròn có đường kính bao nhiêu mm?", 60, "Nhìn từ trên, khối trụ là hình tròn.", "Đường tròn Ø60 – chính là đường kính khối trụ."],
        ["Trên hình chiếu bằng, hình chữ nhật bao ngoài dài bao nhiêu mm (chiều ngang)?", 80, "Hình chiếu bằng thể hiện chiều dài và chiều rộng.", "Chiều dài đế 80 mm."],
        ["Trên hình chiếu cạnh, phần khối trụ cao bao nhiêu mm?", 40, "Chỉ tính phần trụ, không tính đế.", "Khối trụ cao 40 mm."],
      ];
      const [prompt, answer, hint, explain] = pick(r, qs);
      return { type: "number", img: { src: "/cong-nghe-8/k2b-iso.png", alt: "Gối đỡ có kích thước", maxW: 380 }, answer, unit: "mm", prompt, hint, explain };
    },
  },
  {
    id: "ve-hc", type: "grid", skill: "Vẽ hình chiếu", about: "Vẽ một hình chiếu của vật thể ghép khối",
    make: (r) => {
      const v = randomPlainObject(r);
      const ask = pick(r, VIEWS);
      const vw = viewOf(v, ask);
      const expect: GridSeg[] = vw.segs.map((s) => ({ k: s.k as GridStyle, a: [s.a[0] + 2, s.a[1] + 2], b: [s.b[0] + 2, s.b[1] + 2] }));
      return {
        type: "grid", cols: vw.w + 5, rows: vw.h + 4, cellLabel: "1 ô = 1 cạnh khối lập phương nhỏ", tools: ["thick", "thin", "hidden", "center"], expect, free: true,
        fig: isoOf(v, 230),
        prompt: `Vẽ ${VIEW_NAME[ask].toUpperCase()} của vật thể (nhìn ${VIEW_DIR[ask]}). Mỗi ô lưới = 1 cạnh khối nhỏ. Vẽ ở đâu trên lưới cũng được.`,
        hint: `Hình bao ngoài ${vw.w} × ${vw.h} ô. Mỗi chỗ vật thể đổi độ cao/độ sâu theo hướng nhìn là một nét liền đậm bên trong.`,
        explain: "Đường bao ngoài và các cạnh thấy bên trong đều là nét liền đậm. Đáp án hiện màu xanh trên lưới.",
      };
    },
  },
];

/* ================================================================ module 3 */
function hiddenObjectWithView(r: Rng) {
  const v = randomHiddenObject(r);
  const withH = VIEWS.filter((k) => hasHidden(viewOf(v, k)));
  return { v, ask: pick(r, withH) };
}

const m3: Slot[] = [
  {
    id: "quy-tac", type: "tf", skill: "Quy tắc vẽ cạnh khuất", about: "Đúng / sai nhanh về nét khuất, lỗ tròn",
    make: (r) => {
      const bank = [
        { s: "Cạnh khuất vẽ bằng nét đứt mảnh.", ok: true },
        { s: "Cạnh khuất không cần vẽ trên hình chiếu.", ok: false },
        { s: "Khi nét khuất trùng với nét thấy thì vẽ nét thấy (liền đậm).", ok: true },
        { s: "Lỗ tròn nhìn thẳng vào miệng lỗ hiện ra là đường tròn nét liền đậm.", ok: true },
        { s: "Lỗ tròn bị che vẽ bằng 2 nét đứt và có đường trục ở giữa.", ok: true },
        { s: "Đường tâm của lỗ tròn vẽ bằng nét đứt mảnh.", ok: false },
        { s: "Lỗ khoan suốt từ trái sang phải thì trên hình chiếu cạnh lỗ là 2 nét đứt.", ok: false },
        { s: "Rãnh ở mặt đáy của vật nhìn từ trên xuống sẽ là nét đứt.", ok: true },
        { s: "Nét đứt mảnh được vẽ đậm hơn nét liền đậm cho dễ thấy.", ok: false },
      ];
      let st = sample(r, bank, 4);
      while (st.every((x) => x.ok) || st.every((x) => !x.ok)) st = sample(r, bank, 4);
      return {
        type: "tf", statements: st, prompt: "Mỗi nhận định sau ĐÚNG hay SAI?",
        hint: "Cạnh bị che vẫn phải vẽ, nhưng bằng nét đứt. Đường tâm luôn là nét gạch chấm.",
        explain: st.map((x) => `${x.ok ? "Đ" : "S"} – ${x.s}`).join(" "),
      };
    },
  },
  {
    id: "chon-khuat", type: "choice", skill: "Nhận ra hình chiếu có cạnh khuất", about: "Chọn hình chiếu đúng (có nét đứt) của vật thể",
    make: (r) => {
      const { v, ask } = hiddenObjectWithView(r);
      const vw = viewOf(v, ask);
      const opts: Opt[] = [
        { fig: viewFigure(vw, VS, (vw.w * VS + VS) * 1.7) },
        { fig: viewFigure(vw, VS, (vw.w * VS + VS) * 1.7, { solidHidden: true }) },
        { fig: viewFigure(vw, VS, (vw.w * VS + VS) * 1.7, { dropHidden: true }) },
      ];
      for (const o of [...VIEWS.filter((k) => k !== ask).map((k) => viewOf(v, k)), viewOf(mirrorX(v), ask)]) opts.push({ fig: viewFigure(o, VS, (o.w * VS + VS) * 1.7) });
      const seen = new Set<string>();
      const uniq = opts.filter((o) => { const k = JSON.stringify(o.fig!.els); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
      opts.splice(0, opts.length, ...uniq);
      return {
        type: "choice", fig: isoOf(v, 230), ...mixChoice(r, opts),
        prompt: `Hình nào là ${VIEW_NAME[ask].toUpperCase()} ĐÚNG của vật thể (kể cả cạnh khuất)?`,
        hint: `Nhìn ${VIEW_DIR[ask]}: phần lỗ / rãnh / bậc nào bị che? Phần bị che phải vẽ, nhưng bằng nét gì?`,
        explain: "Hình đúng có đủ đường bao (liền đậm) và các cạnh bị che vẽ bằng nét đứt. Bỏ mất nét khuất hoặc vẽ chúng bằng nét liền đều sai.",
      };
    },
  },
  {
    id: "bam-khuat", type: "hotspot", skill: "Xác định cạnh khuất", about: "Bấm vào các nét phải vẽ bằng nét đứt",
    make: (r) => {
      const { v, ask } = hiddenObjectWithView(r);
      const vw = viewOf(v, ask);
      const els: FigEl[] = vw.segs.map((s, i) => L([s.a[0] * VS, s.a[1] * VS], [s.b[0] * VS, s.b[1] * VS], "plain", `n${i}`));
      const answer = vw.segs.flatMap((s, i) => (s.k === "hidden" ? [`n${i}`] : []));
      return {
        type: "hotspot", multi: true, fig: isoOf(v, 220),
        spot: fig([-VS * 0.6, -VS * 0.6, vw.w * VS + VS * 0.6, vw.h * VS + VS * 0.6], els, (vw.w * VS + VS) * 2.6),
        answer,
        prompt: `Hình bên dưới là ${VIEW_NAME[ask]} của vật thể, nhưng chưa phân biệt loại nét. Bấm vào TẤT CẢ các nét phải vẽ bằng NÉT ĐỨT.`,
        hint: `Nhìn ${VIEW_DIR[ask]}: cạnh nào nằm phía sau, bị phần vật thể phía trước che mất?`,
        explain: `Có ${answer.length} đoạn là cạnh khuất (nét đứt). Các đoạn còn lại là cạnh thấy (nét liền đậm).`,
      };
    },
  },
  {
    id: "o-dau", type: "multi", skill: "Hình chiếu nào có nét đứt", about: "Chọn các hình chiếu có nét đứt",
    make: (r) => {
      const v = randomHiddenObject(r);
      return {
        type: "multi", fig: isoOf(v, 230),
        ...mixMulti(r, VIEWS.map((k) => ({ o: { text: cap(VIEW_NAME[k]) + ` (nhìn ${VIEW_DIR[k]})` }, ok: hasHidden(viewOf(v, k)) }))),
        prompt: "Trên những hình chiếu nào của vật thể này có nét đứt (cạnh khuất)? Chọn tất cả.",
        hint: "Xét từng hướng nhìn: có lỗ, rãnh hay bậc nào bị che khuất không?",
        explain: `Có nét đứt ở: ${VIEWS.filter((k) => hasHidden(viewOf(v, k))).map((k) => VIEW_NAME[k]).join(", ")}.`,
      };
    },
  },
  {
    id: "lo-tron", type: "choice", skill: "Hình chiếu của lỗ tròn", about: "Lỗ tròn hiện ra là đường tròn trên hình chiếu nào",
    make: (r) => {
      const axis = pick(r, ["x", "y", "z"] as const);
      const L0 = pick(r, [60, 70, 80]), W0 = pick(r, [40, 50]), H0 = pick(r, [40, 50]);
      const d = 20;
      const dirText = axis === "x" ? "từ trái sang phải" : axis === "y" ? "từ trước ra sau" : "từ trên xuống dưới";
      const view: ViewKey = axis === "x" ? "side" : axis === "y" ? "front" : "top";
      const opts: Opt[] = [{ text: cap(VIEW_NAME[view]) }, ...VIEWS.filter((k) => k !== view).map((k) => ({ text: cap(VIEW_NAME[k]) })), { text: "Cả ba hình chiếu" }];
      return {
        type: "choice", fig: blockWithHoleIso(L0, W0, H0, d, axis), ...mixChoice(r, opts),
        prompt: `Khối hộp có lỗ tròn Ø${d} khoan suốt ${dirText}. Trên hình chiếu nào lỗ hiện ra là một ĐƯỜNG TRÒN?`,
        hint: "Đường tròn hiện ra khi nhìn thẳng vào miệng lỗ. Miệng lỗ nằm ở mặt nào?",
        explain: `Miệng lỗ ở mặt ${axis === "x" ? "bên trái" : axis === "y" ? "trước" : "trên"} → nhìn ${VIEW_DIR[view]} (${VIEW_NAME[view]}) thấy đường tròn. Hai hình chiếu còn lại lỗ là 2 nét đứt và đường trục.`,
      };
    },
  },
  {
    id: "vi-tri-lo", type: "number", skill: "Vị trí nét đứt của lỗ", about: "Tính khoảng cách nét đứt của lỗ tới đáy",
    make: (r) => {
      const H0 = pick(r, [50, 60, 70]), d = pick(r, [20, 30]);
      const c = pick(r, Array.from({ length: 20 }, (_, i) => 5 * i).filter((x) => x - d / 2 >= 10 && x + d / 2 <= H0 - 10));
      const upper = r() < 0.5;
      const ans = upper ? c + d / 2 : c - d / 2;
      return {
        type: "number", answer: ans, unit: "mm",
        fig: fig([-14, -6, 94, H0 + 6], [R(0, 0, 80, H0, "thick"), L([0, c + d / 2], [80, c + d / 2], "hidden"), L([0, c - d / 2], [80, c - d / 2], "hidden"), axH(c, 0, 80), dimV(0, c, 0, -8, String(c)), T(40, c + d / 2 + 3, upper ? "?" : "", 7, { bold: true, color: "#c42d21" }), T(40, c - d / 2 - 7, upper ? "" : "?", 7, { bold: true, color: "#c42d21" })], 260),
        prompt: `Hình chiếu đứng của khối cao ${H0} mm có lỗ Ø${d} khoan suốt từ trái sang phải, tâm lỗ cách đáy ${c} mm. Nét đứt PHÍA ${upper ? "TRÊN" : "DƯỚI"} cách đáy bao nhiêu mm?`,
        hint: "Bán kính bằng một nửa đường kính. Nét đứt cách tâm đúng một bán kính.",
        explain: `Bán kính ${d / 2} → ${c} ${upper ? "+" : "−"} ${d / 2} = ${ans} mm.`,
      };
    },
  },
  {
    id: "lo-hc", type: "choice", skill: "Hình chiếu của khối có lỗ trụ", about: "Chọn hình chiếu đúng của khối có lỗ trụ",
    make: (r) => {
      const L0 = 70, H0 = 50, W0 = 40, c = 25, rr = 15;
      const side = r() < 0.4;
      const F = (extra: FigEl[], w = L0) => fig([-8, -6, w + 8, H0 + 6], [R(0, 0, w, H0), ...extra], 150);
      const opts: Opt[] = side
        ? [
          { fig: F([C(W0 / 2, c, rr), ...cross(W0 / 2, c, rr)], W0) },
          { fig: F([C(W0 / 2, c, rr)], W0) },
          { fig: F([C(W0 / 2, c, rr, "hidden"), ...cross(W0 / 2, c, rr)], W0) },
          { fig: F([L([0, c - rr], [W0, c - rr], "hidden"), L([0, c + rr], [W0, c + rr], "hidden"), axH(c, 0, W0)], W0) },
        ]
        : [
          { fig: F([L([0, c - rr], [L0, c - rr], "hidden"), L([0, c + rr], [L0, c + rr], "hidden"), axH(c, 0, L0)]) },
          { fig: F([L([0, c - rr], [L0, c - rr]), L([0, c + rr], [L0, c + rr]), axH(c, 0, L0)]) },
          { fig: F([C(L0 / 2, c, rr), ...cross(L0 / 2, c, rr)]) },
          { fig: F([L([0, c - rr], [L0, c - rr], "hidden"), L([0, c + rr], [L0, c + rr], "hidden")]) },
        ];
      return {
        type: "choice", img: { src: "/cong-nghe-8/k3-iso.png", alt: "Khối có lỗ trụ 70 × 40 × 50, lỗ Ø30 suốt từ trái sang phải", maxW: 360 }, ...mixChoice(r, opts),
        prompt: `Khối 70 × 40 × 50 có lỗ Ø30 khoan suốt từ trái sang phải. Hình nào là HÌNH CHIẾU ${side ? "CẠNH" : "ĐỨNG"} đúng?`,
        hint: side ? "Nhìn từ trái sang là nhìn thẳng vào miệng lỗ. Lỗ tròn thì cần thêm đường nào?" : "Nhìn từ trước, lỗ bị che nên dùng nét gì? Lỗ tròn thì cần thêm đường nào?",
        explain: side ? "Hình chiếu cạnh: hình chữ nhật 40 × 50, lỗ là đường tròn Ø30 nét liền đậm, có 2 đường tâm." : "Hình chiếu đứng: 2 nét đứt (cao 10 và 40) và đường trục của lỗ (gạch chấm).",
      };
    },
  },
  {
    id: "ve-khuat", type: "grid", skill: "Vẽ cạnh khuất lên hình chiếu", about: "Hình chiếu đã vẽ sẵn nét thấy, vẽ thêm các nét đứt",
    make: (r) => {
      // Chọn vật thể có ít nét khuất (1–2 đoạn) cho nhanh; nét thấy vẽ sẵn, em chỉ thêm nét đứt.
      let pick0 = hiddenObjectWithView(r);
      for (let i = 0; i < 40; i++) {
        const n = viewOf(pick0.v, pick0.ask).segs.filter((sg) => sg.k === "hidden").length;
        if (n >= 1 && n <= 2) break;
        pick0 = hiddenObjectWithView(r);
      }
      const { v, ask } = pick0;
      const vw = viewOf(v, ask);
      const shift = (sg: (typeof vw.segs)[number]): GridSeg => ({ k: sg.k as GridStyle, a: [sg.a[0] + 2, sg.a[1] + 2], b: [sg.b[0] + 2, sg.b[1] + 2] });
      const guide = vw.segs.filter((sg) => sg.k !== "hidden").map(shift);
      const expect = vw.segs.filter((sg) => sg.k === "hidden").map(shift);
      return {
        type: "grid", cols: vw.w + 4, rows: vw.h + 4, cellLabel: "1 ô = 1 cạnh khối lập phương nhỏ", tools: ["hidden"], guide, expect,
        fig: isoOf(v, 230),
        prompt: `${VIEW_NAME[ask].charAt(0).toUpperCase()}${VIEW_NAME[ask].slice(1)} của vật thể (nhìn ${VIEW_DIR[ask]}) đã vẽ sẵn các cạnh thấy. Em chỉ cần VẼ THÊM CÁC CẠNH KHUẤT bằng nét đứt.`,
        hint: `Có ${expect.length === 1 ? "1 đoạn" : `${expect.length} đoạn`} nét đứt. Tìm phần lỗ/rãnh bị che khi nhìn ${VIEW_DIR[ask]}, rồi kẻ nét đứt đúng chỗ của nó.`,
        explain: "Cạnh bị che vẽ bằng nét đứt mảnh. Đáp án hiện màu xanh trên lưới.",
      };
    },
  },
  {
    id: "ve-lo", type: "grid", skill: "Vẽ lỗ trụ bị che", about: "Vẽ hình chiếu bằng / đứng của khối có lỗ trụ",
    make: (r) => {
      const top = r() < 0.5;
      const Lm = pick(r, [60, 70, 80]);
      const [Wm, d] = pick(r, [[40, 20], [40, 30], [50, 20], [50, 30]] as const);
      const Lc = Lm / 5, Wc = Wm / 5, g = (Wm - d) / 10;
      const x0 = 2, y0 = 2, x1 = x0 + Lc, y1 = y0 + Wc, cy = y0 + Wc / 2;
      const expect: GridSeg[] = [
        { k: "thick", a: [x0, y0], b: [x1, y0] }, { k: "thick", a: [x1, y0], b: [x1, y1] }, { k: "thick", a: [x1, y1], b: [x0, y1] }, { k: "thick", a: [x0, y1], b: [x0, y0] },
        { k: "hidden", a: [x0, y0 + g], b: [x1, y0 + g] }, { k: "hidden", a: [x0, y1 - g], b: [x1, y1 - g] },
        { k: "center", a: [x0, cy], b: [x1, cy] }, { k: "center", a: [x0 - 1, cy], b: [x0, cy], opt: true }, { k: "center", a: [x1, cy], b: [x1 + 1, cy], opt: true },
      ];
      return {
        type: "grid", cols: Lc + 4, rows: Wc + 4, cellLabel: "1 ô = 5 mm", tools: ["thick", "thin", "hidden", "center"], expect, free: true,
        fig: blockWithHoleIso(Lm, top ? Wm : 40, top ? 40 : Wm, d, "x"),
        prompt: top
          ? `Khối dài ${Lm}, rộng ${Wm}, cao 40 có lỗ Ø${d} khoan suốt từ trái sang phải, nằm giữa chiều rộng. Vẽ HÌNH CHIẾU BẰNG (1 ô = 5 mm).`
          : `Khối dài ${Lm}, rộng 40, cao ${Wm} có lỗ Ø${d} khoan suốt từ trái sang phải, tâm lỗ ở giữa chiều cao. Vẽ HÌNH CHIẾU ĐỨNG (1 ô = 5 mm).`,
        hint: `Bao ngoài ${Lc} × ${Wc} ô. Lỗ Ø${d} ở giữa: 2 nét đứt cách mép ${(Wm - d) / 2} mm (${g} ô). Trục lỗ ở giữa.`,
        explain: `Đường bao: liền đậm. Hai đường bao khuất của lỗ (cách mép ${(Wm - d) / 2} mm): nét đứt. Trục lỗ: gạch chấm, vượt ra ngoài 1 ô.`,
      };
    },
  },
];

/* ================================================================ module 4 */
type OpenKind = "door1" | "door2" | "win1" | "win2";
/** Mặt bằng một phòng (đơn vị hình = 100 mm), tường dày 2, có các cửa (hit theo loại). */
function roomPlan(r: Rng, inW: number, inH: number) {
  const t = 2;
  const els: FigEl[] = [];
  const opens: { wall: "b" | "t" | "l" | "r"; kind: OpenKind; at: number; w: number; id: string }[] = [];
  const nw = ri(r, 1, 2);
  const kinds: OpenKind[] = [pick(r, ["door1", "door2"] as const), ...Array.from({ length: nw }, () => pick(r, ["win1", "win2"] as const))];
  const walls = shuffle(r, ["b", "t", "l", "r"] as const);
  kinds.forEach((k, i) => {
    const wall = walls[i % 4];
    const len = wall === "b" || wall === "t" ? inW : inH;
    const w = k === "door2" ? 12 : k === "door1" ? 8 : pick(r, [10, 12, 14]);
    const at = ri(r, 3, Math.max(3, len - w - 3));
    opens.push({ wall, kind: k, at, w, id: `o${i}` });
  });
  // vẽ từng tường dọc theo một trục rồi xoay
  const wallEls = (wall: "b" | "t" | "l" | "r") => {
    const len = wall === "b" || wall === "t" ? inW : inH;
    const local: FigEl[] = [];
    const ops = opens.filter((o) => o.wall === wall).sort((a, b) => a.at - b.at);
    let x = -t;
    for (const o of ops) {
      local.push(L([x, 0], [o.at, 0]), L([Math.max(x, 0), t], [o.at, t]));
      local.push(...openingEls(o.kind, o.at, o.w, 0, t, false, o.id));
      x = o.at + o.w;
    }
    local.push(L([x, 0], [len + t, 0]), L([Math.max(x, 0), t], [len, t]));
    // chuyển: mỗi tường có mặt ngoài y = 0 (âm ra ngoài), mặt trong y = t
    const tf = (p: Pt): Pt => {
      const [u, w] = p; // u dọc tường, w vuông góc (0 = mặt ngoài, t = mặt trong, > t vào trong phòng)
      if (wall === "b") return [u, w - t];
      if (wall === "t") return [u, inH + t - w];
      if (wall === "l") return [w - t, u];
      return [inW + t - w, u];
    };
    return local.map((e): FigEl => {
      if (e.t === "line") return { ...e, a: tf(e.a), b: tf(e.b) };
      if (e.t === "poly") return { ...e, pts: e.pts.map(tf) };
      if (e.t === "arc") {
        const c = tf(e.c);
        // góc của cung sau phép biến đổi
        const rot = (a: number) => {
          const p = tf([e.c[0] + Math.cos((a * Math.PI) / 180), e.c[1] + Math.sin((a * Math.PI) / 180)]);
          return (Math.atan2(p[1] - c[1], p[0] - c[0]) * 180) / Math.PI;
        };
        let a0 = rot(e.a0), a1 = rot(e.a1);
        // luôn vẽ cung ngắn (≤ 90°)
        let dlt = a1 - a0;
        while (dlt > 180) dlt -= 360;
        while (dlt < -180) dlt += 360;
        if (dlt < 0) [a0, a1] = [a0 + dlt, a0];
        else a1 = a0 + dlt;
        return { ...e, c, a0, a1 };
      }
      return e;
    });
  };
  for (const w of ["b", "t", "l", "r"] as const) els.push(...wallEls(w));
  const m = 4;
  return { figure: scaleFig(fig([-t - m, -t - m - 2, inW + t + m, inH + t + m + 2], els, 440), 5), opens };
}

const m4: Slot[] = [
  {
    id: "thuoc", type: "ruler", skill: "Tỉ lệ 1:50", about: "Kéo thước vẽ bức tường ở tỉ lệ 1:50",
    make: (r) => {
      const X = ri(r, 20, 55) * 100;
      return {
        type: "ruler", max: 120, answer: X / 50, tol: 1, caption: `Tường dài ${fmt(X)} mm, tỉ lệ 1:50`,
        prompt: `Bức tường dài ${fmt(X)} mm. Vẽ mặt bằng tỉ lệ 1:50: kéo thước để đoạn vẽ dài đúng trên giấy.`,
        hint: "Tỉ lệ 1:50: chia kích thước thật cho 50 (1 m thật = 20 mm trên giấy).",
        explain: `${fmt(X)} : 50 = ${X / 50} mm.`,
      };
    },
  },
  {
    id: "phu-bi", type: "number", skill: "Lọt lòng và phủ bì", about: "Đổi kích thước lọt lòng ↔ phủ bì",
    make: (r) => {
      const a = ri(r, 24, 42) * 100, t = pick(r, [200, 220, 100]);
      const rev = r() < 0.4;
      return rev
        ? {
          type: "number", answer: a, unit: "mm",
          prompt: `Một bức tường ngăn hai đầu là tường dày ${t} mm. Kích thước phủ bì (tính cả 2 tường) là ${fmt(a + 2 * t)} mm. Kích thước LỌT LÒNG (bên trong) là bao nhiêu?`,
          hint: "Lọt lòng = phủ bì − hai lớp tường.", explain: `${fmt(a + 2 * t)} − ${t} − ${t} = ${fmt(a)} mm.`,
        }
        : {
          type: "number", answer: a + 2 * t, unit: "mm",
          prompt: `Phiếu đo ghi chiều dài phòng LỌT LÒNG (đo bên trong) ${fmt(a)} mm, tường hai đầu dày ${t} mm. Chiều dài PHỦ BÌ (tính cả 2 tường) là bao nhiêu mm?`,
          hint: "Phủ bì = lọt lòng + tường bên này + tường bên kia.", explain: `${fmt(a)} + ${t} + ${t} = ${fmt(a + 2 * t)} mm.`,
        };
    },
  },
  {
    id: "nguoc", type: "number", skill: "Đọc tỉ lệ ngược", about: "Từ số đo trên giấy suy ra kích thước thật",
    make: (r) => {
      const sc = pick(r, [50, 100]);
      const mm = sc === 50 ? ri(r, 8, 18) * 5 : ri(r, 5, 12) * 5;
      return {
        type: "number", answer: mm * sc, unit: "mm",
        prompt: `Trên bản vẽ tỉ lệ 1:${sc}, em đo được một bức tường dài ${mm} mm. Bức tường thật dài bao nhiêu mm?`,
        hint: `1 mm trên giấy ứng với ${sc} mm thật.`, explain: `${mm} × ${sc} = ${fmt(mm * sc)} mm.`,
      };
    },
  },
  {
    id: "ki-hieu", type: "place", skill: "Kí hiệu cửa", about: "Xếp tên cho các kí hiệu cửa",
    make: (r) => {
      const kinds = shuffle(r, ["door1", "door2", "win1", "win2"] as const);
      return {
        type: "place", ...mixPlace(r, kinds.map((k) => ({ fig: symbolFig(k, r() < 0.5) })), kinds.map((k) => ({ text: SYMBOL_NAME[k] }))),
        prompt: "Bấm tên rồi bấm vào kí hiệu tương ứng.",
        hint: "Cửa đi có cung tròn (đường mở cánh). Cửa sổ đơn có 3 nét song song, cửa sổ kép có 4 nét.",
        explain: "Cửa đi: cánh cửa + cung mở (1 hoặc 2 cánh). Cửa sổ đơn: 3 nét song song; cửa sổ kép: 4 nét.",
      };
    },
  },
  {
    id: "tim-cua", type: "hotspot", skill: "Đọc kí hiệu trên mặt bằng", about: "Bấm vào các cửa đi / cửa sổ trên mặt bằng phòng",
    make: (r) => {
      const { figure, opens } = roomPlan(r, ri(r, 30, 40), ri(r, 24, 30));
      const askWin = r() < 0.6;
      const answer = opens.filter((o) => (askWin ? o.kind.startsWith("win") : o.kind.startsWith("door"))).map((o) => o.id);
      return {
        type: "hotspot", multi: true, spot: figure, answer,
        prompt: `Mặt bằng một phòng. Bấm vào TẤT CẢ các ${askWin ? "CỬA SỔ" : "CỬA ĐI"} (bấm lại để bỏ chọn).`,
        hint: "Cửa đi có cánh và cung tròn; cửa sổ là các nét song song nằm trong bề dày tường.",
        explain: `Phòng có ${answer.length} ${askWin ? "cửa sổ" : "cửa đi"}.`,
      };
    },
  },
  {
    id: "dung-sai", type: "tf", skill: "Phiếu đo và bản vẽ mặt bằng", about: "Đúng / sai nhanh về phiếu đo, mặt bằng",
    make: (r) => {
      const bank = [
        { s: "Hình phòng trên phiếu đo chỉ là hình phác vẽ tay, không đúng tỉ lệ; kích thước phải đọc ở các con số ghi trên phiếu.", ok: true },
        { s: "Có thể đo trên hình vẽ tay của phiếu đo rồi nhân 50 để ra kích thước thật.", ok: false },
        { s: "Trên bản vẽ 1:50, con số kích thước ghi là kích thước thật (mm).", ok: true },
        { s: "Trên bản vẽ 1:50, chiều dài thật 3400 mm được ghi là 68.", ok: false },
        { s: "Tường trên mặt bằng vẽ bằng nét liền đậm.", ok: true },
        { s: "Cửa sổ kép kí hiệu bằng 3 nét song song.", ok: false },
        { s: "Mặt bằng là hình cắt bằng của ngôi nhà, nhìn từ trên xuống.", ok: true },
        { s: "Tỉ lệ 1:50 nghĩa là 1 mm trên giấy bằng 50 mm thật.", ok: true },
        { s: "Kích thước lọt lòng là kích thước tính cả hai bức tường.", ok: false },
      ];
      let st = sample(r, bank, 4);
      while (st.every((x) => x.ok) || st.every((x) => !x.ok)) st = sample(r, bank, 4);
      return {
        type: "tf", statements: st, prompt: "Mỗi nhận định sau ĐÚNG hay SAI?",
        hint: "Chỉ có con số đo là chính xác; bản vẽ luôn ghi kích thước thật.",
        explain: st.map((x) => `${x.ok ? "Đ" : "S"} – ${x.s}`).join(" "),
      };
    },
  },
  {
    id: "phieu-do", type: "fill", skill: "Từ phiếu đo sang bản vẽ 1:50", about: "Từ lọt lòng tính phủ bì và kích thước trên giấy",
    make: (r) => {
      const a = ri(r, 14, 19) * 200, b = ri(r, 10, 14) * 200, t = 200;
      const s = 0.02;
      const W = a * s, H = b * s;
      const els: FigEl[] = [R(0, 0, W, H, "plain"), R(-t * s, -t * s, W + 2 * t * s, H + 2 * t * s, "plain")];
      els.push(T(W / 2, H / 2 + 3, `lọt lòng ${fmt(a)} × ${fmt(b)}`, 5), T(W / 2, H / 2 - 5, `tường dày ${t}`, 5));
      return {
        type: "fill", sheet: fig([-10, -10, W + 10, H + 10], els, 320),
        blanks: [
          { label: "Phủ bì – dài (mm)", answer: a + 2 * t },
          { label: "Phủ bì – rộng (mm)", answer: b + 2 * t },
          { label: "Trên giấy 1:50 – dài (mm)", answer: (a + 2 * t) / 50 },
          { label: "Trên giấy 1:50 – rộng (mm)", answer: (b + 2 * t) / 50 },
        ],
        prompt: `Phiếu đo (vẽ tay) ghi phòng lọt lòng ${fmt(a)} × ${fmt(b)} mm, tường dày ${t} mm. Tính kích thước phủ bì và độ dài cần vẽ trên giấy ở tỉ lệ 1:50.`,
        hint: "Phủ bì = lọt lòng + 2 × 200. Trên giấy = phủ bì : 50.",
        explain: `Phủ bì ${fmt(a + 2 * t)} × ${fmt(b + 2 * t)} → trên giấy ${(a + 2 * t) / 50} × ${(b + 2 * t) / 50} mm.`,
      };
    },
  },
  {
    id: "ve-tuong", type: "grid", skill: "Vẽ tường và chừa lỗ cửa", about: "Vẽ tường bao 2 nét và chừa lỗ cửa đi trên lưới",
    make: (r) => {
      const a = ri(r, 12, 15), b = ri(r, 8, 11), dw = 4, off = ri(r, 1, a - dw - 1), top = r() < 0.5;
      // trong: x 2..2+a, y 2..2+b ; ngoài: 1..3+a, 1..3+b
      const xi0 = 2, xi1 = 2 + a, yi0 = 2, yi1 = 2 + b, xo0 = 1, xo1 = 3 + a, yo0 = 1, yo1 = 3 + b;
      const d0 = xi0 + off, d1 = d0 + dw;
      const S = (a0: Pt, b0: Pt): GridSeg => ({ k: "thick", a: a0, b: b0 });
      const expect: GridSeg[] = [
        S([xo0, yo0], [xo0, yo1]), S([xi0, yi0], [xi0, yi1]), S([xo1, yo0], [xo1, yo1]), S([xi1, yi0], [xi1, yi1]),
      ];
      const [yo, yi] = top ? [yo1, yi1] : [yo0, yi0];
      const [yoO, yiO] = top ? [yo0, yi0] : [yo1, yi1];
      expect.push(S([xo0, yoO], [xo1, yoO]), S([xi0, yiO], [xi1, yiO]));
      expect.push(S([xo0, yo], [d0, yo]), S([xi0, yi], [d0, yi]), S([d1, yo], [xo1, yo]), S([d1, yi], [xi1, yi]), S([d0, yo], [d0, yi]), S([d1, yo], [d1, yi]));
      return {
        type: "grid", cols: a + 5, rows: b + 5, cellLabel: "1 ô = 200 mm", tools: ["thick", "thin"], expect, free: true,
        prompt: `Phòng lọt lòng ${fmt(a * 200)} × ${fmt(b * 200)}, tường dày 200 (mỗi ô = 200 mm). Vẽ 2 nét liền đậm của tường bao và chừa lỗ cửa đi rộng 800 ở tường ${top ? "TRÊN" : "DƯỚI"}, cách góc trong bên trái ${fmt(off * 200)} (vẽ cả 2 nét chặn hai bên lỗ cửa).`,
        hint: `Lọt lòng ${a} × ${b} ô; tường dày 1 ô nên bao ngoài ${a + 2} × ${b + 2} ô. Lỗ cửa 800 = 4 ô, bắt đầu cách góc trong ${off} ô.`,
        explain: `Nét trong ${a} × ${b} ô, nét ngoài ${a + 2} × ${b + 2} ô. Ở tường ${top ? "trên" : "dưới"} bỏ trống 4 ô (cách góc trong ${off} ô) và kẻ 2 nét chặn ngang tường ở hai bên lỗ cửa.`,
      };
    },
  },
];

/* ================================================================ module 5 */
const ROOM_FURN: Record<string, Furn[]> = {
  "phòng ngủ": ["giuong-doi", "tu"], "phòng khách": ["sofa", "ban-tra"], "nhà vệ sinh": ["be-xi", "chau-rua"], "bếp": ["bep"],
};
function housePlan(r: Rng) {
  // 2 × 2 phòng, mỗi phòng 36 × 30 (đơn vị 100 mm)
  const W = 36, H = 30;
  const names = shuffle(r, Object.keys(ROOM_FURN));
  const els: FigEl[] = [];
  const cells: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1]];
  cells.forEach(([i, j], n) => {
    const x = i * (W + 2), y = j * (H + 2);
    els.push({ t: "poly", pts: [[x, y], [x + W, y], [x + W, y + H], [x, y + H]], closed: true, k: "none", fill: "transparent", hit: `p${n}` });
    let fx = x + 3;
    for (const f of ROOM_FURN[names[n]]) {
      const F = FURN[f];
      const fy = y + H - F.h - 2;
      els.push(...F.draw(fx, fy));
      fx += F.w + 3;
    }
  });
  // tường: bao ngoài + 2 tường ngăn
  const tw = 2, TW = 2 * W + 2, TH = 2 * H + 2;
  els.push(R(-tw, -tw, TW + 2 * tw, TH + 2 * tw), R(0, 0, TW, TH));
  els.push(L([W, 0], [W, TH]), L([W + 2, 0], [W + 2, TH]), L([0, H], [TW, H]), L([0, H + 2], [TW, H + 2]));
  return { figure: scaleFig(fig([-6, -6, TW + 6, TH + 6], els, 460), 5), names };
}

const m5: Slot[] = [
  {
    id: "thuoc-nha", type: "ruler", skill: "Tỉ lệ 1:100", about: "Kéo thước vẽ chiều dài ngôi nhà ở tỉ lệ 1:100",
    make: (r) => {
      const X = ri(r, 60, 115) * 100;
      return {
        type: "ruler", max: 120, answer: X / 100, tol: 1, caption: `Nhà dài ${fmt(X)} mm, tỉ lệ 1:100`,
        prompt: `Ngôi nhà dài ${fmt(X)} mm. Vẽ ở tỉ lệ 1:100: kéo thước để đoạn vẽ dài đúng trên giấy.`,
        hint: "Tỉ lệ 1:100: chia cho 100 (1 m thật = 10 mm trên giấy).", explain: `${fmt(X)} : 100 = ${X / 100} mm.`,
      };
    },
  },
  {
    id: "do-dac", type: "number", skill: "Kích thước đồ đạc theo tỉ lệ", about: "Đổi kích thước đồ đạc sang tỉ lệ bản vẽ",
    make: (r) => {
      const items: [string, number, number][] = [["Giường đôi", 1600, 2000], ["Giường đơn", 1000, 2000], ["Sofa", 2000, 800], ["Bàn trà", 1000, 600], ["Bệ xí", 400, 700], ["Tủ quần áo", 1200, 600], ["Bàn ăn", 1200, 800]];
      const [name, a, b] = pick(r, items);
      const sc = pick(r, [50, 100]);
      const side = r() < 0.5 ? a : b;
      return {
        type: "number", answer: side / sc, unit: "mm",
        prompt: `${name} kích thước thật ${fmt(a)} × ${fmt(b)} mm. Vẽ ở tỉ lệ 1:${sc}, cạnh ${fmt(side)} của nó dài bao nhiêu mm trên giấy?`,
        hint: `Đồ đạc vẽ đúng tỉ lệ như tường: chia cho ${sc}.`, explain: `${fmt(side)} : ${sc} = ${side / sc} mm.`,
      };
    },
  },
  {
    id: "doc-ban-ve", type: "order", skill: "Trình tự đọc bản vẽ nhà", about: "Sắp xếp trình tự đọc bản vẽ nhà",
    make: (r) => ({
      type: "order", ...mixOrder(r, ["Khung tên", "Hình biểu diễn", "Kích thước", "Các bộ phận"]),
      prompt: "Sắp xếp đúng trình tự đọc bản vẽ nhà (bấm lần lượt).",
      hint: "Bắt đầu từ chỗ ghi tên ngôi nhà và tỉ lệ.",
      explain: "Khung tên → Hình biểu diễn → Kích thước → Các bộ phận.",
    }),
  },
  {
    id: "ki-hieu-dd", type: "place", skill: "Kí hiệu đồ đạc", about: "Xếp tên cho các kí hiệu đồ đạc",
    make: (r) => {
      const ks = sample(r, Object.keys(FURN) as Furn[], 4);
      const extra = sample(r, (Object.keys(FURN) as Furn[]).filter((k) => !ks.includes(k)), 1);
      return {
        type: "place", ...mixPlace(r, ks.map((k) => ({ fig: furnFig(k) })), ks.map((k) => ({ text: FURN[k].name })), extra.map((k) => ({ text: FURN[k].name }))),
        prompt: "Bấm tên rồi bấm vào kí hiệu đồ đạc tương ứng (có 1 tên thừa).",
        hint: "Giường có gối ở đầu; bệ xí có bồn hình bầu dục; bếp có các vòng tròn của bếp nấu.",
        explain: ks.map((k) => FURN[k].name).join(", ") + " – các kí hiệu vẽ bằng nét liền mảnh.",
      };
    },
  },
  {
    id: "phong-nao", type: "hotspot", skill: "Đọc công năng phòng", about: "Dựa vào đồ đạc, bấm vào đúng phòng",
    make: (r) => {
      const { figure, names } = housePlan(r);
      const ask = pick(r, names);
      return {
        type: "hotspot", spot: figure, answer: [`p${names.indexOf(ask)}`],
        prompt: `Mặt bằng nhà có 4 phòng (chưa ghi tên). Dựa vào đồ đạc, bấm vào ${ask.toUpperCase()}.`,
        hint: "Nhận ra kí hiệu đồ đạc: giường, sofa, bệ xí, bếp nấu…",
        explain: `${cap(ask)} có ${ROOM_FURN[ask].map((f) => FURN[f].name.toLowerCase()).join(" và ")}.`,
      };
    },
  },
  {
    id: "bat-buoc", type: "multi", skill: "Yêu cầu đồ đạc bài cuối kì", about: "Chọn các đồ đạc bắt buộc phải vẽ",
    make: (r) => ({
      type: "multi",
      ...mixMulti(r, [
        { o: { text: "Giường trong mỗi phòng ngủ" }, ok: true }, { o: { text: "Sofa và bàn trà ở phòng khách" }, ok: true },
        { o: { text: "Bệ xí và chậu rửa trong mỗi nhà vệ sinh" }, ok: true }, { o: { text: "Tủ lạnh" }, ok: false }, { o: { text: "Cây cảnh" }, ok: false },
      ]),
      prompt: "Bài cuối kì BẮT BUỘC vẽ những đồ đạc nào? (chọn tất cả)",
      hint: "Có 3 nhóm đồ đạc bắt buộc, ứng với 3 loại phòng.",
      explain: "Bắt buộc: giường (phòng ngủ), sofa + bàn trà (phòng khách), bệ xí + chậu rửa (nhà vệ sinh). Đồ khác có thể vẽ thêm.",
    }),
  },
  {
    id: "dung-sai", type: "tf", skill: "Quy ước bản vẽ nhà", about: "Đúng / sai nhanh về nét vẽ, tỉ lệ bản vẽ nhà",
    make: (r) => {
      const bank = [
        { s: "Đồ đạc trên mặt bằng vẽ bằng nét liền mảnh.", ok: true },
        { s: "Đồ đạc vẽ bằng nét liền đậm cho nổi bật.", ok: false },
        { s: "Đồ đạc cũng phải vẽ đúng tỉ lệ như tường.", ok: true },
        { s: "Ở tỉ lệ 1:100, tường dày 200 mm vẽ dày 2 mm.", ok: true },
        { s: "Ở tỉ lệ 1:100, giường dài 2000 mm vẽ dài 2 mm.", ok: false },
        { s: "Mặt bằng cho biết vị trí, kích thước các phòng, cửa và đồ đạc.", ok: true },
        { s: "Kí hiệu cửa sổ trên mặt bằng có cung tròn chỉ hướng mở.", ok: false },
        { s: "Bản vẽ 1:100 nhỏ hơn bản vẽ 1:50 của cùng ngôi nhà.", ok: true },
      ];
      let st = sample(r, bank, 4);
      while (st.every((x) => x.ok) || st.every((x) => !x.ok)) st = sample(r, bank, 4);
      return {
        type: "tf", statements: st, prompt: "Mỗi nhận định sau ĐÚNG hay SAI?",
        hint: "Tường nổi bật nhất (nét đậm); mọi thứ đều vẽ theo cùng một tỉ lệ.",
        explain: st.map((x) => `${x.ok ? "Đ" : "S"} – ${x.s}`).join(" "),
      };
    },
  },
  {
    id: "o-li", type: "number", skill: "Phác thảo trên giấy ô li", about: "Đổi kích thước phòng ra số ô khi phác thảo",
    make: (r) => {
      const u = pick(r, [500, 250]);
      const n = u === 500 ? ri(r, 5, 10) : ri(r, 10, 18);
      const rev = r() < 0.4;
      return rev
        ? { type: "number", answer: n * u, unit: "mm", prompt: `Phác thảo trên giấy ô li, mỗi ô = ${u} mm. Một phòng dài ${n} ô. Phòng thật dài bao nhiêu mm?`, hint: `Nhân số ô với ${u}.`, explain: `${n} × ${u} = ${fmt(n * u)} mm.` }
        : { type: "number", answer: n, unit: "ô", prompt: `Phác thảo trên giấy ô li, mỗi ô = ${u} mm. Phòng dài ${fmt(n * u)} mm chiếm bao nhiêu ô?`, hint: `Chia cho ${u}.`, explain: `${fmt(n * u)} : ${u} = ${n} ô.` };
    },
  },
  {
    id: "dat-giuong", type: "grid", skill: "Bố trí đồ đạc", about: "Vẽ giường đôi đúng tỉ lệ, đúng vị trí trong phòng ngủ",
    make: (r) => {
      const left = r() < 0.4;
      const W = pick(r, [14, 16]), H = left ? pick(r, [12, 14]) : pick(r, [13, 14, 15]);
      const cols = W + 2, rows = H + 2;
      const guide: GridSeg[] = [
        { k: "thick", a: [0, 0], b: [cols, 0] }, { k: "thick", a: [cols, 0], b: [cols, rows] }, { k: "thick", a: [cols, rows], b: [0, rows] }, { k: "thick", a: [0, rows], b: [0, 0] },
        { k: "thick", a: [1, 1], b: [cols - 1, 1] }, { k: "thick", a: [cols - 1, 1], b: [cols - 1, rows - 1] }, { k: "thick", a: [cols - 1, rows - 1], b: [1, rows - 1] }, { k: "thick", a: [1, rows - 1], b: [1, 1] },
      ];
      let expect: GridSeg[];
      if (!left) {
        const x0 = 1 + (W - 8) / 2, x1 = x0 + 8, yt = rows - 1, yb = yt - 10;
        expect = [{ k: "thin", a: [x0, yb], b: [x1, yb] }, { k: "thin", a: [x0, yb], b: [x0, yt] }, { k: "thin", a: [x1, yb], b: [x1, yt] }, { k: "thin", a: [x0, yt], b: [x1, yt], opt: true }];
      } else {
        const y0 = 1 + (H - 8) / 2, y1 = y0 + 8, x1 = 1 + 10;
        expect = [{ k: "thin", a: [x1, y0], b: [x1, y1] }, { k: "thin", a: [1, y0], b: [x1, y0] }, { k: "thin", a: [1, y1], b: [x1, y1] }, { k: "thin", a: [1, y0], b: [1, y1], opt: true }];
      }
      const Hr = H;
      return {
        type: "grid", cols, rows, cellLabel: "1 ô = 200 mm", tools: ["thick", "thin"], guide, expect,
        prompt: left
          ? `Phòng ngủ lọt lòng ${fmt(W * 200)} × ${fmt(Hr * 200)} (đã vẽ tường), mỗi ô = 200 mm. Vẽ giường đôi 1600 × 2000: đầu giường sát tường TRÁI, giường nằm chính giữa theo chiều đứng của phòng. Chọn đúng loại nét.`
          : `Phòng ngủ lọt lòng ${fmt(W * 200)} × ${fmt(H * 200)} (đã vẽ tường), mỗi ô = 200 mm. Vẽ giường đôi 1600 × 2000: đầu giường sát tường TRÊN, giường nằm chính giữa chiều ngang phòng. Chọn đúng loại nét.`,
        hint: left ? `1600 = 8 ô, 2000 = 10 ô. Giường nằm ngang dài 10 ô, cách tường trên và dưới ${(Hr - 8) / 2} ô.` : `1600 = 8 ô, 2000 = 10 ô. Phòng rộng ${W} ô nên giường cách mỗi tường bên ${(W - 8) / 2} ô.`,
        explain: "Giường 8 × 10 ô đặt đúng vị trí, vẽ bằng nét liền mảnh (đồ đạc). Cạnh sát tường có thể bỏ qua vì trùng tường.",
      };
    },
  },
];

/* ================================================================ danh sách module */
export const checkModules: CheckModule[] = [
  {
    key: "net-ve", order: 1, practice: "KTTX lần 1 · Vẽ các nét cơ bản", title: "Khổ giấy, nét vẽ và ghi kích thước", short: "Nét vẽ cơ bản",
    intro: "Làm trước bài KTTX lần 1. Mỗi lần làm là một đề khác nhau.", minutes: 12, slots: m1,
  },
  {
    key: "goi-do", order: 2, practice: "KTTX lần 2 · Hình chiếu của gối đỡ", title: "Ba hình chiếu vuông góc", short: "Hình chiếu vuông góc",
    intro: "Làm trước bài KTTX lần 2. Vật thể thay đổi theo từng đề – hãy tưởng tượng hướng nhìn thật kĩ.", minutes: 15, slots: m2,
  },
  {
    key: "lo-tru", order: 3, practice: "KTTX lần 3 · Hình chiếu có cạnh khuất", title: "Hình chiếu có cạnh khuất", short: "Cạnh khuất",
    intro: "Làm trước bài KTTX lần 3. Chú ý phần bị che: lỗ, rãnh, bậc phía sau.", minutes: 15, slots: m3,
  },
  {
    key: "mat-bang-phong", order: 4, practice: "Bài giữa kì · Mặt bằng một phòng (1:50)", title: "Đọc phiếu đo và vẽ mặt bằng một phòng", short: "Mặt bằng 1 phòng",
    intro: "Làm trước bài giữa kì. Luôn dùng con số đo, đổi sang tỉ lệ 1:50.", minutes: 12, slots: m4,
  },
  {
    key: "ban-ve-nha", order: 5, practice: "Bài cuối kì · Bản vẽ nhà một tầng (1:100)", title: "Bản vẽ nhà một tầng và đồ đạc", short: "Bản vẽ nhà",
    intro: "Làm trước khi phác thảo bài cuối kì. Bản vẽ nhà ở tỉ lệ 1:100 và phải có đồ đạc chính.", minutes: 12, slots: m5,
  },
];

export function getCheckModule(key: string) {
  return checkModules.find((m) => m.key === key) ?? null;
}
