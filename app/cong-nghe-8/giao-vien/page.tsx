import type { Metadata } from "next";
import Link from "next/link";
import { isTeacherAuthenticated } from "@/lib/auth";
import { checkModules } from "@/lib/cn8-checks";
import { cn8Login } from "./actions";
import CheckDashboard from "./CheckDashboard";
import "../projection.css";
import "../checks.css";

export const metadata: Metadata = { title: "Giáo viên · Kiểm tra nhanh | Công nghệ 8" };

export default async function Cn8TeacherPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  if (!(await isTeacherAuthenticated())) {
    return (
      <main className="page-shell pj-page">
        <form action={cn8Login} className="ck-card ck-login">
          <p className="eyebrow">GIÁO VIÊN · CÔNG NGHỆ 8</p>
          <h1>Đăng nhập</h1>
          <label>Mật khẩu<input type="password" name="password" required autoComplete="current-password" autoFocus /></label>
          {params.error ? <p className="ck-err" role="alert">Sai mật khẩu.</p> : null}
          <button className="ck-btn primary" type="submit">Tiếp tục →</button>
          <Link href="/cong-nghe-8/kiem-tra-nhanh">← Trang học sinh</Link>
        </form>
      </main>
    );
  }
  return (
    <main className="page-shell pj-page">
      <header className="pj-hero ck-hero">
        <Link href="/cong-nghe-8" className="pj-back">← Công nghệ 8</Link>
        <p className="eyebrow">GIÁO VIÊN · KIỂM TRA NHANH TRƯỚC THỰC HÀNH</p>
        <h1>Học sinh đã hiểu bài chưa?</h1>
        <p>Kết quả tự cập nhật mỗi 5 giây. “Đúng ngay” là trả lời đúng ở lần đầu – con số cô dùng để quyết định có cần giảng lại trước khi cho thực hành.</p>
      </header>
      <CheckDashboard modules={checkModules} />
    </main>
  );
}
