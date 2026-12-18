"use client";

import { createContext, useContext, useEffect } from "react";
import type { StudentIdentity } from "@/lib/student-types";

export const SESSION_LOST_EVENT = "student-session-lost";

// Only set inside a Canvas frame, where the browser does not send our cookie.
let frameToken = "";
export function setFrameToken(token: string) {
  frameToken = token;
}

/** `fetch` for student pages: carries the sign-in and notices when it has ended. */
export async function studentFetch(input: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  if (frameToken) headers.set("X-Student-Token", frameToken);
  const response = await fetch(input, { ...init, headers });
  if (response.status === 401) window.dispatchEvent(new Event(SESSION_LOST_EVENT));
  return response;
}

export const StudentContext = createContext<StudentIdentity | null>(null);

/** The signed-in student, or null when sign-in is switched off or a teacher is looking. */
export function useStudent() {
  return useContext(StudentContext);
}

export function isEmbedded() {
  return typeof window !== "undefined" && window.parent !== window && new URLSearchParams(window.location.search).has("scorm");
}

/** Tells the Canvas package that the lesson itself is on screen. */
export function useLessonActive(active: boolean) {
  useEffect(() => {
    if (active && isEmbedded()) window.parent.postMessage({ type: "cn8", event: "active" }, "*");
  }, [active]);
}
