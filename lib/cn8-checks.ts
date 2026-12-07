// Kiểm tra nhanh trước mỗi bài thực hành – Công nghệ 8, chương Vẽ kĩ thuật.
// Mỗi module gồm vài câu ngắn (chọn đáp án, điền số, ghép nối, sắp thứ tự, vẽ trên lưới)
// để giáo viên biết chắc học sinh đã hiểu bài trước khi bắt tay vào vẽ.
// File này dùng chung cho trình duyệt (chấm ngay, phản hồi) và máy chủ (kiểm tra dữ liệu).

export type Pt = [number, number];

/* ---------------------------------------------------------------- hình vẽ */
/** Kiểu nét trong hình minh hoạ. "accent" = nét tô màu để chỉ chỗ. */
export type LineK = "thick" | "thin" | "hidden" | "center" | "accent";

/** Phần tử hình vẽ, toạ độ y hướng lên (như bản vẽ kĩ thuật). */
export type FigEl =
  | { t: "line"; a: Pt; b: Pt; k?: LineK }
  | { t: "poly"; pts: Pt[]; k?: LineK; closed?: boolean; fill?: string }
  | { t: "circle"; c: Pt; r: number; k?: LineK; fill?: string }
  | { t: "arc"; c: Pt; r: number; a0: number; a1: number; k?: LineK }
  | { t: "text"; at: Pt; s: string; size?: number; anchor?: "start" | "middle" | "end"; bold?: boolean; color?: string }
  | { t: "dim"; a: Pt; b: Pt; off: number; s: string }
  | { t: "tag"; at: Pt; to: Pt; s: string };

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
export type MatchQ = Base & { type: "match"; left: Opt[]; right: string[]; answer: number[] };
/** items theo đúng thứ tự; giao diện xáo trộn trước khi hiện. */
export type OrderQ = Base & { type: "order"; items: string[] };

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
};

export type Question = ChoiceQ | MultiQ | NumberQ | MatchQ | OrderQ | GridQ;

export type CheckModule = {
  key: string;
  order: number;
  /** Bài thực hành / kiểm tra mà module này chuẩn bị. */
  practice: string;
  title: string;
  short: string;
  intro: string;
  minutes: number;
  questions: Question[];
};

export const GRID_STYLE_LABEL: Record<GridStyle, string> = {
  thick: "Nét liền đậm",
  thin: "Nét liền mảnh",
  hidden: "Nét đứt mảnh",
  center: "Nét gạch dài – chấm – mảnh",
};

/** Số lần trả lời sai thì hiện đáp án. */
export const MAX_TRIES = 2;
export const MAX_TRIES_GRID = 3;
/** Tỉ lệ câu đúng ngay lần đầu để được coi là "sẵn sàng thực hành". */
export const READY_RATIO = 0.7;

export function maxTries(q: Question) {
  return q.type === "grid" ? MAX_TRIES_GRID : MAX_TRIES;
}

export function readyThreshold(total: number) {
  return Math.ceil(total * READY_RATIO);
}

/* ---------------------------------------------------------------- helper hình */
const L = (a: Pt, b: Pt, k: LineK = "thick"): FigEl => ({ t: "line", a, b, k });
const R = (x: number, y: number, w: number, h: number, k: LineK = "thick"): FigEl => ({ t: "poly", pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true, k });
const C = (x: number, y: number, r: number, k: LineK = "thick"): FigEl => ({ t: "circle", c: [x, y], r, k });
const axH = (y: number, x0: number, x1: number, e = 4) => L([x0 - e, y], [x1 + e, y], "center");
const axV = (x: number, y0: number, y1: number, e = 4) => L([x, y0 - e], [x, y1 + e], "center");
const cross = (x: number, y: number, r: number) => [axH(y, x - r, x + r), axV(x, y - r, y + r)];
const fig = (box: [number, number, number, number], els: FigEl[], maxW?: number): Figure => ({ box, els, maxW });

// Kí hiệu cửa trên mặt bằng: đoạn tường dày 6, dài 64, lỗ cửa rộng 24 từ x = 20 đến 44.
function wallWithOpening(inner: FigEl[]): Figure {
  return fig([-2, -6, 68, 38], [
    L([0, 0], [20, 0]), L([0, 6], [20, 6]), L([44, 0], [64, 0]), L([44, 6], [64, 6]),
    L([20, 0], [20, 6]), L([44, 0], [44, 6]),
    ...inner,
  ], 150);
}
const SYM_WINDOW_1 = wallWithOpening([L([20, 0], [44, 0], "thin"), L([20, 3], [44, 3], "thin"), L([20, 6], [44, 6], "thin")]);
const SYM_WINDOW_2 = wallWithOpening([L([20, 0], [44, 0], "thin"), L([20, 2], [44, 2], "thin"), L([20, 4], [44, 4], "thin"), L([20, 6], [44, 6], "thin")]);
const SYM_DOOR_1 = wallWithOpening([L([20, 6], [20, 30], "thin"), { t: "arc", c: [20, 6], r: 24, a0: 0, a1: 90, k: "thin" }]);
const SYM_DOOR_2 = wallWithOpening([
  L([20, 6], [20, 18], "thin"), { t: "arc", c: [20, 6], r: 12, a0: 0, a1: 90, k: "thin" },
  L([44, 6], [44, 18], "thin"), { t: "arc", c: [44, 6], r: 12, a0: 90, a1: 180, k: "thin" },
]);

// Gối đỡ: đế 80 × 70 × 30, trụ Ø60 cao 40 ở chính giữa.
const GOI_TOP = (extra: FigEl[]) => fig([-8, -8, 88, 78], [R(0, 0, 80, 70), ...extra], 150);

