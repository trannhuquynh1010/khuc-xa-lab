// Kiểm tra nhanh trước mỗi bài thực hành – Công nghệ 8, chương Vẽ kĩ thuật.
// Phần lõi: kiểu câu hỏi, chấm điểm, tính điểm, làm sạch dữ liệu.
// Nội dung từng module (sinh đề ngẫu nhiên) nằm ở cn8-modules.ts.
// File này dùng chung cho trình duyệt (chấm ngay, phản hồi) và máy chủ (kiểm tra dữ liệu).

export type Pt = [number, number];

/* ---------------------------------------------------------------- hình vẽ */
/** Kiểu nét trong hình minh hoạ. "accent" = nét tô màu để chỉ chỗ; "edge" = cạnh hình 3D; "plain" = nét trung tính (không lộ loại nét). */
export type LineK = "thick" | "thin" | "hidden" | "center" | "accent" | "edge" | "plain" | "grid" | "none";

/** Phần tử hình vẽ, toạ độ y hướng lên (như bản vẽ kĩ thuật). hit = vùng bấm được (câu "bấm vào hình"). */
export type FigEl =
  | { t: "line"; a: Pt; b: Pt; k?: LineK; hit?: string }
  | { t: "poly"; pts: Pt[]; k?: LineK; closed?: boolean; fill?: string; hit?: string }
  | { t: "circle"; c: Pt; r: number; k?: LineK; fill?: string; hit?: string }
  | { t: "arc"; c: Pt; r: number; a0: number; a1: number; k?: LineK; hit?: string }
  | { t: "text"; at: Pt; s: string; size?: number; anchor?: "start" | "middle" | "end"; bold?: boolean; color?: string }
  | { t: "dim"; a: Pt; b: Pt; off: number; s: string; vertical?: boolean }
  | { t: "tag"; at: Pt; to: Pt; s: string }
  | { t: "arrow"; a: Pt; b: Pt; s?: string; hit?: string };

export type Figure = { box: [number, number, number, number]; els: FigEl[]; maxW?: number };

export type Img = { src: string; alt: string; maxW?: number };

/* ---------------------------------------------------------------- câu hỏi */
export type Opt = { text?: string; fig?: Figure };

type Base = {
  id: string;
  /** Câu hỏi. */
  prompt: string;
  /** Kiến thức kiểm tra – hiện cho giáo viên. */
  skill: string;
  img?: Img;
  fig?: Figure;
  /** Gợi ý hiện ra sau lần trả lời sai đầu tiên (không lộ đáp án). */
  hint: string;
  /** Giải thích hiện khi đã đúng hoặc khi hiện đáp án. */
  explain: string;
};

export type ChoiceQ = Base & { type: "choice"; options: Opt[]; answer: number };
export type MultiQ = Base & { type: "multi"; options: Opt[]; answer: number[] };
export type NumberQ = Base & { type: "number"; answer: number; tol?: number; unit?: string };
/**
 * Xếp thẻ vào ô: bấm một thẻ rồi bấm ô đích. answer[i] = chỉ số thẻ đúng của ô i.
 * reuse: một thẻ dùng được cho nhiều ô. board "views": 3 ô đặt theo vị trí các hình chiếu trên bản vẽ.
 */
export type PlaceQ = Base & { type: "place"; targets: Opt[]; chips: Opt[]; answer: number[]; reuse?: boolean; board?: "views" };
/** items theo đúng thứ tự; giao diện xáo trộn trước khi hiện. */
export type OrderQ = Base & { type: "order"; items: string[]; mix: number[] };
/** Bấm vào hình: các phần tử có hit; answer = các hit đúng. */
export type HotspotQ = Base & { type: "hotspot"; spot: Figure; answer: string[]; multi?: boolean };
/** Đúng / sai nhanh: mỗi nhận định chọn Đ hoặc S. */
export type TfQ = Base & { type: "tf"; statements: { s: string; ok: boolean }[] };
/** Điền số vào các ô trống trên hình. */
export type FillQ = Base & { type: "fill"; sheet?: Figure; blanks: { label: string; answer: number; tol?: number; unit?: string }[] };
/** Kéo thước: đặt độ dài đoạn thẳng trên thước (mm). */
export type RulerQ = Base & { type: "ruler"; max: number; answer: number; tol?: number; caption: string };

