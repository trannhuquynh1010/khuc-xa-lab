"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { activityDefinitions, isActivityKey, type ActivityKey } from "@/lib/activities";
import PhysicsBrand from "./PhysicsBrand";
import { canvasPhysicsActivities } from "@/lib/subjects";
import { isEmbedded, useLessonActive } from "./student-client";

function ActivityToolLoading() {
  return <div className="waiting-card tool-loading-card"><span className="loading-dot" /><div><h2>Đang mở hoạt động</h2><p>Chỉ mất một chút thời gian.</p></div></div>;
}

const LabForm = dynamic(() => import("./LabForm"), { loading: ActivityToolLoading });
const PrismColorLabForm = dynamic(() => import("./PrismColorLabForm"), { loading: ActivityToolLoading });
const PrismLiveStudent = dynamic(() => import("./PrismLiveStudent"), { loading: ActivityToolLoading });
const OpticsQuestGame = dynamic(() => import("./OpticsQuestGame"), { loading: ActivityToolLoading });
const OpticsReviewPractice = dynamic(() => import("./OpticsReviewPractice"), { loading: ActivityToolLoading });
const OpticsAiReview = dynamic(() => import("./OpticsAiReview"), { loading: ActivityToolLoading });
const LensPathExplorer = dynamic(() => import("./LensPathExplorer"), { loading: ActivityToolLoading });
const LensImageConstruction = dynamic(() => import("./LensImageConstruction"), { loading: ActivityToolLoading });
const DragonflyBalanceExplorer = dynamic(() => import("./DragonflyBalanceExplorer"), { loading: ActivityToolLoading });
const OhmLabForm = dynamic(() => import("./OhmLabForm"), { loading: ActivityToolLoading });
const ResistanceFactorsLabForm = dynamic(() => import("./ResistanceFactorsLabForm"), { loading: ActivityToolLoading });
const MagnetTrainSimulator = dynamic(() => import("./MagnetTrainSimulator"), { loading: ActivityToolLoading });
const MagnetismLab = dynamic(() => import("./magnetism/MagnetismLab"), { loading: ActivityToolLoading });
const Hk1ReviewSheet = dynamic(() => import("./Hk1ReviewSheet"), { loading: ActivityToolLoading });

type ActivityStatus = { key: ActivityKey; isOpen: boolean; constructionOpen: boolean; applicationOpen: boolean; colorOpen: boolean; iuPracticeOpen: boolean; ohmLawPracticeOpen: boolean; ohmRaceOpen: boolean; ohmRaceRunning: boolean; ohmRaceRound: number; ohmRaceStartedAt: string | null; ohmRaceEndedAt: string | null; resistivityOpen: boolean; resistanceFactorsPracticeOpen: boolean; imageConstructionOpen: boolean; opticsGameRunning: boolean; opticsGameRound: number; opticsGameStartedAt: string | null; opticsGameEndedAt: string | null; updatedAt: string };