// Khối có lỗ trụ: 70 × 40 × 50, lỗ Ø30 suốt từ trái sang phải (tâm cao 25, giữa chiều rộng).
const LO_FRONT = (extra: FigEl[]) => fig([-8, -6, 78, 56], [R(0, 0, 70, 50), ...extra], 150);

// Tấm có lỗ vuông (KTTX1 – đề A) với các nét được đánh số.
const TAM_NET = fig([-14, -20, 150, 62], [
  R(0, 0, 80, 50), R(30, 15, 20, 20), axH(25, 0, 80), axV(40, 0, 50),
  R(112, 0, 20, 50), L([112, 15], [132, 15], "hidden"), L([112, 35], [132, 35], "hidden"), axH(25, 112, 132),
  { t: "dim", a: [0, 0], b: [80, 0], off: -10, s: "80" },
  { t: "tag", at: [-8, 44], to: [0, 40], s: "1" },
  { t: "tag", at: [96, -14], to: [70, -10], s: "2" },
  { t: "tag", at: [144, 2], to: [124, 15], s: "3" },
  { t: "tag", at: [96, 36], to: [82, 25], s: "4" },
], 420);

/* ---------------------------------------------------------------- nội dung */
export const checkModules: CheckModule[] = [
  {
    key: "net-ve",
    order: 1,
    practice: "KTTX lần 1 · Vẽ các nét cơ bản",
    title: "Khổ giấy, nét vẽ và ghi kích thước",
    short: "Nét vẽ cơ bản",
    intro: "Trả lời trước khi vẽ bài KTTX lần 1. Sai thì đọc gợi ý và làm lại – cô chỉ xem em đúng ngay từ lần đầu hay chưa để biết cần nhắc lại phần nào.",
    minutes: 10,
    questions: [
      {
        id: "le", type: "choice", skill: "Khung bản vẽ",
        prompt: "Khung bản vẽ trên giấy A4: lề trái cách mép giấy bao nhiêu?",
        options: [{ text: "10 mm" }, { text: "15 mm" }, { text: "20 mm" }, { text: "25 mm" }], answer: 2,
        hint: "Lề trái rộng hơn các lề khác để còn chỗ đóng ghim.",
        explain: "Lề trái 20 mm (để đóng ghim), các lề còn lại 10 mm.",
      },
      {
        id: "khung-ten", type: "choice", skill: "Khung tên",
        prompt: "Khung tên đặt ở đâu và có kích thước bao nhiêu?",
        options: [
          { text: "Góc phải phía dưới, 140 × 32 mm" }, { text: "Góc trái phía dưới, 140 × 32 mm" },
          { text: "Góc phải phía trên, 120 × 30 mm" }, { text: "Chính giữa phía dưới, 140 × 32 mm" },
        ], answer: 0,
        hint: "Xem lại Hình 2 trong đề: khung tên nằm sát góc của khung bản vẽ.",
        explain: "Khung tên 140 × 32 mm, đặt ở góc phải phía dưới khung bản vẽ.",
      },
      {
        id: "doc-net", type: "match", skill: "Nhận biết 4 loại nét",
        prompt: "Mỗi nét được đánh số trên hình là loại nét gì?",
        fig: TAM_NET,
        left: [{ text: "Nét số 1" }, { text: "Nét số 2" }, { text: "Nét số 3" }, { text: "Nét số 4" }],
        right: ["Nét liền đậm", "Nét liền mảnh", "Nét đứt mảnh", "Nét gạch dài – chấm – mảnh"],
        answer: [0, 1, 2, 3],
        hint: "Nét đậm là đường bao thấy; đường kích thước là nét mảnh; cạnh bị che là nét đứt; đường trục có chấm.",
        explain: "1 – đường bao thấy (liền đậm) · 2 – đường kích thước (liền mảnh) · 3 – cạnh khuất của lỗ (đứt mảnh) · 4 – đường trục đối xứng (gạch dài – chấm – mảnh).",
      },
      {
        id: "cong-dung", type: "match", skill: "Công dụng của nét vẽ",
        prompt: "Ghép mỗi loại nét với công dụng của nó.",
        left: [{ text: "Nét liền đậm" }, { text: "Nét liền mảnh" }, { text: "Nét đứt mảnh" }, { text: "Nét gạch dài – chấm – mảnh" }],
        right: ["Đường bao thấy, cạnh thấy", "Đường kích thước, đường gióng", "Đường bao khuất, cạnh khuất", "Đường tâm, đường trục đối xứng"],
        answer: [0, 1, 2, 3],
        hint: "Nét nào vẽ hình dạng nhìn thấy được? Nét nào dùng khi ghi kích thước?",
        explain: "Liền đậm: bao thấy · Liền mảnh: kích thước, gióng · Đứt mảnh: bao khuất · Gạch chấm: tâm, trục.",
      },
      {
        id: "ghi-kt", type: "multi", skill: "Quy định ghi kích thước",
        prompt: "Chọn TẤT CẢ các cách ghi kích thước ĐÚNG quy định.",
        options: [
          { text: "Ghi “80”, không ghi đơn vị mm" },
          { text: "Ghi “80 mm”" },
          { text: "Đường gióng kẻ vượt qua đường kích thước 2 – 4 mm" },
          { text: "Đường kích thước vẽ bằng nét liền đậm" },
          { text: "Chữ số kích thước đứng ghi bên trái đường kích thước, đọc từ dưới lên" },
        ],
        answer: [0, 2, 4],
        hint: "Có 3 cách đúng. Đường kích thước có phải đường bao không?",
        explain: "Không ghi đơn vị (mặc định là mm); đường gióng vượt đường kích thước 2 – 4 mm; đường kích thước là nét liền mảnh; số đứng ghi bên trái.",
      },
      {
        id: "truc", type: "choice", skill: "Đường trục",
        prompt: "Đường trục đối xứng phải kẻ vượt ra ngoài đường bao của hình khoảng bao nhiêu?",
        options: [{ text: "Không vượt ra ngoài" }, { text: "1 mm" }, { text: "3 – 5 mm" }, { text: "10 – 15 mm" }], answer: 2,
        hint: "Vượt ra một chút để nhìn rõ là đường trục, nhưng không quá dài.",
        explain: "Đường trục, đường tâm kẻ vượt ra ngoài đường bao 3 – 5 mm.",
      },
      {
        id: "ti-le", type: "number", skill: "Tỉ lệ bản vẽ",
        prompt: "Một chi tiết dài 80 mm, vẽ theo tỉ lệ 1:2. Trên bản vẽ, đoạn đó dài bao nhiêu mm?",
        answer: 40, unit: "mm",
        hint: "Tỉ lệ 1:2 là thu nhỏ: kích thước trên bản vẽ bằng một nửa kích thước thật.",
        explain: "1:2 → 80 : 2 = 40 mm. Con số ghi kích thước trên bản vẽ vẫn là 80.",
      },
      {
        id: "ve-tam", type: "grid", skill: "Vẽ đúng loại nét",
        prompt: "Vẽ lại hình bên trái của TẤM CÓ LỖ VUÔNG (80 × 50, lỗ vuông 20 × 20 ở chính giữa). Mỗi ô = 5 mm. Chọn đúng loại nét rồi bấm 2 điểm để kẻ. Nhớ vẽ 2 đường trục vượt ra ngoài hình 1 ô.",
        img: { src: "/cong-nghe-8/k1a.png", alt: "Hình mẫu tấm có lỗ vuông", maxW: 420 },
        cols: 20, rows: 14, cellLabel: "1 ô = 5 mm",
        tools: ["thick", "thin", "hidden", "center"],
        expect: [
          { k: "thick", a: [2, 2], b: [18, 2] }, { k: "thick", a: [18, 2], b: [18, 12] }, { k: "thick", a: [18, 12], b: [2, 12] }, { k: "thick", a: [2, 12], b: [2, 2] },
          { k: "thick", a: [8, 5], b: [12, 5] }, { k: "thick", a: [12, 5], b: [12, 9] }, { k: "thick", a: [12, 9], b: [8, 9] }, { k: "thick", a: [8, 9], b: [8, 5] },
          { k: "center", a: [2, 7], b: [18, 7] }, { k: "center", a: [1, 7], b: [2, 7], opt: true }, { k: "center", a: [18, 7], b: [19, 7], opt: true },
          { k: "center", a: [10, 2], b: [10, 12] }, { k: "center", a: [10, 1], b: [10, 2], opt: true }, { k: "center", a: [10, 12], b: [10, 13], opt: true },
        ],
        hint: "Hình gồm 2 hình chữ nhật nét liền đậm (16 × 10 ô và 4 × 4 ô ở giữa) và 2 đường trục gạch chấm qua tâm.",
        explain: "Đường bao ngoài và lỗ vuông: nét liền đậm. Hai đường trục ngang, đứng qua tâm: nét gạch dài – chấm – mảnh, vượt ra ngoài 3 – 5 mm (1 ô).",
      },
    ],
  },
  {
    key: "goi-do",
    order: 2,
    practice: "KTTX lần 2 · Hình chiếu của gối đỡ",
    title: "Ba hình chiếu vuông góc – Gối đỡ",
    short: "Hình chiếu vuông góc",
    intro: "Làm trước bài KTTX lần 2. Có thể mở mô phỏng “Hình chiếu vuông góc 3D”, chọn Gối đỡ để quan sát lại.",
    minutes: 10,
    questions: [
      {
        id: "huong", type: "match", skill: "Hướng chiếu",
        prompt: "Mỗi hình chiếu có hướng chiếu như thế nào?",
        left: [{ text: "Hình chiếu đứng" }, { text: "Hình chiếu bằng" }, { text: "Hình chiếu cạnh" }],
        right: ["Từ trước tới", "Từ trên xuống", "Từ trái sang"],
        answer: [0, 1, 2],
        hint: "Bấm ① ② ③ trong mô phỏng để nhìn theo từng hướng.",
        explain: "Đứng: từ trước tới · Bằng: từ trên xuống · Cạnh: từ trái sang.",
      },
      {
        id: "vi-tri", type: "choice", skill: "Vị trí các hình chiếu",
        prompt: "Trên bản vẽ, hình chiếu bằng và hình chiếu cạnh đặt ở đâu so với hình chiếu đứng?",
        options: [
          { text: "Bằng ở dưới, cạnh ở bên phải" }, { text: "Bằng ở trên, cạnh ở bên trái" },
          { text: "Bằng ở bên phải, cạnh ở dưới" }, { text: "Đặt ở đâu cũng được" },
        ], answer: 0,
        hint: "Nhớ lúc mở các mặt phẳng chiếu: mặt phẳng chiếu bằng mở xuống, mặt phẳng chiếu cạnh mở sang phải.",
        explain: "Hình chiếu bằng ở dưới hình chiếu đứng, hình chiếu cạnh ở bên phải hình chiếu đứng.",
      },
      {
        id: "kich-thuoc", type: "match", skill: "Kích thước trên từng hình chiếu",
        prompt: "Mỗi hình chiếu thể hiện được hai kích thước nào của vật?",
        left: [{ text: "Hình chiếu đứng" }, { text: "Hình chiếu bằng" }, { text: "Hình chiếu cạnh" }],
        right: ["Chiều dài và chiều cao", "Chiều dài và chiều rộng", "Chiều rộng và chiều cao"],
        answer: [0, 1, 2],
        hint: "Nhìn từ trước tới thì không thấy được chiều sâu (chiều rộng) của vật.",
        explain: "Đứng: dài × cao · Bằng: dài × rộng · Cạnh: rộng × cao.",
      },
      {
        id: "hc-bang", type: "choice", skill: "Nhận ra hình chiếu bằng",
        prompt: "Hình nào là hình chiếu bằng ĐÚNG của gối đỡ?",
        img: { src: "/cong-nghe-8/k2b-iso.png", alt: "Gối đỡ: đế 80 × 70 × 30, khối trụ Ø60 cao 40", maxW: 400 },
        options: [
          { fig: GOI_TOP([R(10, 15, 60, 40)]) },
          { fig: GOI_TOP([C(40, 35, 30), ...cross(40, 35, 30)]) },
          { fig: fig([-8, -8, 88, 78], [C(40, 35, 30), ...cross(40, 35, 30)], 150) },
          { fig: GOI_TOP([C(40, 35, 30)]) },
        ],
        answer: 1,
        hint: "Từ trên nhìn xuống, khối trụ thành hình gì? Đừng quên đường tâm của hình tròn.",
        explain: "Nhìn từ trên xuống: đế là hình chữ nhật 80 × 70, khối trụ là hình tròn Ø60, có 2 đường tâm vuông góc (nét gạch chấm).",
      },
      {
        id: "cao", type: "number", skill: "Đọc kích thước",
        prompt: "Trên hình chiếu đứng, gối đỡ cao tất cả bao nhiêu mm?",
        img: { src: "/cong-nghe-8/k2b-iso.png", alt: "Gối đỡ có kích thước", maxW: 400 },
        answer: 70, unit: "mm",
        hint: "Cộng chiều cao của đế với chiều cao của khối trụ.",
        explain: "30 (đế) + 40 (khối trụ) = 70 mm.",
      },
      {
        id: "rong-canh", type: "number", skill: "Đọc kích thước",
        prompt: "Trên hình chiếu cạnh, phần đế là hình chữ nhật. Hình chữ nhật đó rộng bao nhiêu mm (theo chiều ngang của hình chiếu cạnh)?",
        answer: 70, unit: "mm",
        hint: "Hình chiếu cạnh thể hiện chiều rộng và chiều cao. Chiều rộng của đế là bao nhiêu?",
        explain: "Hình chiếu cạnh thể hiện chiều rộng: đế rộng 70 mm (chiều dài 80 chỉ thấy ở hình chiếu đứng và bằng).",
      },
      {
        id: "ve-dung", type: "grid", skill: "Vẽ hình chiếu đứng",
        prompt: "Vẽ HÌNH CHIẾU ĐỨNG của gối đỡ. Mỗi ô = 5 mm. Đừng quên đường trục của khối trụ (vượt ra 1 ô).",
        img: { src: "/cong-nghe-8/k2b-iso.png", alt: "Gối đỡ có kích thước", maxW: 360 },
        cols: 20, rows: 18, cellLabel: "1 ô = 5 mm",
        tools: ["thick", "thin", "hidden", "center"],
        expect: [
          { k: "thick", a: [2, 2], b: [18, 2] }, { k: "thick", a: [18, 2], b: [18, 8] }, { k: "thick", a: [2, 8], b: [18, 8] }, { k: "thick", a: [2, 2], b: [2, 8] },
          { k: "thick", a: [4, 8], b: [4, 16] }, { k: "thick", a: [16, 8], b: [16, 16] }, { k: "thick", a: [4, 16], b: [16, 16] },
          { k: "center", a: [10, 8], b: [10, 16] }, { k: "center", a: [10, 7], b: [10, 8], opt: true }, { k: "center", a: [10, 16], b: [10, 17], opt: true },
        ],
        hint: "Đế: hình chữ nhật 16 × 6 ô. Khối trụ nhìn từ trước là hình chữ nhật 12 × 8 ô đặt chính giữa phía trên. Trục ở giữa: nét gạch chấm.",
        explain: "Đế 80 × 30 và khối trụ 60 × 40 (nhìn từ trước thành hình chữ nhật) – nét liền đậm. Đường trục của khối trụ – nét gạch dài – chấm – mảnh.",
      },
    ],
  },
  {
    key: "lo-tru",
    order: 3,
    practice: "KTTX lần 3 · Hình chiếu có cạnh khuất",
    title: "Hình chiếu có cạnh khuất – Khối có lỗ trụ",
    short: "Cạnh khuất",
    intro: "Làm trước bài KTTX lần 3. Mở mô phỏng, chọn Khối có lỗ trụ và bật “Nhìn xuyên vật thể” nếu cần quan sát lại.",
    minutes: 10,
    questions: [
      {
        id: "net-khuat", type: "choice", skill: "Nét vẽ cạnh khuất",
        prompt: "Cạnh bị che khuất (không nhìn thấy) được vẽ bằng nét gì?",
        options: [{ text: "Nét liền đậm" }, { text: "Nét liền mảnh" }, { text: "Nét đứt mảnh" }, { text: "Không vẽ" }], answer: 2,
        hint: "Cạnh khuất vẫn phải vẽ để người đọc biết bên trong có lỗ.",
        explain: "Cạnh khuất, đường bao khuất: nét đứt mảnh.",
      },
      {
        id: "thay-tron", type: "choice", skill: "Hình chiếu của lỗ",
        prompt: "Lỗ Ø30 khoan suốt từ trái sang phải. Trên hình chiếu nào lỗ hiện ra là một đường tròn?",
        img: { src: "/cong-nghe-8/k3-iso.png", alt: "Khối có lỗ trụ 70 × 40 × 50, lỗ Ø30", maxW: 400 },
        options: [{ text: "Hình chiếu đứng" }, { text: "Hình chiếu bằng" }, { text: "Hình chiếu cạnh" }, { text: "Cả ba hình chiếu" }], answer: 2,
        hint: "Đường tròn hiện ra khi em nhìn thẳng vào miệng lỗ. Miệng lỗ ở mặt nào?",
        explain: "Miệng lỗ ở mặt bên trái, nhìn từ trái sang (hình chiếu cạnh) thấy đường tròn Ø30.",
      },
      {
        id: "o-dau-net-dut", type: "multi", skill: "Hình chiếu có nét đứt",
        prompt: "Trên những hình chiếu nào lỗ được vẽ bằng nét đứt? (chọn tất cả)",
        options: [{ text: "Hình chiếu đứng" }, { text: "Hình chiếu bằng" }, { text: "Hình chiếu cạnh" }], answer: [0, 1],
        hint: "Nhìn từ trước và từ trên, lỗ có bị vật che không?",
        explain: "Nhìn từ trước và từ trên, lỗ nằm bên trong vật nên bị che → 2 nét đứt. Nhìn từ trái thấy miệng lỗ → đường tròn nét liền đậm.",
      },
      {
        id: "hc-dung", type: "choice", skill: "Nhận ra hình chiếu đúng",
        prompt: "Hình nào là hình chiếu đứng ĐÚNG của khối có lỗ trụ?",
        img: { src: "/cong-nghe-8/k3-iso.png", alt: "Khối có lỗ trụ", maxW: 400 },
        options: [
          { fig: LO_FRONT([L([0, 10], [70, 10]), L([0, 40], [70, 40]), axH(25, 0, 70)]) },
          { fig: LO_FRONT([C(35, 25, 15), ...cross(35, 25, 15)]) },
          { fig: LO_FRONT([L([0, 10], [70, 10], "hidden"), L([0, 40], [70, 40], "hidden"), axH(25, 0, 70)]) },
          { fig: LO_FRONT([L([0, 10], [70, 10], "hidden"), L([0, 40], [70, 40], "hidden")]) },
        ],
        answer: 2,
        hint: "Lỗ bị che nên dùng nét gì? Lỗ tròn thì phải có thêm đường nào?",
        explain: "Hai đường bao của lỗ (cao 10 và 40) là nét đứt; đường trục của lỗ là nét gạch dài – chấm – mảnh.",
      },
      {
        id: "khoang-cach", type: "number", skill: "Vị trí nét đứt",
        prompt: "Trên hình chiếu đứng, nét đứt phía dưới cách đáy vật bao nhiêu mm? (tâm lỗ cao 25 mm, lỗ Ø30)",
        answer: 10, unit: "mm",
        hint: "Bán kính lỗ bằng một nửa đường kính. Lấy độ cao tâm trừ bán kính.",
        explain: "Bán kính 15 → 25 − 15 = 10 mm. Nét đứt phía trên ở 25 + 15 = 40 mm.",
      },
      {
        id: "ve-bang", type: "grid", skill: "Vẽ hình chiếu bằng có cạnh khuất",
        prompt: "Vẽ HÌNH CHIẾU BẰNG của khối có lỗ trụ (70 × 40, lỗ Ø30 ở giữa chiều rộng). Mỗi ô = 5 mm.",
        img: { src: "/cong-nghe-8/k3-iso.png", alt: "Khối có lỗ trụ", maxW: 360 },
        cols: 18, rows: 12, cellLabel: "1 ô = 5 mm",
        tools: ["thick", "thin", "hidden", "center"],
        expect: [
          { k: "thick", a: [2, 2], b: [16, 2] }, { k: "thick", a: [16, 2], b: [16, 10] }, { k: "thick", a: [16, 10], b: [2, 10] }, { k: "thick", a: [2, 10], b: [2, 2] },
          { k: "hidden", a: [2, 3], b: [16, 3] }, { k: "hidden", a: [2, 9], b: [16, 9] },
          { k: "center", a: [2, 6], b: [16, 6] }, { k: "center", a: [1, 6], b: [2, 6], opt: true }, { k: "center", a: [16, 6], b: [17, 6], opt: true },
        ],
        hint: "Bao ngoài 14 × 8 ô. Lỗ Ø30 nằm giữa chiều rộng 40: hai nét đứt cách mép 5 mm (1 ô). Trục lỗ ở giữa.",
        explain: "Đường bao 70 × 40: liền đậm. Hai đường bao khuất của lỗ (cách mép 5 mm): nét đứt. Trục lỗ ở giữa: gạch chấm, vượt ra ngoài 1 ô.",
      },
    ],
  },
  {
    key: "mat-bang-phong",
    order: 4,
    practice: "Bài giữa kì · Mặt bằng một phòng (1:50)",
    title: "Đọc phiếu đo và vẽ mặt bằng một phòng",
    short: "Mặt bằng 1 phòng",
    intro: "Làm trước bài giữa kì. Phiếu đo trong đề là hình vẽ tay, không theo tỉ lệ – em phải dùng con số đo, đổi sang tỉ lệ 1:50.",
    minutes: 12,
    questions: [
      {
        id: "1m", type: "number", skill: "Tỉ lệ 1:50",
        prompt: "Ở tỉ lệ 1:50, 1 m (1000 mm) thật vẽ trên giấy dài bao nhiêu mm?",
        answer: 20, unit: "mm",
        hint: "Chia kích thước thật cho 50.",
        explain: "1000 : 50 = 20 mm (tức 2 cm).",
      },
      {
        id: "tuong", type: "number", skill: "Tỉ lệ 1:50",
        prompt: "Tường dày 200 mm. Ở tỉ lệ 1:50, độ dày tường trên giấy là bao nhiêu mm?",
        answer: 4, unit: "mm",
        hint: "200 chia cho 50.",
        explain: "200 : 50 = 4 mm.",
      },
      {
        id: "phu-bi", type: "number", skill: "Từ lọt lòng ra phủ bì",
        prompt: "Phiếu đo ghi phòng đọc sách lọt lòng (đo bên trong) dài 3000, tường dày 200. Kích thước phủ bì (tính cả 2 tường) của chiều dài là bao nhiêu mm?",
        img: { src: "/cong-nghe-8/gkdemo-survey.png", alt: "Phiếu đo phòng đọc sách (vẽ tay, không theo tỉ lệ)", maxW: 520 },
        answer: 3400, unit: "mm",
        hint: "Phủ bì = lọt lòng + tường bên trái + tường bên phải.",
        explain: "3000 + 200 + 200 = 3400 mm.",
      },
      {
        id: "doi-phu-bi", type: "number", skill: "Tỉ lệ 1:50",
        prompt: "Chiều dài phủ bì 3400 mm. Vẽ ở tỉ lệ 1:50 thì dài bao nhiêu mm trên giấy?",
        answer: 68, unit: "mm",
        hint: "3400 : 50 = ?",
        explain: "3400 : 50 = 68 mm. Chiều rộng 3100 → 62 mm.",
      },
      {
        id: "do-tren-hinh", type: "choice", skill: "Đọc phiếu đo",
        prompt: "Hình trên phiếu đo vẽ tay, KHÔNG theo tỉ lệ. Để vẽ đúng, em lấy kích thước bằng cách nào?",
        options: [
          { text: "Dùng thước đo trên hình rồi nhân lên" },
          { text: "Dùng các con số ghi trên phiếu, rồi chia cho 50" },
          { text: "Ước lượng bằng mắt cho giống hình" },
        ], answer: 1,
        hint: "Hình vẽ tay có thể méo, chỉ có con số là chính xác.",
        explain: "Chỉ dùng con số đo được (kích thước thật), đổi sang tỉ lệ 1:50. Đo trên hình vẽ tay sẽ sai.",
      },
      {
        id: "ki-hieu", type: "match", skill: "Kí hiệu cửa",
        prompt: "Mỗi kí hiệu sau là gì?",
        left: [{ fig: SYM_DOOR_1 }, { fig: SYM_WINDOW_2 }, { fig: SYM_WINDOW_1 }, { fig: SYM_DOOR_2 }],
        right: ["Cửa đi một cánh", "Cửa sổ kép", "Cửa sổ đơn", "Cửa đi đơn hai cánh"],
        answer: [0, 1, 2, 3],
        hint: "Cửa đi có cung tròn (đường mở cánh). Cửa sổ đơn có 3 nét, cửa sổ kép có 4 nét.",
        explain: "Cửa đi: cánh cửa + cung mở. Cửa sổ đơn: 3 nét song song; cửa sổ kép: 4 nét.",
      },
      {
        id: "con-so", type: "choice", skill: "Ghi kích thước bản vẽ nhà",
        prompt: "Trên bản vẽ mặt bằng tỉ lệ 1:50, con số ghi cho chiều dài phòng là:",
        options: [{ text: "68 (kích thước trên giấy)" }, { text: "3400 (kích thước thật, mm)" }, { text: "340 cm" }, { text: "3,4 m" }], answer: 1,
        hint: "Bản vẽ ở tỉ lệ nào thì con số kích thước cũng như nhau.",
        explain: "Luôn ghi kích thước thật, đơn vị mm, không ghi đơn vị: 3400.",
      },
      {
        id: "ve-tuong", type: "grid", skill: "Vẽ tường và chừa lỗ cửa",
        prompt: "Phòng lọt lòng 3000 × 2000, tường dày 200. Mỗi ô = 200 mm thật. Vẽ 2 nét liền đậm của tường bao (trong và ngoài) và chừa lỗ cửa đi rộng 800 ở tường dưới, cách góc trong bên trái 400 (vẽ cả 2 nét chặn hai bên lỗ cửa).",
        cols: 19, rows: 14, cellLabel: "1 ô = 200 mm",
        tools: ["thick", "thin"],
        expect: [
          { k: "thick", a: [1, 13], b: [18, 13] }, { k: "thick", a: [2, 12], b: [17, 12] },
          { k: "thick", a: [1, 1], b: [1, 13] }, { k: "thick", a: [2, 2], b: [2, 12] },
          { k: "thick", a: [18, 1], b: [18, 13] }, { k: "thick", a: [17, 2], b: [17, 12] },
          { k: "thick", a: [1, 1], b: [4, 1] }, { k: "thick", a: [2, 2], b: [4, 2] },
          { k: "thick", a: [8, 1], b: [18, 1] }, { k: "thick", a: [8, 2], b: [17, 2] },
          { k: "thick", a: [4, 1], b: [4, 2] }, { k: "thick", a: [8, 1], b: [8, 2] },
        ],
        hint: "Lọt lòng 3000 × 2000 = 15 × 10 ô; tường dày 1 ô nên bao ngoài 17 × 12 ô. Lỗ cửa: 800 = 4 ô, bắt đầu cách góc trong 400 = 2 ô.",
        explain: "Nét trong: 15 × 10 ô; nét ngoài: 17 × 12 ô. Ở tường dưới, bỏ trống 4 ô (từ ô thứ 2 tính từ góc trong) và kẻ 2 nét chặn ngang tường ở hai bên lỗ cửa.",
      },
    ],
  },
  {
    key: "ban-ve-nha",
    order: 5,
    practice: "Bài cuối kì · Bản vẽ nhà một tầng (1:100)",
    title: "Bản vẽ nhà một tầng và đồ đạc",
    short: "Bản vẽ nhà",
    intro: "Làm trước khi phác thảo bài cuối kì. Bản vẽ nhà ở tỉ lệ 1:100 và phải có đồ đạc chính.",
    minutes: 12,
    questions: [
      {
        id: "nha-dai", type: "number", skill: "Tỉ lệ 1:100",
        prompt: "Ngôi nhà dài 9000 mm. Ở tỉ lệ 1:100, chiều dài đó vẽ trên giấy là bao nhiêu mm?",
        answer: 90, unit: "mm",
        hint: "Chia cho 100.",
        explain: "9000 : 100 = 90 mm.",
      },
      {
        id: "tuong-ngan", type: "number", skill: "Tỉ lệ 1:100",
        prompt: "Tường ngăn dày 100 mm. Ở tỉ lệ 1:100, vẽ dày bao nhiêu mm?",
        answer: 1, unit: "mm",
        hint: "100 : 100.",
        explain: "100 : 100 = 1 mm (tường bao 200 → 2 mm).",
      },
      {
        id: "giuong", type: "number", skill: "Kích thước đồ đạc",
        prompt: "Giường đôi 1600 × 2000. Ở tỉ lệ 1:100, cạnh dài 2000 của giường vẽ dài bao nhiêu mm?",
        img: { src: "/cong-nghe-8/ck-furn.png", alt: "Kí hiệu và kích thước thật của đồ đạc", maxW: 560 },
        answer: 20, unit: "mm",
        hint: "Đồ đạc cũng vẽ đúng tỉ lệ như tường: chia cho 100.",
        explain: "2000 : 100 = 20 mm; cạnh 1600 → 16 mm.",
      },
      {
        id: "bat-buoc", type: "multi", skill: "Yêu cầu đồ đạc",
        prompt: "Bài cuối kì BẮT BUỘC vẽ những đồ đạc nào? (chọn tất cả)",
        options: [
          { text: "Giường trong mỗi phòng ngủ" }, { text: "Sofa và bàn trà ở phòng khách" },
          { text: "Bệ xí và chậu rửa trong mỗi nhà vệ sinh" }, { text: "Tủ lạnh" }, { text: "Cây cảnh" },
        ], answer: [0, 1, 2],
        hint: "Có 3 nhóm đồ đạc bắt buộc, ứng với 3 loại phòng.",
        explain: "Bắt buộc: giường (phòng ngủ), sofa + bàn trà (phòng khách), bệ xí + chậu rửa (nhà vệ sinh). Đồ khác có thể vẽ thêm.",
      },
      {
        id: "net-do-dac", type: "choice", skill: "Nét vẽ đồ đạc",
        prompt: "Đồ đạc trên mặt bằng vẽ bằng nét gì?",
        options: [{ text: "Nét liền đậm như tường" }, { text: "Nét liền mảnh" }, { text: "Nét đứt mảnh" }, { text: "Tô đen kín" }], answer: 1,
        hint: "Tường mới là bộ phận cần nổi bật nhất.",
        explain: "Đồ đạc vẽ bằng nét liền mảnh để tường (nét đậm) vẫn nổi bật.",
      },
      {
        id: "doc-ban-ve", type: "order", skill: "Trình tự đọc bản vẽ nhà",
        prompt: "Sắp xếp đúng trình tự đọc bản vẽ nhà (bấm lần lượt).",
        items: ["Khung tên", "Hình biểu diễn", "Kích thước", "Các bộ phận"],
        hint: "Bắt đầu từ chỗ ghi tên ngôi nhà và tỉ lệ.",
        explain: "Khung tên → Hình biểu diễn → Kích thước → Các bộ phận (Bảng 5.2 – SGK).",
      },
      {
        id: "o-li", type: "number", skill: "Phác thảo trên giấy ô li",
        prompt: "Phác thảo trên giấy ô li, mỗi ô = 500 mm. Phòng khách dài 4000 mm chiếm bao nhiêu ô?",
        answer: 8, unit: "ô",
        hint: "4000 : 500.",
        explain: "4000 : 500 = 8 ô.",
      },
      {
        id: "dat-giuong", type: "grid", skill: "Bố trí đồ đạc",
        prompt: "Phòng ngủ lọt lòng 3200 × 3000 (đã vẽ tường), mỗi ô = 200 mm. Vẽ giường đôi 1600 × 2000: đầu giường sát tường trên, giường nằm chính giữa chiều ngang phòng. Chọn đúng loại nét.",
        cols: 18, rows: 17, cellLabel: "1 ô = 200 mm",
        tools: ["thick", "thin"],
        guide: [
          { k: "thick", a: [0, 0], b: [18, 0] }, { k: "thick", a: [18, 0], b: [18, 17] }, { k: "thick", a: [18, 17], b: [0, 17] }, { k: "thick", a: [0, 17], b: [0, 0] },
          { k: "thick", a: [1, 1], b: [17, 1] }, { k: "thick", a: [17, 1], b: [17, 16] }, { k: "thick", a: [17, 16], b: [1, 16] }, { k: "thick", a: [1, 16], b: [1, 1] },
        ],
        expect: [
          { k: "thin", a: [5, 6], b: [13, 6] }, { k: "thin", a: [5, 6], b: [5, 16] }, { k: "thin", a: [13, 6], b: [13, 16] },
          { k: "thin", a: [5, 16], b: [13, 16], opt: true },
        ],
        hint: "1600 = 8 ô, 2000 = 10 ô. Phòng rộng 16 ô nên giường cách mỗi tường bên 4 ô.",
        explain: "Giường 8 × 10 ô, cách tường trái và phải 4 ô, đầu giường sát tường trên; vẽ bằng nét liền mảnh.",
      },
    ],
  },
];

