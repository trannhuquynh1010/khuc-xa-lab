import { activityDefinitions } from "./activities";
import { cn6Lessons } from "./cn6-lessons";
import { checkModules } from "./cn8-modules";
import type { Subject } from "./subjects";

export type Lesson = {
  key: string;
  subject: Subject;
  title: string;
  note: string;
  path: string;
  /** The page reports its own score to Canvas; the others report "completed" after a minute of use. */
  scored: boolean;
};

export const SITE_ORIGIN = "https://physics-lsts.vercel.app";

/** Every lesson a student can open, whichever subject it belongs to. */
export const lessons: Lesson[] = [
  ...activityDefinitions.map((activity): Lesson => ({ key: `ly9-${activity.key}`, subject: "ly9", title: activity.label, note: activity.description, path: `/?activity=${activity.key}`, scored: false })),
  { key: "cn8-hinh-chieu", subject: "cn8", title: "Hình chiếu vuông góc 3D", note: "Mô phỏng", path: "/cong-nghe-8/hinh-chieu", scored: false },
  ...checkModules.map((mod): Lesson => ({ key: `cn8-${mod.key}`, subject: "cn8", title: `Kiểm tra nhanh ${mod.order}: ${mod.title}`, note: mod.practice, path: `/cong-nghe-8/kiem-tra-nhanh/${mod.key}`, scored: true })),
  ...cn6Lessons.filter((lesson) => !lesson.teacherTool).map((lesson): Lesson => ({ key: `cn6-${lesson.slug}`, subject: "cn6", title: lesson.title, note: lesson.week, path: `/cong-nghe-6/${lesson.slug}`, scored: false })),
];

export function getLesson(key: unknown) {
  return lessons.find((lesson) => lesson.key === key);
}