export default function StudentWorkspace() {
  const [activities, setActivities] = useState<ActivityStatus[] | null>(null);
  const [activeKey, setActiveKey] = useState<ActivityKey | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [embedded, setEmbedded] = useState(false);
  const activityMenuRef = useRef<HTMLDetailsElement | null>(null);

  const loadActivities = useCallback(async () => {
    try {
      const response = await fetch("/api/activities", { cache: "no-store" });
      if (!response.ok) throw new Error("Activity request failed");
      const result = await response.json();
      setActivities(result.activities);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    const initialLoad = window.setTimeout(loadActivities, 0);
    const interval = window.setInterval(loadActivities, 5000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [loadActivities]);

  useEffect(() => {
    const requestedActivity = new URLSearchParams(window.location.search).get("activity");
    const timer = window.setTimeout(() => {
      if (isActivityKey(requestedActivity)) setActiveKey(requestedActivity);
      setEmbedded(isEmbedded());
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const openKeys = useMemo(() => activityDefinitions
    .filter((definition) => activities?.some((activity) => activity.key === definition.key && activity.isOpen))
    .map((definition) => definition.key), [activities]);
  const openActivities = useMemo(() => activityDefinitions.filter((definition) => openKeys.includes(definition.key)), [openKeys]);

  // No lesson opens by itself: the student must pick the one the teacher asked
  // for, so landing on the site never drops them into the wrong activity.
  const visibleActiveKey = activeKey && openKeys.includes(activeKey) ? activeKey : null;
  // Lessons that hand in answers need the website; inside Canvas nothing is saved.
  const webOnly = embedded && visibleActiveKey !== null && !canvasPhysicsActivities.includes(visibleActiveKey);
  useLessonActive(visibleActiveKey !== null && !webOnly);
  const showPicker = Boolean(openKeys.length) && visibleActiveKey === null;
  // Keeps the address bar in step, so a refresh or the back button behaves.
  const pickActivity = useCallback((key: ActivityKey | null) => {
    setActiveKey(key);
    const url = new URL(window.location.href);
    if (key) url.searchParams.set("activity", key); else url.searchParams.delete("activity");
    window.history.replaceState(null, "", url);
    window.scrollTo({ top: 0 });
  }, []);
  const activeDefinition = visibleActiveKey ? activityDefinitions.find((activity) => activity.key === visibleActiveKey) : null;
  const constructionOpen = activities?.find((activity) => activity.key === "refraction")?.constructionOpen ?? false;
  const applicationOpen = activities?.find((activity) => activity.key === "refraction")?.applicationOpen ?? false;
  const prismColorOpen = activities?.find((activity) => activity.key === "prism-colors")?.colorOpen ?? false;
  const currentVoltagePracticeOpen = activities?.find((activity) => activity.key === "ohm")?.iuPracticeOpen ?? false;
  const ohmsLawPracticeOpen = activities?.find((activity) => activity.key === "ohm")?.ohmLawPracticeOpen ?? false;
  const ohmSetting = activities?.find((activity) => activity.key === "ohm");
  const ohmRaceOpen = ohmSetting?.ohmRaceOpen ?? false;
  const ohmRaceRunning = ohmSetting?.ohmRaceRunning ?? false;
  const ohmRaceRound = ohmSetting?.ohmRaceRound ?? 1;
  const ohmRaceStartedAt = ohmSetting?.ohmRaceStartedAt ?? null;
  const ohmRaceEndedAt = ohmSetting?.ohmRaceEndedAt ?? null;
  const resistivityOpen = activities?.find((activity) => activity.key === "resistance-factors")?.resistivityOpen ?? false;
  const resistanceFactorsPracticeOpen = activities?.find((activity) => activity.key === "resistance-factors")?.resistanceFactorsPracticeOpen ?? false;
  const imageConstructionOpen = activities?.find((activity) => activity.key === "lenses")?.imageConstructionOpen ?? false;
  const opticsGameSetting = activities?.find((activity) => activity.key === "optics-game");
  const heroTheme = visibleActiveKey === "dragonfly-balance" ? "mechanics" : visibleActiveKey === "refraction" || visibleActiveKey === "prism-colors" || visibleActiveKey === "total-internal-reflection" || visibleActiveKey === "optics-game" || visibleActiveKey === "optics-review" || visibleActiveKey === "optics-ai-review" || visibleActiveKey === "lenses" || visibleActiveKey === null ? "optics" : "electricity";
  const heroSymbols = visibleActiveKey === "hk1-review"
    ? ["A", "B", "C"]
    : visibleActiveKey === "magnet-train"
    ? ["N", "S", "+"]
    : visibleActiveKey === "magnetism-lab"
    ? ["N", "S", "⇋"]
    : visibleActiveKey === "ohm"
    ? ["U", "I", "A"]
      : visibleActiveKey === "resistance-factors"
      ? ["R", "Ω", "ρ"]
      : visibleActiveKey === "total-internal-reflection"
        ? ["i", "iᵍʰ", "↗"]
      : visibleActiveKey === "prism-colors"
        ? ["△", "λ", "n"]
        : visibleActiveKey === "optics-game"
          ? ["✦", "λ", "n"]
          : visibleActiveKey === "optics-review"
            ? ["◎", "↘", "△"]
            : visibleActiveKey === "lenses"
              ? ["O", "F", "F′"]
              : visibleActiveKey === "dragonfly-balance"
                ? ["O", "G", "⚖"]
          : ["i", "r", "n"];

  return (
    <>
      <header className="hero workspace-hero">
        <div className="hero-copy">
          <div className="hero-meta">
            <PhysicsBrand />
            <div className="course-identity">
              <strong>Lawrence S. Ting School</strong>
              <span>Ms. Quỳnh</span>
              <span>Natural Science - Physics 9</span>
            </div>
          </div>
          <p className="eyebrow">{showPicker ? "LỚP HỌC TRỰC TUYẾN" : "THÍ NGHIỆM TRỰC TUYẾN"}</p>
          <h1>{activities === null ? "Physics Lab" : showPicker ? "Chọn bài học" : activeDefinition?.label ?? "Phòng thí nghiệm"}</h1>
          <p>{activities === null ? "Đang kết nối lớp học…" : showPicker ? "Em chọn đúng bài mà cô yêu cầu cho tiết này." : activeDefinition?.description ?? "Chờ giáo viên mở bài."}</p>
        </div>
        <div className={`physics-hero-art ${heroTheme}`} aria-hidden="true">
          {heroSymbols.map((symbol) => <span key={symbol}>{symbol}</span>)}
          <i />
        </div>
        <span className={`live-indicator ${activities === null ? "connecting" : loadError ? "offline" : ""}`} aria-live="polite"><i /> {activities === null ? "Đang kết nối" : loadError ? "Mất kết nối" : "Trực tuyến"}</span>
      </header>

      {activities === null && !loadError ? (
        <div className="waiting-card workspace-loading-card"><span className="loading-dot" /><div><h2>Đang chuẩn bị lớp học</h2><p>Hệ thống đang kiểm tra hoạt động giáo viên đã mở.</p></div></div>
      ) : loadError && activities === null ? (
        <div className="waiting-card"><h2>Mất kết nối</h2><button type="button" className="secondary-button" onClick={loadActivities}>Thử lại</button></div>
      ) : webOnly ? (
        <div className="waiting-card"><span className="lock-symbol">↗</span><div><h2>Bài này làm trên trang web</h2><p>Bài cần nộp câu trả lời nên không làm trong Canvas được.</p><a className="primary-button" href={`/?activity=${visibleActiveKey}`} target="_blank" rel="noopener">Mở trang web →</a></div></div>
      ) : embedded && !visibleActiveKey ? (
        <div className="waiting-card"><span className="lock-symbol">⌁</span><div><h2>Cô chưa mở bài này</h2><p>Em giữ nguyên trang, bài sẽ tự hiện khi cô mở.</p></div></div>
      ) : !openKeys.length ? (
        <div className="waiting-card"><span className="lock-symbol">⌁</span><h2>Đang chờ giáo viên</h2></div>
      ) : showPicker ? (
        <section className="lesson-picker" aria-label="Danh sách bài học đang mở">
          <div className="lesson-picker-head">
            <div><p className="eyebrow">BÀI ĐANG MỞ</p><h2>{openActivities.length} bài em có thể vào</h2></div>
            <p>Cô mở bài nào thì bài đó hiện ở đây. Em bấm vào đúng bài của tiết học hôm nay.</p>
          </div>
          <div className="lesson-picker-grid">
            {openActivities.map((activity) => (
              <button key={activity.key} type="button" className="lesson-card" data-activity={activity.key} onClick={() => pickActivity(activity.key)}>
                <span className="lesson-card-symbol" aria-hidden="true">{activity.symbol}</span>
                <span className="lesson-card-copy">
                  <strong>{activity.label}</strong>
                  <small>{activity.description}</small>
                </span>
                <span className="lesson-card-go" aria-hidden="true">Vào bài →</span>
              </button>
            ))}
          </div>
          <p className="lesson-picker-foot">Không thấy bài của em? Chờ cô mở bài, trang này tự cập nhật.</p>
        </section>
      ) : (
        <>
          <button type="button" className="secondary-button lesson-back" onClick={() => pickActivity(null)}>← Tất cả bài học</button>
          <details ref={activityMenuRef} className="activity-menu student-activity-menu">
            <summary aria-label={`Bài đang chọn: ${activeDefinition?.shortLabel}. Bấm để đổi bài học.`}>
              <span className="activity-menu-current" data-activity={visibleActiveKey ?? undefined}>
                <span className="activity-symbol" aria-hidden="true">{activeDefinition?.symbol}</span>
                <span><small>BÀI ĐANG HỌC</small><strong>{activeDefinition?.shortLabel}</strong></span>
              </span>
              <span className="activity-menu-count">{openActivities.length} bài đang mở</span>
              <span className="activity-menu-chevron" aria-hidden="true">⌄</span>
            </summary>

            <nav className="activity-menu-panel student-activity-menu-panel" role="tablist" aria-label="Chọn bài học đang mở">
              <div className="activity-menu-panel-head"><span>CHỌN BÀI HỌC</span><small>{openActivities.length} bài đang mở</small></div>
              <div className="activity-menu-grid">
                {openActivities.map((activity) => (
                  <button
                    key={activity.key}
                    type="button"
                    role="tab"
                    data-activity={activity.key}
                    aria-selected={visibleActiveKey === activity.key}
                    className={`activity-menu-item ${visibleActiveKey === activity.key ? "active" : ""}`}
                    onClick={() => {
                      pickActivity(activity.key);
                      activityMenuRef.current?.removeAttribute("open");
                    }}
                  >
                    <span className="activity-symbol" aria-hidden="true">{activity.symbol}</span>
                    <span className="activity-menu-item-copy"><strong>{activity.shortLabel}</strong><small>Nhấn để mở bài</small></span>
                    <span className="activity-menu-check" aria-hidden="true">{visibleActiveKey === activity.key ? "✓" : ""}</span>
                  </button>
                ))}
              </div>
            </nav>
          </details>
          {visibleActiveKey === "refraction" ? <LabForm showApplication={applicationOpen} showConstruction={constructionOpen} /> : null}
          {visibleActiveKey === "prism-colors" ? <><PrismColorLabForm showColorActivity={prismColorOpen} /><PrismLiveStudent activityKey="prism-colors" title="Lăng kính và màu sắc" /></> : null}
          {visibleActiveKey === "total-internal-reflection" ? <PrismLiveStudent activityKey="total-internal-reflection" title="Phản xạ toàn phần" /> : null}
          {visibleActiveKey === "optics-game" ? <div className="lab-card quest-shell"><OpticsQuestGame round={opticsGameSetting?.opticsGameRound ?? 1} running={opticsGameSetting?.opticsGameRunning ?? false} startedAt={opticsGameSetting?.opticsGameStartedAt ?? null} endedAt={opticsGameSetting?.opticsGameEndedAt ?? null} /></div> : null}
          {visibleActiveKey === "optics-review" ? <OpticsReviewPractice /> : null}
          {visibleActiveKey === "optics-ai-review" ? <OpticsAiReview /> : null}
          {visibleActiveKey === "lens-ai-review" ? <OpticsAiReview lesson="lens" /> : null}
          {visibleActiveKey === "lenses" ? <><LensPathExplorer /><PrismLiveStudent activityKey="lenses" title="Bài tập củng cố Thấu kính" />{imageConstructionOpen ? <LensImageConstruction /> : null}</> : null}
          {visibleActiveKey === "dragonfly-balance" ? <DragonflyBalanceExplorer /> : null}
          {visibleActiveKey === "ohm" ? <OhmLabForm showCurrentVoltagePractice={currentVoltagePracticeOpen} showOhmsLawPractice={ohmsLawPracticeOpen} showRace={ohmRaceOpen} raceRunning={ohmRaceRunning} raceRound={ohmRaceRound} raceStartedAt={ohmRaceStartedAt} raceEndedAt={ohmRaceEndedAt} /> : null}
          {visibleActiveKey === "magnet-train" ? <MagnetTrainSimulator /> : null}
          {visibleActiveKey === "magnetism-lab" ? <MagnetismLab /> : null}
          {visibleActiveKey === "hk1-review" ? <div className="hk1-shell"><Hk1ReviewSheet /></div> : null}
          {visibleActiveKey === "resistance-factors" ? <ResistanceFactorsLabForm showResistivity={resistivityOpen} showPractice={resistanceFactorsPracticeOpen} /> : null}
        </>
      )}
    </>
  );
}