export function getCheckModule(key: string) {
  return checkModules.find((m) => m.key === key) ?? null;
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

export function gradeGrid(q: GridQ, drawn: DrawnSeg[]): GridVerdict {
  const student = new Map<string, GridStyle>();
  for (const [x1, y1, x2, y2, k] of drawn) for (const u of unitsOf([x1, y1], [x2, y2])) student.set(u, k);
  const req = new Map<string, GridStyle>();
  const opt = new Map<string, GridStyle>();
  for (const s of q.expect) for (const u of unitsOf(s.a, s.b)) (s.opt ? opt : req).set(u, s.k);
  for (const s of q.guide ?? []) for (const u of unitsOf(s.a, s.b)) if (!req.has(u) && !opt.has(u)) opt.set(u, s.k);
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
    else if (o !== k && !(q.guide ?? []).some((g) => unitsOf(g.a, g.b).includes(u))) wrongStyle++;
  }
  return { ok: missing === 0 && extra === 0 && wrongStyle === 0, missing, extra, wrongStyle };
}

function sameSet(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  const x = [...a].sort((p, q) => p - q), y = [...b].sort((p, q) => p - q);
  return x.every((v, i) => v === y[i]);
}

/** Câu trả lời đã đủ để bấm "Kiểm tra" chưa. */
export function isAnswerComplete(q: Question, v: unknown): boolean {
  switch (q.type) {
    case "choice": return typeof v === "number";
    case "multi": return Array.isArray(v) && v.length > 0;
    case "number": return typeof v === "number" && Number.isFinite(v);
    case "match": return Array.isArray(v) && v.length === q.left.length && v.every((x) => typeof x === "number" && x >= 0);
    case "order": return Array.isArray(v) && v.length === q.items.length;
    case "grid": return Array.isArray(v) && v.length > 0;
  }
}

