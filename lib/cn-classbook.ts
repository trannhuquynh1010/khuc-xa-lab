// Sổ lớp Công nghệ 6 và Công nghệ 8: điểm danh mỗi tuần một tiết và điểm tích cực.
// Dùng chung cho máy chủ và trình duyệt, không chứa dữ liệu học sinh.

// Lớp lấy từ taughtClasses (lib/student-types), danh sách học sinh từ bảng students chung.
export const CB_SUBJECTS = [
  { key: "cn8", label: "Công nghệ 8", classes: ["8A1", "8A2", "8A3", "8A4", "8A5"] },
  { key: "cn6", label: "Công nghệ 6", classes: ["6A6", "6A7", "6A8", "6A9", "6A10"] },
] as const;

export const CB_CLASSES: readonly string[] = CB_SUBJECTS.flatMap((s) => [...s.classes]);

export function isCbClass(value: unknown): value is string {
  return typeof value === "string" && CB_CLASSES.includes(value);
}

/** Thứ Hai của tuần học 1, năm học 2026–2027. */
const WEEK1_MONDAY_UTC = Date.UTC(2026, 7, 3);
const DAY = 86_400_000;

/** Tuần 23 → 43, bỏ tuần 27–28 (nghỉ Tết). */
export const CB_SKIPPED_WEEKS = [27, 28] as const;
export const CB_WEEKS: readonly number[] = Array.from({ length: 21 }, (_, i) => 23 + i).filter(
  (w) => !(CB_SKIPPED_WEEKS as readonly number[]).includes(w),
);

export function isCbWeek(value: unknown): value is number {
  return typeof value === "number" && CB_WEEKS.includes(value);
}

function ddmm(ms: number) {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function weekRange(week: number) {
  const start = WEEK1_MONDAY_UTC + (week - 1) * 7 * DAY;
  return { from: ddmm(start), to: ddmm(start + 6 * DAY) };
}

/** Số tuần học chứa ngày hôm nay (giờ Việt Nam). */
export function schoolWeekOf(date = new Date()) {
  const vn = date.getTime() + 7 * 3600_000;
  const todayUtc = Date.UTC(new Date(vn).getUTCFullYear(), new Date(vn).getUTCMonth(), new Date(vn).getUTCDate());
  return Math.floor((todayUtc - WEEK1_MONDAY_UTC) / (7 * DAY)) + 1;
}

/** Buổi học mặc định: tuần hiện tại, hoặc buổi gần nhất sắp tới / vừa qua. */
export function defaultWeek(date = new Date()) {
  const now = schoolWeekOf(date);
  if (CB_WEEKS.includes(now)) return now;
  const next = CB_WEEKS.find((w) => w > now);
  return next ?? CB_WEEKS[CB_WEEKS.length - 1];
}

// ---------- Điểm danh ----------

export type AttendStatus = "P" | "L" | "A";

export const ATTEND: Record<AttendStatus, { label: string; short: string; tone: string }> = {
  P: { label: "Có mặt", short: "✓", tone: "ok" },
  L: { label: "Đi trễ", short: "T", tone: "late" },
  A: { label: "Vắng", short: "V", tone: "abs" },
};

export const ATTEND_ORDER: AttendStatus[] = ["P", "L", "A"];

export function isAttendStatus(value: unknown): value is AttendStatus {
  return value === "P" || value === "L" || value === "A";
}

// ---------- Điểm tích cực (theo file Phys_9H04) ----------

export const POINT_PRESETS = [
  { delta: 1, reason: "Hoàn thành tốt nhiệm vụ" },
  { delta: 1, reason: "Phát biểu / hỗ trợ nhóm" },
  { delta: 2, reason: "Sản phẩm nổi bật" },
  { delta: -1, reason: "Nhắc nhở" },
  { delta: -2, reason: "Thiếu chuẩn bị / chưa hoàn thành" },
] as const;

/** 10 điểm tích cực quy ra 1 điểm chính thức. Cô tự nhập số điểm đem đổi (không cần đủ 10). */
export const REDEEM_COST = 10;
export const REDEEM_LIMIT = 999;

/** Số điểm tích cực đem đổi → điểm chính thức, viết kiểu Việt Nam (0,7). */
export function officialOf(points: number) {
  return (Math.round((points / REDEEM_COST) * 100) / 100).toLocaleString("vi-VN");
}

export type PointKind = "award" | "redeem";

export type CbStudent = { code: string; stt: number; name: string; active: boolean };
export type CbAttend = { week: number; code: string; status: AttendStatus };
export type CbPoint = { id: string; week: number; code: string; delta: number; reason: string; kind: PointKind; createdAt: string };

/** +1 tự động của bài Kiểm tra nhanh (10 bạn điểm cao nhất lớp), tính thẳng từ kết quả trên web. */
export type CbQuick = { code: string; order: number; title: string; rank: number };

/**
 * plus: điểm cộng ở buổi học · quick: +1 từ Kiểm tra nhanh · minus: điểm trừ ·
 * redeemed: số điểm tích cực cô đã đem đổi · balance: còn lại.
 */
export type PointSummary = { plus: number; quick: number; minus: number; redeemed: number; balance: number; byWeek: Record<number, number> };

export function summarizePoints(points: CbPoint[], quick = 0, redeemed: number | null = null): PointSummary {
  const s: PointSummary = { plus: 0, quick, minus: 0, redeemed: 0, balance: 0, byWeek: {} };
  let legacy = 0; // lượt "đổi 20/10 điểm" kiểu cũ (nút đổi điểm trước đây)
  for (const p of points) {
    if (p.kind === "redeem") {
      legacy += -p.delta;
      continue;
    }
    if (p.delta > 0) s.plus += p.delta;
    else s.minus += -p.delta;
    s.byWeek[p.week] = (s.byWeek[p.week] ?? 0) + p.delta;
  }
  s.redeemed = redeemed ?? legacy;
  s.balance = s.plus + s.quick - s.minus - s.redeemed;
  return s;
}

export function milestone(balance: number) {
  if (balance >= REDEEM_COST) return { icon: "🏆", label: "Đạt mốc", tone: "gold" };
  if (balance >= 8) return { icon: "⭐", label: "Sắp đạt mốc", tone: "star" };
  if (balance >= 4) return { icon: "🌿", label: "Đang tiến bộ", tone: "grow" };
  if (balance > 0) return { icon: "🌱", label: "Đang tích lũy", tone: "seed" };
  if (balance === 0) return { icon: "", label: "Khởi động", tone: "zero" };
  return { icon: "", label: "Cần cải thiện", tone: "low" };
}

/** Tên hiển thị trên bảng công khai: hai chữ cuối, thêm chữ nếu trùng trong lớp. */
export function displayNames(students: CbStudent[]) {
  const words = new Map(students.map((s) => [s.code, s.name.trim().split(/\s+/)]));
  const take = (code: string, n: number) => (words.get(code) ?? []).slice(-n).join(" ");
  const out = new Map<string, string>();
  for (const s of students) {
    let n = 2;
    const all = words.get(s.code) ?? [];
    while (n < all.length && students.some((o) => o.code !== s.code && take(o.code, n) === take(s.code, n))) n += 1;
    out.set(s.code, take(s.code, n));
  }
  return out;
}

/** Mã số học sinh như bảng học sinh chung (lib/student-types). */
export function isStudentCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9._-]{1,32}$/.test(value);
}
