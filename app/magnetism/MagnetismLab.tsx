"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { magnetismParts } from "@/lib/magnetism-parts";
import useLessonStatus from "../useLessonStatus";
import styles from "./magnetism.module.css";

const loading = () => <p className={styles.label}>Đang tải mô phỏng…</p>;
const views: Record<string, ComponentType> = {
  "ly9-tt-1": dynamic(() => import("./FieldLines"), { loading }),
  "ly9-tt-2": dynamic(() => import("./Solenoid"), { loading }),
  "ly9-tt-train": dynamic(() => import("../MagnetTrainSimulator"), { loading }),
  "ly9-tt-3": dynamic(() => import("./WireForce"), { loading }),
  "ly9-tt-4": dynamic(() => import("./Motor"), { loading }),
  "ly9-tt-5": dynamic(() => import("./Induction"), { loading }),
  "ly9-tt-6": dynamic(() => import("./FallingMagnet"), { loading }),
};

/** The magnetism chapter on one page; students see only the parts the teacher has opened. */
export default function MagnetismLab({ presentation = false }: { presentation?: boolean }) {
  const { status, failed } = useLessonStatus();
  if (!status) return <div className="waiting-card"><span className="loading-dot" /><div><h2>{failed ? "Mất kết nối" : "Đang mở bài"}</h2></div></div>;
  const seeAll = presentation || status.teacher;
  const openCount = magnetismParts.filter((part) => status.open.has(part.key)).length;

  return (
    <div className={styles.lab}>
      <nav className={styles.steps} aria-label="Các phần của bài">
        {magnetismParts.map((part, index) => {
          const open = status.open.has(part.key);
          return <a key={part.key} href={`#${part.key}`} data-locked={!open && !seeAll}><b>{open || seeAll ? index + 1 : "🔒"}</b>{part.title}</a>;
        })}
      </nav>
      {!openCount && !seeAll ? <div className="waiting-card"><span className="lock-symbol">⌁</span><div><h2>Cô chưa mở phần nào</h2><p>Em giữ nguyên trang, phần mới sẽ tự hiện khi cô mở.</p></div></div> : null}
      {magnetismParts.map((part, index) => {
        const open = status.open.has(part.key);
        const View = views[part.key];
        if (!open && !seeAll) {
          return (
            <div key={part.key} id={part.key} className={styles.locked}>
              <b aria-hidden="true">{index + 1}</b>
              <div><strong>{part.title}</strong>Cô chưa mở phần này. Phần sẽ tự hiện khi cô mở.</div>
            </div>
          );
        }
        return (
          <section key={part.key} id={part.key} className={styles.part} aria-labelledby={`${part.key}-title`}>
            <header className={styles.partHead}>
              <span className={styles.partNum} aria-hidden="true">{index + 1}</span>
              <div><p>{part.period}</p><h2 id={`${part.key}-title`}>{part.title}</h2><span>{part.goal}</span></div>
            </header>
            {!open && !presentation ? <p className={styles.closedNote}>Phần này đang đóng: học sinh chưa thấy. Mở ở trang giáo viên.</p> : null}
            <View />
          </section>
        );
      })}
    </div>
  );
}