export function gradeAnswer(q: Question, v: unknown): boolean {
  switch (q.type) {
    case "choice": return v === q.answer;
    case "multi": return Array.isArray(v) && sameSet(v as number[], q.answer);
    case "number": return typeof v === "number" && Math.abs(v - q.answer) <= (q.tol ?? 0) + 1e-9;
    case "match": return Array.isArray(v) && v.length === q.answer.length && v.every((x, i) => x === q.answer[i]);
    case "order": return Array.isArray(v) && v.length === q.items.length && v.every((x, i) => x === i);
    case "grid": return Array.isArray(v) && gradeGrid(q, v as DrawnSeg[]).ok;
  }
}

/** Câu trả lời dạng chữ ngắn gọn, để thống kê câu sai hay gặp. */
export function describeAnswer(q: Question, v: unknown): string {
  const optLabel = (i: number) => String.fromCharCode(65 + i);
  switch (q.type) {
    case "choice": return typeof v === "number" ? (q.options[v]?.text ? `${optLabel(v)}. ${q.options[v].text}` : `Hình ${optLabel(v)}`) : "";
    case "multi": return Array.isArray(v) ? (v as number[]).slice().sort().map(optLabel).join(", ") : "";
    case "number": return typeof v === "number" ? `${v}${q.unit ? " " + q.unit : ""}` : "";
    case "match": return Array.isArray(v) ? (v as number[]).map((x, i) => `${i + 1}→${q.right[x] ?? "?"}`).join(" · ") : "";
    case "order": return Array.isArray(v) ? (v as number[]).map((x) => q.items[x]).join(" → ") : "";
    case "grid": {
      if (!Array.isArray(v)) return "";
      const g = gradeGrid(q, v as DrawnSeg[]);
      const parts = [g.missing ? `thiếu ${g.missing}` : "", g.wrongStyle ? `sai nét ${g.wrongStyle}` : "", g.extra ? `thừa ${g.extra}` : ""].filter(Boolean);
      return parts.length ? parts.join(", ") + " (đoạn 1 ô)" : "đúng";
    }
  }
}

