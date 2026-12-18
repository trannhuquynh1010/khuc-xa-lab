"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { subjects, type Subject } from "@/lib/subjects";
import type { StudentIdentity, StudentSessionInfo } from "@/lib/student-types";
import { isEmbedded, SESSION_LOST_EVENT, setFrameToken, StudentContext, studentFetch } from "./student-client";
import "./student-gate.css";

type Canvas = { learnerId: string };
// Keyed by the Canvas account, so the next student on a shared computer never
// inherits the previous one's sign-in.
const tokenKey = (canvas: Canvas) => `lop-hoc-token:${canvas.learnerId || "khach"}`;

function readToken(canvas: Canvas) {
  try { return window.localStorage.getItem(tokenKey(canvas)) ?? ""; } catch { return ""; }
}
function writeToken(canvas: Canvas, token: string) {
  try {
    if (token) window.localStorage.setItem(tokenKey(canvas), token);
    else window.localStorage.removeItem(tokenKey(canvas));
  } catch { /* Storage may be blocked in a frame: the sign-in then lasts until the page closes. */ }
}

/** Asks the SCORM wrapper who opened the package; gives up after a few seconds. */
function askCanvas(): Promise<Canvas> {
  return new Promise((resolve) => {
    const finish = (learnerId: string) => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
      resolve({ learnerId });
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.data?.type !== "cn8-init") return;
      finish(typeof event.data.learnerId === "string" ? event.data.learnerId.slice(0, 64) : "");
    };
    const timer = window.setTimeout(() => finish(""), 4000);
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "cn8", event: "ready" }, "*");
  });
}

export default function StudentGate({ subject, children }: { subject: Subject; children: ReactNode }) {
  const [info, setInfo] = useState<StudentSessionInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [canvas, setCanvas] = useState<Canvas | null>(null);
  const canvasRef = useRef<Canvas | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await studentFetch("/api/student-session", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const next = await response.json() as StudentSessionInfo;
      // A physics-only landing page is no use to the other grades.
      const home = next.student && subjects.find((item) => next.student!.className.startsWith(item.grade));
      if (home && subject === "ly9" && home.key !== "ly9" && window.location.pathname === "/" && !isEmbedded()) {
        window.location.replace(home.href);
        return;
      }
      setInfo(next);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [subject]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (isEmbedded()) {
        document.documentElement.classList.add("ck-embed");
        const found = canvasRef.current ?? await askCanvas();
        if (cancelled) return;
        canvasRef.current = found;
        setCanvas(found);
        setFrameToken(readToken(found));
      }
      if (!cancelled) await refresh();
    }, 0);
    const onLost = () => { void refresh(); };
    window.addEventListener(SESSION_LOST_EVENT, onLost);
    return () => { cancelled = true; window.clearTimeout(timer); window.removeEventListener(SESSION_LOST_EVENT, onLost); };
  }, [refresh]);

  useEffect(() => {
    if (!failed || info) return;
    const timer = window.setInterval(refresh, 5000);
    return () => window.clearInterval(timer);
  }, [failed, info, refresh]);

  async function signOut() {
    if (canvasRef.current) {
      writeToken(canvasRef.current, "");
      setFrameToken("");
    } else await fetch("/api/student-session", { method: "DELETE" });
    await refresh();
  }

  function signedIn(student: StudentIdentity, token?: string) {
    if (token && canvasRef.current) {
      writeToken(canvasRef.current, token);
      setFrameToken(token);
    }
    void refresh();
    setInfo((current) => (current ? { ...current, student } : current));
  }

  if (!info) {
    return (
      <div className="waiting-card sg-wait">
        {failed
          ? <><h2>Mất kết nối</h2><button type="button" className="secondary-button" onClick={refresh}>Thử lại</button></>
          : <><span className="loading-dot" /><div><h2>Đang mở lớp học</h2><p>Chỉ mất một chút thời gian.</p></div></>}
      </div>
    );
  }
  if (info.required && !info.student && !info.teacher) return <SignInForm canvas={canvas} onDone={signedIn} />;

  const { student } = info;
  const tabs = student ? subjects.filter((item) => student.className.startsWith(item.grade)) : subjects;
  return (
    <StudentContext.Provider value={student}>
      <div className="sg-bar">
        <nav aria-label="Môn học">
          {tabs.map((item) => <Link key={item.key} href={item.href} aria-current={item.key === subject ? "page" : undefined}>{item.label}</Link>)}
        </nav>
        {student ? (
          <p><span><strong>{student.name}</strong> {student.className} · STT {String(student.studentNumber).padStart(2, "0")}</span><button type="button" onClick={signOut}>Đăng xuất</button></p>
        ) : info.required && info.teacher ? <p><span>Đang xem với quyền giáo viên</span></p> : null}
      </div>
      {/* Remounting per student drops the previous student's answers from the screen. */}
      <div key={student?.code ?? "khach"} className="sg-body">{children}</div>
    </StudentContext.Provider>
  );
}

