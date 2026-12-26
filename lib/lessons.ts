import { activityDefinitions } from "./activities";
import { cn6Lessons, cn6Topics } from "./cn6-lessons";
import { checkModules } from "./cn8-modules";
import { canvasPhysicsActivities, type Subject } from "./subjects";

export type Lesson = {
  key: string;
  subject: Subject;
  title: string;
  note: string;
  path: string;
  /** The page reports its own score to Canvas; the others report "completed" after a minute of use. */
  scored: boolean;
  /**
   * Works inside Canvas without signing in: it saves nothing on the website.
   * Lessons that collect answers here are used on the website only.
   */
  canvas: boolean;
};



export const SITE_ORIGIN = "https://physics-lsts.vercel.app";

/** Every lesson a student can open, whichever subject it belongs to. */
export const lessons: Lesson[] = [
  ...activityDefinitions.map((activity): Lesson => ({ key: `ly9-${activity.key}`, subject: "ly9", title: activity.label, note: activity.description, path: `/?activity=${activity.key}`, scored: false, canvas: canvasPhysicsActivities.includes(activity.key) })),
  ...checkModules.slice(0, 1).map((mod): Lesson => ({ key: `cn8-${mod.key}`, subject: "cn8", title: `Kiểm tra nhanh ${mod.order}: ${mod.title}`, note: mod.practice, path: `/cong-nghe-8/kiem-tra-nhanh/${mod.key}`, scored: true, canvas: true })),
  { key: "cn8-hinh-chieu", subject: "cn8", title: "Hình chiếu vuông góc 3D", note: "Mô phỏng", path: "/cong-nghe-8/hinh-chieu", scored: false, canvas: true },
  ...checkModules.slice(1).map((mod): Lesson => ({ key: `cn8-${mod.key}`, subject: "cn8", title: `Kiểm tra nhanh ${mod.order}: ${mod.title}`, note: mod.practice, path: `/cong-nghe-8/kiem-tra-nhanh/${mod.key}`, scored: true, canvas: true })),
  ...cn6Lessons.filter((lesson) => !lesson.teacherTool).map((lesson): Lesson => ({ key: `cn6-${lesson.slug}`, subject: "cn6", title: lesson.title, note: cn6Topics.find((t) => t.key === lesson.topic)?.title ?? "", path: `/cong-nghe-6/${lesson.slug}`, scored: false, canvas: true })),
];

export function getLesson(key: unknown) {
  return lessons.find((lesson) => lesson.key === key);
}

/** Where the teacher manages a lesson: physics keeps its own control panel. */
export function teacherLessonHref(lesson: Lesson) {
  return lesson.subject === "ly9" ? `/giao-vien?tab=${lesson.key.slice(4)}` : `/giao-vien/bai/${lesson.key}`;
}
