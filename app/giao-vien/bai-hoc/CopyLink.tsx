"use client";

import { useState } from "react";

export default function CopyLink({ url }: { url: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  if (state === "failed") return <input readOnly value={url} aria-label="Link bài học" onFocus={(event) => event.target.select()} />;
  return (
    <button type="button" onClick={() => navigator.clipboard.writeText(url).then(() => { setState("copied"); window.setTimeout(() => setState("idle"), 2000); }, () => setState("failed"))}>
      {state === "copied" ? "Đã chép" : "Chép link"}
    </button>
  );
}
