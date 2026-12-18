import { redirect } from "next/navigation";

/** The lesson list now lives under each subject on the dashboard. */
export default function LessonsPage() {
  redirect("/giao-vien");
}
