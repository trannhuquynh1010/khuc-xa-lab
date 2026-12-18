import type { Metadata } from "next";
import Link from "next/link";
import StudentGate from "@/app/StudentGate";
import { notFound } from "next/navigation";
import { checkModules, getCheckModule } from "@/lib/cn8-modules";
import CheckRunner from "../CheckRunner";
import "../../projection.css";
import "../../checks.css";

export function generateStaticParams() {
  return checkModules.map((m) => ({ module: m.key }));
}

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }): Promise<Metadata> {
  const mod = getCheckModule((await params).module);
  return { title: mod ? `${mod.title} · Kiểm tra nhanh | Công nghệ 8` : "Kiểm tra nhanh | Công nghệ 8" };
}

export default async function CheckPage({ params }: { params: Promise<{ module: string }> }) {
  const mod = getCheckModule((await params).module);
  if (!mod) notFound();
  return (
    <main className="page-shell pj-page">
      <StudentGate subject="cn8">
      <header className="pj-hero ck-hero">
        <Link href="/cong-nghe-8/kiem-tra-nhanh" className="pj-back">← Các module kiểm tra nhanh</Link>
        <p className="eyebrow">MODULE {mod.order} · {mod.practice.toUpperCase()}</p>
        <h1>{mod.title}</h1>
        <p>{mod.intro}</p>
      </header>
      <CheckRunner moduleKey={mod.key} />
      </StudentGate>
    </main>
  );
}
