import { redirect } from "next/navigation";
import Link from "next/link";
import { isTeacherAuthenticated } from "@/lib/auth";
import { getActivityDefinition, isActivityKey } from "@/lib/activities";
import { isClassName } from "@/lib/classes";
import { getCurrentSchoolYear, isSchoolYear } from "@/lib/school-years";
import { listExperimentSubmissions, listSubmissions } from "@/lib/db";
import { OhmResults, PrismColorResults, RefractionResults, ResistanceFactorsResults } from "../../TeacherResults";
import PresentationToolbar from "../PresentationToolbar";
import PhysicsBrand from "../../../PhysicsBrand";
import LensPathExplorer from "../../../LensPathExplorer";
import DragonflyBalanceExplorer from "../../../DragonflyBalanceExplorer";
import MagnetTrainSimulator from "../../../MagnetTrainSimulator";
import MagnetismLab from "../../../magnetism/MagnetismLab";
import Hk1ReviewDashboard from "../../Hk1ReviewDashboard";

export const dynamic = "force-dynamic";

export default async function PresentationPage({ params, searchParams }: { params: Promise<{ activity: string }>; searchParams: Promise<{ class?: string; year?: string }> }) {
  if (!(await isTeacherAuthenticated())) redirect("/giao-vien");
  const { activity } = await params;
  if (!isActivityKey(activity)) redirect("/giao-vien");
  const query = await searchParams;
  const selectedClass = isClassName(query.class) ? query.class : "9H01";
  const selectedYear = isSchoolYear(query.year) ? query.year : getCurrentSchoolYear();
  const definition = getActivityDefinition(activity);

  let latestResult;
  let groupLabel = "Chưa có bài nộp";
  if (activity === "refraction") {
    const submissions = await listSubmissions(selectedYear, selectedClass, 1);
    if (submissions[0]) groupLabel = `${submissions[0].className} · ${submissions[0].groupName}`;
    latestResult = <RefractionResults submissions={submissions} />;
  } else if (activity === "ohm") {
    const submissions = await listExperimentSubmissions("ohm", selectedYear, selectedClass, 1);
    if (submissions[0]) groupLabel = `${submissions[0].className} · ${submissions[0].groupName}`;
    latestResult = <OhmResults submissions={submissions} />;
  } else if (activity === "prism-colors") {
    const submissions = await listExperimentSubmissions("prism-colors", selectedYear, selectedClass, 1);
    if (submissions[0]) groupLabel = `${submissions[0].className} · ${submissions[0].groupName}`;
    latestResult = <PrismColorResults submissions={submissions} />;
  } else if (activity === "resistance-factors") {
    const submissions = await listExperimentSubmissions("resistance-factors", selectedYear, selectedClass, 1);
    if (submissions[0]) groupLabel = `${submissions[0].className} · ${submissions[0].groupName}`;
    latestResult = <ResistanceFactorsResults submissions={submissions} />;
  } else if (activity === "hk1-review") {
    groupLabel = "Thống kê đáp án từng câu · tự cập nhật";
    latestResult = <Hk1ReviewDashboard className={selectedClass} schoolYear={selectedYear} presentation />;
  } else if (activity === "dragonfly-balance") {
    groupLabel = "Giáo viên dẫn dắt · 4 chặng";
    latestResult = <DragonflyBalanceExplorer presentation />;
  } else if (activity === "magnetism-lab") {
    groupLabel = "Từ trường trực quan · 6 mô phỏng";
    latestResult = <MagnetismLab presentation />;
  } else if (activity === "magnet-train") {
    groupLabel = "Lắp pin và nam châm, cho tàu chạy";
    latestResult = <MagnetTrainSimulator presentation />;
  } else {
    groupLabel = "Giáo viên dẫn dắt · 4 chặng";
    latestResult = <LensPathExplorer presentation />;
  }

  return (
    <main className="presentation-shell">
      <header className="presentation-header">
        <div><PhysicsBrand inverse /><p className="eyebrow">{selectedClass} · {selectedYear}</p><h1>{definition.label}</h1><p>{groupLabel}</p></div>
        <div><PresentationToolbar /><Link href={`/giao-vien?tab=${activity}&class=${selectedClass}&year=${selectedYear}`}>← Bảng giáo viên</Link></div>
      </header>
      {latestResult}
    </main>
  );
}
