import Link from "next/link";
import StudentGate from "./StudentGate";
import StudentWorkspace from "./StudentWorkspace";

export default function Home() {
  return (
    <main className="page-shell">
      <StudentGate subject="ly9"><StudentWorkspace /></StudentGate>
      <footer>
        <Link href="/giao-vien">Giáo viên →</Link>
      </footer>
    </main>
  );
}