export type GridStyle = "thick" | "thin" | "hidden" | "center";
export type GridSeg = { k: GridStyle; a: Pt; b: Pt; opt?: boolean };
export type GridQ = Base & {
  type: "grid";
  cols: number;
  rows: number;
  /** Mỗi ô lưới ứng với bao nhiêu mm (chỉ để hiện cho học sinh). */
  cellLabel: string;
  tools: GridStyle[];
  /** Nét có sẵn trên lưới (không sửa được). */
  guide?: GridSeg[];
  expect: GridSeg[];
  /** Chấm không phụ thuộc vị trí: học sinh vẽ ở chỗ nào trên lưới cũng được. */
  free?: boolean;
};

export type Question = ChoiceQ | MultiQ | NumberQ | PlaceQ | OrderQ | HotspotQ | TfQ | FillQ | RulerQ | GridQ;
export type QType = Question["type"];
export type QBody = Question extends infer Q ? (Q extends Question ? Omit<Q, "id" | "skill"> : never) : never;

export type Rng = () => number;

/** Một vị trí câu hỏi trong module; mỗi lần làm, make() sinh ra một đề khác. */
export type Slot = {
  id: string;
  skill: string;
  /** Mô tả ngắn cho giáo viên (đề cụ thể thay đổi theo từng học sinh). */
  about: string;
  type: QType;
  make: (r: Rng) => QBody;
};

export type CheckModule = {
  key: string;
  order: number;
  /** Bài thực hành / kiểm tra mà module này chuẩn bị. */
  practice: string;
  title: string;
  short: string;
  intro: string;
  minutes: number;
  slots: Slot[];
};

export const GRID_STYLE_LABEL: Record<GridStyle, string> = {
  thick: "Nét liền đậm",
  thin: "Nét liền mảnh",
  hidden: "Nét đứt mảnh",
  center: "Nét gạch dài – chấm – mảnh",
};

export const QTYPE_LABEL: Record<QType, string> = {
  choice: "Chọn đáp án", multi: "Chọn nhiều", number: "Điền số", place: "Xếp thẻ", order: "Sắp thứ tự",
  hotspot: "Bấm vào hình", tf: "Đúng / sai", fill: "Điền lên hình", ruler: "Kéo thước", grid: "Vẽ trên lưới",
};

/** Số lần kiểm tra tối đa trước khi hiện đáp án. */
export function maxTries(t: QType) {
  return t === "grid" ? 3 : 2;
}
/** Đúng trong số lần này thì được trọn điểm câu đó (vẽ hình được sửa 1 lần). */
export function fullCreditTries(t: QType) {
  return t === "grid" ? 2 : 1;
}

/* ---------------------------------------------------------------- ngẫu nhiên có hạt giống */
export function hashStr(s: string) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function rngFrom(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function newSeed() {
  return Math.floor(Math.random() * 2 ** 31) + 1;
}

/** Sinh đề cho một lần làm. */
export function buildPaper(mod: CheckModule, seed: number): Question[] {
  return mod.slots.map((s) => {
    const body = s.make(rngFrom(seed ^ hashStr(`${mod.key}/${s.id}`)));
    return { ...body, id: s.id, skill: s.skill } as Question;
  });
}

/* ---------------------------------------------------------------- chấm */
export type DrawnSeg = [number, number, number, number, GridStyle];

export type GridVerdict = { ok: boolean; missing: number; extra: number; wrongStyle: number };

function unitsOf(a: Pt, b: Pt): string[] {
  const out: string[] = [];
  if (a[1] === b[1]) {
    const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
    for (let x = x0; x < x1; x++) out.push(`h${x},${a[1]}`);
  } else if (a[0] === b[0]) {
    const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
    for (let y = y0; y < y1; y++) out.push(`v${a[0]},${y}`);
  }
  return out;
}

/** Dời hình học sinh vẽ để góc dưới trái trùng với đáp án (câu chấm không phụ thuộc vị trí). */
export function alignDrawn(q: GridQ, drawn: DrawnSeg[]): DrawnSeg[] {
  if (!q.free || !drawn.length) return drawn;
  const minOf = (pts: number[][]) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))];
  const req = q.expect.filter((s) => !s.opt && s.k !== "center");
  const [ex, ey] = minOf(req.flatMap((s) => [s.a, s.b]));
  const mine = drawn.filter((d) => d[4] !== "center");
  if (!mine.length) return drawn;
  const [sx, sy] = minOf(mine.flatMap((d) => [[d[0], d[1]], [d[2], d[3]]]));
  const dx = ex - sx, dy = ey - sy;
  return drawn.map(([x1, y1, x2, y2, k]) => [x1 + dx, y1 + dy, x2 + dx, y2 + dy, k]);
}