/* ---------------------------------------------------------------- lưu trữ */
export type ItemRecord = {
  /** Câu trả lời lần đầu (đã rút gọn thành chữ) và kết quả lần đầu. */
  first: string;
  firstOk: boolean;
  tries: number;
  ok: boolean;
  revealed: boolean;
};
export type AttemptItems = Record<string, ItemRecord>;

export function summarizeItems(mod: CheckModule, items: AttemptItems) {
  let answered = 0, firstCorrect = 0, solved = 0;
  for (const q of mod.questions) {
    const r = items[q.id];
    if (!r || r.tries < 1) continue;
    answered++;
    if (r.firstOk) firstCorrect++;
    if (r.ok || r.revealed) solved++;
  }
  return { answered, firstCorrect, solved, total: mod.questions.length };
}

/** Làm sạch dữ liệu gửi lên từ trình duyệt. */
export function sanitizeItems(mod: CheckModule, raw: unknown): AttemptItems | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: AttemptItems = {};
  for (const q of mod.questions) {
    const r = (raw as Record<string, unknown>)[q.id];
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const tries = Math.max(0, Math.min(50, Math.floor(Number(o.tries) || 0)));
    if (!tries) continue;
    out[q.id] = {
      first: String(o.first ?? "").slice(0, 300),
      firstOk: o.firstOk === true,
      tries,
      ok: o.ok === true,
      revealed: o.revealed === true,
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