type Step = { name: "code" } | { name: "enter" } | { name: "create"; hint: string };

function SignInForm({ canvas, onDone }: { canvas: Canvas | null; onDone: (student: StudentIdentity, token?: string) => void }) {
  const [code, setCode] = useState(canvas?.learnerId ?? "");
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [step, setStep] = useState<Step>({ name: "code" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function post(body: Record<string, unknown>) {
    const response = await fetch("/api/student-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, embedded: canvas !== null, ...body }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Chưa đăng nhập được.");
    return data;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (step.name === "create" && pin !== again) { setError("Hai lần nhập PIN chưa giống nhau."); return; }
    setBusy(true);
    setError("");
    try {
      if (step.name === "code") {
        const data = await post({ action: "lookup" });
        setStep(data.hasPin ? { name: "enter" } : { name: "create", hint: String(data.hint) });
      } else {
        const data = await post({ action: step.name === "create" ? "create" : "login", pin });
        onDone(data.student, data.token);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa đăng nhập được.");
      setPin("");
      setAgain("");
    } finally {
      setBusy(false);
    }
  }

  const back = () => { setStep({ name: "code" }); setPin(""); setAgain(""); setError(""); };
  const pinInput = (label: string, value: string, change: (next: string) => void, focus: boolean, complete: string) => (
    <label>{label}
      <input type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoFocus={focus} autoComplete={complete} className="sg-pin" value={value} onChange={(event) => change(event.target.value.replace(/\D/g, ""))} />
    </label>
  );

  return (
    <form className="sg-card" onSubmit={submit}>
      <p className="eyebrow">LAWRENCE S. TING SCHOOL · MS. QUỲNH</p>
      <h1>{step.name === "create" ? "Đặt mã PIN của em" : "Học sinh đăng nhập"}</h1>
      {step.name === "code" ? (
        <label>Mã số học sinh<input required autoFocus autoComplete="username" autoCapitalize="characters" spellCheck={false} maxLength={32} value={code} onChange={(event) => setCode(event.target.value)} /></label>
      ) : (
        <p className="sg-who"><span>Mã số <strong>{code.trim().toUpperCase()}</strong>{step.name === "create" ? <> · {step.hint}</> : null}</span><button type="button" onClick={back}>Không phải em</button></p>
      )}
      {step.name === "enter" ? pinInput("Mã PIN (6 chữ số)", pin, setPin, true, "current-password") : null}
      {step.name === "create" ? (
        <>
          <p className="sg-note">Đây là lần đầu em đăng nhập. Chọn 6 chữ số em dễ nhớ, đừng dùng ngày sinh, và không nói cho bạn khác.</p>
          {pinInput("PIN mới (6 chữ số)", pin, setPin, true, "new-password")}
          {pinInput("Nhập lại PIN", again, setAgain, false, "new-password")}
        </>
      ) : null}
      {error ? <p className="error-text" role="alert">{error}</p> : null}
      <button type="submit" className="primary-button" disabled={busy}>{busy ? "Đang kiểm tra…" : step.name === "code" ? "Tiếp tục →" : step.name === "create" ? "Đặt PIN và vào học →" : "Vào học →"}</button>
      {step.name === "enter" ? <p className="sg-note">Quên PIN? Báo cô để đặt lại.</p> : null}
    </form>
  );
}
