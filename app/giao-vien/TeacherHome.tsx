import Link from "next/link";
import { activityDefinitions } from "@/lib/activities";
import { listActivitySettings } from "@/lib/db";
import { lessons } from "@/lib/lessons";
import { subjects } from "@/lib/subjects";
import { taughtClasses } from "@/lib/student-types";
import { logout } from "./actions";
import PhysicsBrand from "../PhysicsBrand";

const symbols = { ly9: "⚛", cn8: "◳", cn6: "⌂" } as const;

export default async function TeacherHome() {
  const settings = await listActivitySettings().catch(() => []);
  const openPhysics = activityDefinitions.filter((activity) => settings.find((item) => item.key === activity.key)?.isOpen).length;
  return (
    <main className="teacher-shell">
      <header className="teacher-header">
        <div className="teacher-header-copy"><PhysicsBrand /><p className="eyebrow">GIÁO VIÊN</p><h1>Các môn đang dạy</h1></div>
        <div className="teacher-actions"><Link className="secondary-button" href="/giao-vien/hoc-sinh">Học sinh</Link><Link className="secondary-button" href="/cong-nghe/so-lop">📋 Sổ lớp CN</Link><Link className="secondary-button" href="/giao-vien/phan-tich">▤ Phân tích</Link><form action={logout}><button className="secondary-button" type="submit">Thoát</button></form></div>
      </header>
      <div className="tl-subjects">
        {subjects.map((subject) => {
          const count = lessons.filter((lesson) => lesson.subject === subject.key).length;
          return (
            <Link key={subject.key} href={`/giao-vien/mon/${subject.key}`} className={`tl-subject tl-${subject.key}`}>
              <span className="tl-subject-symbol" aria-hidden="true">{symbols[subject.key]}</span>
              <strong>{subject.label}</strong>
              <small>{taughtClasses[subject.key].join(", ")}</small>
              <span className="tl-subject-meta">{count} bài{subject.key === "ly9" ? ` · ${openPhysics} đang mở` : ""}</span>
              <span className="tl-go" aria-hidden="true">Xem bài →</span>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
