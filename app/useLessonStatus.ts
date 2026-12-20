"use client";

import { useEffect, useState } from "react";
import { isEmbedded } from "./student-client";

export type LessonStatus = { open: Set<string>; teacher: boolean };

/** Which Công nghệ lessons the teacher has opened; refreshed so a change shows within seconds. */
export default function useLessonStatus() {
  const [status, setStatus] = useState<LessonStatus | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/lesson-status", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error();
        if (!cancelled) { setStatus({ open: new Set(data.open as string[]), teacher: data.teacher === true && !isEmbedded() }); setFailed(false); }
      } catch {
        if (!cancelled) setFailed(true);
      }
    };
    const first = window.setTimeout(load, 0);
    const timer = window.setInterval(load, 8000);
    return () => { cancelled = true; window.clearTimeout(first); window.clearInterval(timer); };
  }, []);
  return { status, failed };
}
