"use server";

import { redirect } from "next/navigation";
import { createTeacherSession, isCorrectTeacherPassword } from "@/lib/auth";

export async function cn8Login(formData: FormData) {
  const password = String(formData.get("password") || "");
  if (!isCorrectTeacherPassword(password)) redirect("/cong-nghe-8/giao-vien?error=1");
  await createTeacherSession();
  redirect("/cong-nghe-8/giao-vien");
}
