"use client";

import { useLessonActive } from "./student-client";

/** Place inside the gate on a simulation page: starts the Canvas "completed" timer. */
export default function LessonActive() {
  useLessonActive(true);
  return null;
}
