"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Opens or closes one or several Công nghệ lessons for students. */
export default function LessonToggle({ keys, open, label }: { keys: string[]; open: boolean; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/teacher-lessons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys, open: !open }) });
      if (!response.ok) throw new Error((await response.json()).error);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa lưu được.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className={`tl-toggle ${open ? "is-open" : ""}`} disabled={busy} onClick={toggle}>
        {busy ? "Đang lưu…" : label ?? (open ? "Đóng bài" : "Mở bài")}
      </button>
      {error ? <span className="error-text" role="alert"> {error}</span> : null}
    </>
  );
}