/**
 * Hai nét vẽ chồng lên nhau thì nét "mạnh" hơn được tính – cũng là nét học sinh
 * nhìn thấy trên lưới (vẽ sau cùng, đè lên trên): liền đậm > nét đứt > gạch chấm > liền mảnh.
 */
export const GRID_RANK: Record<GridStyle, number> = { thin: 0, center: 1, hidden: 2, thick: 3 };

/**
 * Những gì hiện trên lưới: mỗi ô cạnh chỉ một nét (nét mạnh nhất), gộp lại thành
 * các đoạn liền nhau để nét đứt / gạch chấm vẫn đều. Đây cũng là nét được chấm.
 */
export function visibleSegs(drawn: DrawnSeg[]): DrawnSeg[] {
  const best = new Map<string, GridStyle>();
  for (const [x1, y1, x2, y2, k] of drawn) {
    for (const u of unitsOf([x1, y1], [x2, y2])) {
      const had = best.get(u);
      if (!had || GRID_RANK[k] > GRID_RANK[had]) best.set(u, k);
    }
  }
  const lines = new Map<string, number[]>();
  for (const [u, k] of best) {
    const [a, b] = u.slice(1).split(",").map(Number);
    const key = u[0] === "h" ? `h|${b}|${k}` : `v|${a}|${k}`;
    lines.set(key, [...(lines.get(key) ?? []), u[0] === "h" ? a : b]);
  }
  const out: DrawnSeg[] = [];
  for (const [key, list] of lines) {
    const [dir, fixedS, k] = key.split("|");
    const fixed = Number(fixedS);
    list.sort((p, q) => p - q);
    let from = list[0], prev = list[0];
    const push = (s: number, e: number) => out.push(dir === "h" ? [s, fixed, e + 1, fixed, k as GridStyle] : [fixed, s, fixed, e + 1, k as GridStyle]);
    for (const n of list.slice(1)) {
      if (n === prev + 1) { prev = n; continue; }
      push(from, prev);
      from = prev = n;
    }
    push(from, prev);
  }
  return out;
}

export function gradeGrid(q: GridQ, drawnRaw: DrawnSeg[]): GridVerdict {
  const drawn = alignDrawn(q, drawnRaw);
  const student = new Map<string, GridStyle>();
  for (const [x1, y1, x2, y2, k] of drawn) {
    for (const u of unitsOf([x1, y1], [x2, y2])) {
      const had = student.get(u);
      if (!had || GRID_RANK[k] > GRID_RANK[had]) student.set(u, k);
    }
  }
  const req = new Map<string, GridStyle>();
  const opt = new Map<string, GridStyle>();
  const guideUnits = new Set<string>();
  for (const s of q.expect) for (const u of unitsOf(s.a, s.b)) (s.opt ? opt : req).set(u, s.k);
  for (const s of q.guide ?? []) for (const u of unitsOf(s.a, s.b)) { guideUnits.add(u); if (!req.has(u) && !opt.has(u)) opt.set(u, s.k); }
  let missing = 0, extra = 0, wrongStyle = 0;
  for (const [u, k] of req) {
    const got = student.get(u);
    if (!got) missing++;
    else if (got !== k) wrongStyle++;
  }
  for (const [u, k] of student) {
    if (req.has(u)) continue;
    const o = opt.get(u);
    if (!o) extra++;
    else if (o !== k && !guideUnits.has(u)) wrongStyle++;
  }
  return { ok: missing === 0 && extra === 0 && wrongStyle === 0, missing, extra, wrongStyle };
}

