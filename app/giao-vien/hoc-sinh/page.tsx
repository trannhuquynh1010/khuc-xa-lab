import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isTeacherAuthenticated } from "@/lib/auth";
import RosterManager from "./RosterManager";
import "./roster.css";

export const metadata: Metadata = { title: "Học sinh | Giáo viên" };

export default async function RosterPage() {
  if (!(await isTeacherAuthenticated())) redirect("/giao-vien");
  return (
    <main className="teacher-shell">
      <header className="teacher-header">
        <div className="teacher-header-copy"><p className="eyebrow">GIÁO VIÊN</p><h1>Học sinh</h1></div>
        <div className="teacher-actions"><Link className="secondary-button" href="/giao-vien">← Bảng điều khiển</Link><Link className="secondary-button" href="/giao-vien/bai-hoc">Bài học &amp; SCORM</Link></div>
      </header>
      <RosterManager />
    </main>
  );
}
