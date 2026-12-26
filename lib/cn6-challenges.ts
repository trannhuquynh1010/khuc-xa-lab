// Thử thách Công nghệ 6 (trang HTML trong public/cong-nghe-6): học sinh đăng nhập
// thì mỗi lượt làm được gửi lên; cô xem bảng kết quả cả lớp rồi tự bấm cộng điểm.
// Dùng chung cho máy chủ và trình duyệt.

export const CN6_CHALLENGES = {
  "xay-dung-nha-o": { title: "Thử thách kĩ sư xây dựng", parts: 4 },
} as const;

export type Cn6ChallengeKey = keyof typeof CN6_CHALLENGES;

export function isCn6Challenge(value: unknown): value is Cn6ChallengeKey {
  return typeof value === "string" && Object.hasOwn(CN6_CHALLENGES, value);
}

/** Một lượt làm (mở trang hoặc bấm "Làm lại từ đầu" là một lượt mới). */
export type Cn6Run = { done: number; misses: number; startedAt: string; finishedAt: string | null };

export const MAX_RUNS = 40;

/**
 * Kết quả tính để xếp hạng: tính đến lần đầu tiên làm xong hết các mục.
 * Số lần sai cộng cả những lượt bỏ dở trước đó, nên làm lại không xoá được lỗi sai.
 */
export type Cn6Summary = {
  completed: boolean;
  done: number;
  misses: number;
  restarts: number;
  finishedAt: string | null;
  runs: number;
  lastAt: string | null;
};

export function summarizeRuns(runs: Record<string, Cn6Run>, parts: number): Cn6Summary {
  const list = Object.values(runs).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const lastAt = list.length ? list[list.length - 1].startedAt : null;
  let misses = 0;
  for (let i = 0; i < list.length; i += 1) {
    misses += list[i].misses;
    if (list[i].done >= parts) {
      return { completed: true, done: parts, misses, restarts: i, finishedAt: list[i].finishedAt ?? list[i].startedAt, runs: list.length, lastAt };
    }
  }
  return { completed: false, done: list.length ? list[list.length - 1].done : 0, misses, restarts: Math.max(0, list.length - 1), finishedAt: null, runs: list.length, lastAt };
}

/** Xong hết trước, ít sai hơn xếp trên; bằng nhau thì ai xong sớm hơn. Chưa xong: nhiều mục hơn, ít sai hơn. */
export function compareSummaries(a: Cn6Summary, b: Cn6Summary) {
  if (a.completed !== b.completed) return a.completed ? -1 : 1;
  if (a.completed) return a.misses - b.misses || (a.finishedAt ?? "").localeCompare(b.finishedAt ?? "");
  return b.done - a.done || a.misses - b.misses;
}