function sameSet<T>(a: T[], b: T[]) {
  if (a.length !== b.length) return false;
  const x = [...a].map(String).sort(), y = [...b].map(String).sort();
  return x.every((v, i) => v === y[i]);
}
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Câu trả lời đã đủ để bấm "Kiểm tra" chưa. */
export function isAnswerComplete(q: Question, v: unknown): boolean {
  switch (q.type) {
    case "choice": return typeof v === "number";
    case "multi": return Array.isArray(v) && v.length > 0;
    case "number": return isNum(v);
    case "place": return Array.isArray(v) && v.length === q.targets.length && v.every((x) => typeof x === "number" && x >= 0);
    case "order": return Array.isArray(v) && v.length === q.items.length;
    case "hotspot": return Array.isArray(v) && v.length > 0;
    case "tf": return Array.isArray(v) && v.length === q.statements.length && v.every((x) => typeof x === "boolean");
    case "fill": return Array.isArray(v) && v.length === q.blanks.length && v.every(isNum);
    case "ruler": return isNum(v) && v > 0;
    case "grid": return Array.isArray(v) && v.length > 0;
  }
}

export function gradeAnswer(q: Question, v: unknown): boolean {
  switch (q.type) {
    case "choice": return v === q.answer;
    case "multi": return Array.isArray(v) && sameSet(v as number[], q.answer);
    case "number": return isNum(v) && Math.abs(v - q.answer) <= (q.tol ?? 0) + 1e-9;
    case "place": return Array.isArray(v) && v.length === q.answer.length && v.every((x, i) => (q.reuse ? q.chips[x]?.text === q.chips[q.answer[i]]?.text && x >= 0 : x === q.answer[i]));
    case "order": return Array.isArray(v) && v.length === q.items.length && v.every((x, i) => x === i);
    case "hotspot": return Array.isArray(v) && sameSet(v as string[], q.answer);
    case "tf": return Array.isArray(v) && v.length === q.statements.length && v.every((x, i) => x === q.statements[i].ok);
    case "fill": return Array.isArray(v) && v.length === q.blanks.length && v.every((x, i) => isNum(x) && Math.abs(x - q.blanks[i].answer) <= (q.blanks[i].tol ?? 0) + 1e-9);
    case "ruler": return isNum(v) && Math.abs(v - q.answer) <= (q.tol ?? 0) + 1e-9;
    case "grid": return Array.isArray(v) && gradeGrid(q, v as DrawnSeg[]).ok;
  }
}

/** Câu trả lời dạng chữ ngắn gọn, để thống kê câu sai hay gặp. */
export function describeAnswer(q: Question, v: unknown): string {
  const optLabel = (i: number) => String.fromCharCode(65 + i);
  switch (q.type) {
    case "choice": return typeof v === "number" ? (q.options[v]?.text ? q.options[v].text! : `chọn sai hình`) : "";
    case "multi": return Array.isArray(v) ? (v as number[]).slice().sort().map((i) => q.options[i]?.text ?? optLabel(i)).join(" + ") : "";
    case "number": return isNum(v) ? `${v}${q.unit ? " " + q.unit : ""} (đúng: ${q.answer})` : "";
    case "place": {
      if (!Array.isArray(v)) return "";
      const wrong = (v as number[]).map((x, i) => (x === q.answer[i] || (q.reuse && q.chips[x]?.text === q.chips[q.answer[i]]?.text) ? "" : `${q.targets[i].text ?? `ô ${i + 1}`} → ${q.chips[x]?.text ?? "hình khác"}`)).filter(Boolean);
      return wrong.length ? wrong.join(" · ") : "đúng";
    }
    case "order": return Array.isArray(v) ? (v as number[]).map((x) => q.items[x]).join(" → ") : "";
    case "hotspot": return Array.isArray(v) ? `bấm ${(v as string[]).length} chỗ, đúng ${(v as string[]).filter((x) => q.answer.includes(x)).length}/${q.answer.length}` : "";
    case "tf": {
      if (!Array.isArray(v)) return "";
      const wrong = q.statements.filter((s, i) => v[i] !== s.ok).map((s) => `“${s.s}” ${s.ok ? "là đúng" : "là sai"}`);
      return wrong.length ? `nhầm: ${wrong.join(" · ")}` : "đúng";
    }
    case "fill": return Array.isArray(v) ? q.blanks.map((b, i) => `${b.label}=${v[i] ?? "?"}${v[i] === b.answer ? "" : ` (đúng ${b.answer})`}`).join(", ") : "";
    case "ruler": return isNum(v) ? `kéo ${v} mm (đúng: ${q.answer} mm)` : "";
    case "grid": {
      if (!Array.isArray(v)) return "";
      const g = gradeGrid(q, v as DrawnSeg[]);
      const parts = [g.missing ? `thiếu ${g.missing}` : "", g.wrongStyle ? `sai nét ${g.wrongStyle}` : "", g.extra ? `thừa ${g.extra}` : ""].filter(Boolean);
      return parts.length ? parts.join(", ") + " (đoạn 1 ô)" : "đúng";
    }
  }
}

