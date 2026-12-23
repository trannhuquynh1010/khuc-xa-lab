import { listOpenLessons } from "@/lib/lesson-settings";
import { magnetismPartKeys, magnetismParts } from "@/lib/magnetism-parts";
import LessonToggle from "./LessonToggle";
import styles from "../magnetism/magnetism.module.css";

/** Teacher switches for the six parts of the magnetism lesson. */
export default async function MagnetismPartsPanel() {
  const open = await listOpenLessons(true).catch(() => [] as string[]);
  const count = magnetismPartKeys.filter((key) => open.includes(key)).length;
  return (
    <section className="class-progress-panel">
      <div className="class-progress-header">
        <div><p className="eyebrow">GIÁO VIÊN DẪN DẮT</p><h2>Mở lần lượt từng phần</h2><p>Học sinh chỉ thấy phần đang mở; trang của các em tự cập nhật sau vài giây. Mở phần tiếp theo khi cả lớp đã làm xong nhiệm vụ và câu “Rút ra” của phần trước.</p></div>
        <span className="mastery-chip">{count}/{magnetismParts.length} phần đang mở</span>
      </div>
      <div className="tl-bulk">
        <LessonToggle keys={magnetismPartKeys} open={false} label="Mở tất cả các phần" />
        <LessonToggle keys={magnetismPartKeys} open label="Đóng tất cả các phần" />
      </div>
      <ol className={styles.teacherList}>
        {magnetismParts.map((part, index) => {
          const isOpen = open.includes(part.key);
          return (
            <li key={part.key}>
              <span><b>{index + 1}</b><span>{part.title}<small>{part.period}</small></span></span>
              <div><span className={isOpen ? "tl-open" : "tl-muted"}>{isOpen ? "● Đang mở" : "○ Đang đóng"}</span><LessonToggle keys={[part.key]} open={isOpen} /></div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