/* ---------------------------------------------------------------- lưu trữ, tính điểm */
export type ItemRecord = {
  /** Câu trả lời lần đầu (đã rút gọn thành chữ) và kết quả lần đầu. */
  first: string;
  firstOk: boolean;
  tries: number;
  ok: boolean;
  revealed: boolean;
  /** Bài làm gốc lần đầu và lần cuối – để cô mở lại đúng câu em đã làm và sửa bài. */
  firstAns?: unknown;
  ans?: unknown;
};

/** Giữ bài làm gốc nếu đủ nhỏ (câu vẽ có thể dài). */
function keepAnswer(v: unknown) {
  if (v === undefined || v === null) return undefined;
  try {
    return JSON.stringify(v).length <= 3000 ? v : undefined;
  } catch {
    return undefined;
  }
}
export type AttemptItems = Record<string, ItemRecord>;

/** Điểm một câu: trọn điểm nếu đúng trong số lần cho phép, nửa điểm nếu đúng sau khi xem gợi ý. */
export function itemPoints(t: QType, r: ItemRecord | undefined) {
  if (!r || !r.ok) return 0;
  return r.tries <= fullCreditTries(t) ? 1 : 0.5;
}

export function summarizeItems(mod: CheckModule, items: AttemptItems) {
  let answered = 0, firstCorrect = 0, solved = 0, points = 0, full = 0;
  for (const s of mod.slots) {
    const r = items[s.id];
    if (!r || r.tries < 1) continue;
    answered++;
    if (r.firstOk) firstCorrect++;
    if (r.ok || r.revealed) solved++;
    const p = itemPoints(s.type, r);
    points += p;
    if (p === 1) full++;
  }
  const total = mod.slots.length;
  const score = Math.round((points / total) * 100);
  return { answered, firstCorrect, solved, total, score, full, complete: solved === total, perfect: full === total };
}

/** Làm sạch dữ liệu gửi lên từ trình duyệt. */
export function sanitizeItems(mod: CheckModule, raw: unknown): AttemptItems | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: AttemptItems = {};
  for (const s of mod.slots) {
    const r = (raw as Record<string, unknown>)[s.id];
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const tries = Math.max(0, Math.min(maxTries(s.type), Math.floor(Number(o.tries) || 0)));
    if (!tries) continue;
    const ok = o.ok === true;
    out[s.id] = {
      first: String(o.first ?? "").slice(0, 300),
      firstOk: o.firstOk === true && tries === 1 && ok,
      tries,
      ok,
      revealed: !ok && (o.revealed === true || tries >= maxTries(s.type)),
      firstAns: keepAnswer(o.firstAns),
      ans: keepAnswer(o.ans),
    };
  }
  return out;
}

export function normalizeClassName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.normalize("NFC").toUpperCase().replace(/\s+/g, "");
  return /^[0-9][0-9A-Z.]{1,6}$/.test(s) ? s : null;
}

export function isRollNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 60;
}

/* ---------- điểm cộng: 10 bạn điểm cao nhất mỗi lớp ---------- */

export const BONUS_TOP = 10;

export type RankInput = { learnerId: string; className: string | null; best: number; bestAt: string | null; updatedAt: string };

/**
 * Thứ hạng trong lớp theo điểm cao nhất qua các lần làm (cao hơn xếp trên);
 * bằng điểm thì ai đạt điểm đó sớm hơn xếp trên. Chỉ xếp các em đã có điểm.
 */
export function rankBest(rows: RankInput[]) {
  const byClass = new Map<string, { id: string; best: number; at: string }[]>();
  for (const r of rows) {
    if (!r.className || r.best <= 0) continue;
    byClass.set(r.className, [...(byClass.get(r.className) ?? []), { id: r.learnerId, best: r.best, at: r.bestAt ?? r.updatedAt }]);
  }
  const rank = new Map<string, number>();
  for (const list of byClass.values()) {
    list.sort((a, b) => b.best - a.best || a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
    list.forEach((x, i) => rank.set(x.id, i + 1));
  }
  return rank;
}

export function bonusReason(order: number) {
  return `Top ${BONUS_TOP} Kiểm tra nhanh ${order}`;
}
