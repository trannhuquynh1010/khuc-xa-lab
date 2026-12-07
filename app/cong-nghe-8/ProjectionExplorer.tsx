"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { dimShape, projectionGroups, projectionModels, strokeSegments, type ProjectionModel, type View, type ViewKey } from "@/lib/projection-models";
import type { CameraPreset, ProjectionEngine } from "./projection-engine";

const VIEW_LABELS: Record<Exclude<CameraPreset, "sheet">, string> = {
  iso: "Xoay 3D",
  front: "① Nhìn từ trước",
  top: "② Nhìn từ trên",
  left: "③ Nhìn từ trái",
};

export default function ProjectionExplorer({ initialModel = "goi-do" }: { initialModel?: string }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ProjectionEngine | null>(null);
  const [modelId, setModelId] = useState(initialModel);
  const [preset, setPreset] = useState<CameraPreset>("iso");
  const [planes, setPlanes] = useState(false);
  const [xray, setXray] = useState(false);
  const [dims, setDims] = useState(false);
  const [unfold, setUnfold] = useState(0);
  const [unfoldTarget, setUnfoldTarget] = useState(0);
  const [showSheet, setShowSheet] = useState(false);
  const [ready, setReady] = useState(false);
  const [isoUrl, setIsoUrl] = useState<string | null>(null);
  const model = useMemo(() => projectionModels.find((m) => m.id === modelId) ?? projectionModels[0], [modelId]);

  useEffect(() => {
    let disposed = false;
    let engine: ProjectionEngine | null = null;
    import("./projection-engine").then(({ ProjectionEngine }) => {
      if (disposed || !hostRef.current) return;
      engine = new ProjectionEngine(hostRef.current);
      engine.onUnfoldChange = (v) => setUnfold(v);
      engine.onUserRotate = () => setPreset("iso");
      engineRef.current = engine;
      setReady(true);
    });
    return () => {
      disposed = true;
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const e = engineRef.current;
    if (!e || !ready) return;
    e.setModel(model);
    e.goTo(preset === "sheet" ? "sheet" : preset, true);
    // chỉ dựng lại khi đổi vật thể
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, ready]);

  useEffect(() => {
    if (!ready || !showSheet) return;
    const id = requestAnimationFrame(() => setIsoUrl(engineRef.current?.snapshotIso() ?? null));
    return () => cancelAnimationFrame(id);
  }, [model, ready, showSheet]);

  useEffect(() => { engineRef.current?.setXray(xray); }, [xray, ready]);
  useEffect(() => { engineRef.current?.setDims(dims); }, [dims, ready]);

  const go = (p: CameraPreset) => {
    setPreset(p);
    engineRef.current?.goTo(p);
  };

  const togglePlanes = () => {
    const next = !planes;
    setPlanes(next);
    const e = engineRef.current;
    if (!e) return;
    e.setPlanes(next);
    if (!next) { e.setUnfoldImmediate(0); setUnfold(0); setUnfoldTarget(0); }
    const p = !next && preset === "sheet" ? "iso" : preset;
    setPreset(p);
    e.goTo(p);
  };

  const setFold = (open: boolean) => {
    const e = engineRef.current;
    if (!e) return;
    if (!planes) { setPlanes(true); e.setPlanes(true); }
    const t = open ? 1 : 0;
    setUnfoldTarget(t);
    e.setUnfoldTarget(t);
    const p: CameraPreset = open ? "sheet" : "iso";
    setPreset(p);
    e.goTo(p);
  };

  const onSlider = (v: number) => {
    const e = engineRef.current;
    if (!e) return;
    if (!planes) { setPlanes(true); e.setPlanes(true); }
    e.setUnfoldImmediate(v);
    setUnfold(v);
    setUnfoldTarget(v);
  };

  const pickModel = (id: string) => {
    setModelId(id);
    setShowSheet(false);
    setXray(projectionModels.find((m) => m.id === id)?.group === "hidden" ? xray : false);
  };

  const step = !planes ? 1 : unfold < 0.02 ? 2 : 3;

  return (
    <div className="pj-shell">
      <section className="pj-models" aria-label="Chọn vật thể">
        {projectionGroups.map((g) => (
          <div key={g.key} className="pj-model-group">
            <span>{g.label}</span>
            <div>
              {projectionModels.filter((m) => m.group === g.key).map((m) => (
                <button key={m.id} type="button" className={`pj-chip ${m.id === modelId ? "active" : ""}`} onClick={() => pickModel(m.id)}>{m.name}</button>
              ))}
            </div>
          </div>
        ))}
      </section>

      <div className="pj-main">
        <div className="pj-stage-wrap">
          <div className="pj-viewbar" role="toolbar" aria-label="Góc nhìn">
            {(Object.keys(VIEW_LABELS) as (keyof typeof VIEW_LABELS)[]).map((k) => (
              <button key={k} type="button" className={`pj-view ${preset === k ? "active" : ""}`} data-view={k} onClick={() => go(k)}>{VIEW_LABELS[k]}</button>
            ))}
          </div>
          <div ref={hostRef} className="pj-stage" aria-label={`Mô hình 3D: ${model.name}. Kéo để xoay, cuộn để phóng to.`} />
          {!ready ? <div className="pj-loading">Đang tải mô hình 3D…</div> : null}
          <p className="pj-hint">{preset === "sheet" ? "Ba hình chiếu đã nằm trên cùng một mặt phẳng bản vẽ. Góc dưới bên phải là hình 3D của vật thể để em đối chiếu." : "Kéo chuột (hoặc vuốt) để xoay · cuộn (hoặc chụm hai ngón) để phóng to."}</p>
        </div>

        <aside className="pj-panel">
          <div className="pj-object">
            <small>VẬT THỂ</small>
            <h2>{model.name}</h2>
            <p>{model.note}</p>
          </div>

          <ol className="pj-steps">
            <li className={step === 1 ? "current" : "done"}>
              <strong>Quan sát vật thể</strong>
              <span>Xoay vật, rồi bấm ①②③ để nhìn vuông góc từ trước, từ trên, từ trái.</span>
            </li>
            <li className={step === 2 ? "current" : step > 2 ? "done" : ""}>
              <strong>Chiếu lên 3 mặt phẳng</strong>
              <span>Hình chiếu đứng trên mặt phẳng phía sau, hình chiếu bằng ở dưới, hình chiếu cạnh bên phải.</span>
              <button type="button" className={`pj-toggle ${planes ? "on" : ""}`} onClick={togglePlanes}>{planes ? "Ẩn mặt phẳng chiếu" : "Hiện mặt phẳng chiếu"}</button>
            </li>
            <li className={step === 3 ? "current" : ""}>
              <strong>Mở các mặt phẳng chiếu</strong>
              <span>Mặt phẳng chiếu bằng mở xuống dưới, mặt phẳng chiếu cạnh mở sang phải. Góc còn trống hiện hình 3D của vật thể.</span>
              <div className="pj-fold">
                <button type="button" className="pj-toggle" onClick={() => setFold(unfoldTarget < 0.5)}>{unfoldTarget < 0.5 ? "Mở ra ↘" : "Gập lại ↖"}</button>
                <input type="range" min={0} max={1} step={0.01} value={unfold} aria-label="Mức mở mặt phẳng chiếu" onChange={(e) => onSlider(Number(e.target.value))} />
              </div>
            </li>
          </ol>

          <label className="pj-switch">
            <input type="checkbox" checked={xray} onChange={(e) => setXray(e.target.checked)} />
            <span>Nhìn xuyên vật thể (hiện cạnh khuất bằng nét đứt)</span>
          </label>

          <label className="pj-switch">
            <input type="checkbox" checked={dims} onChange={(e) => setDims(e.target.checked)} />
            <span>Hiện kích thước (mm)</span>
          </label>

          <ul className="pj-legend" aria-label="Chú thích">
            <li><i className="front" /> ① Hình chiếu đứng</li>
            <li><i className="top" /> ② Hình chiếu bằng</li>
            <li><i className="left" /> ③ Hình chiếu cạnh</li>
          </ul>
        </aside>
      </div>

      <section className="pj-sheet-card">
        <div className="pj-sheet-head">
          <div>
            <small>TỰ KIỂM TRA</small>
            <h3>Bản vẽ 3 hình chiếu của {model.name.toLowerCase()}</h3>
            <p>Em hãy vẽ 3 hình chiếu ra giấy trước, sau đó bấm nút để so sánh với bản vẽ chuẩn. Bật “Hiện kích thước” để xem cả cách ghi kích thước.</p>
          </div>
          <button type="button" className="pj-toggle" onClick={() => setShowSheet((v) => !v)}>{showSheet ? "Ẩn bản vẽ" : "Xem bản vẽ"}</button>
        </div>
        {showSheet ? <ThreeViewSheet model={model} dims={dims} isoUrl={isoUrl} /> : null}
      </section>
    </div>
  );
}

function ThreeViewSheet({ model, dims, isoUrl }: { model: ProjectionModel; dims: boolean; isoUrl: string | null }) {
  const [L, D, H] = model.size;
  const G = Math.max(L, D, H) * 0.35 + 22;
  const pad = 26;
  const W = L + G + D + pad * 2, Ht = H + G + D + pad * 2 + 6;
  // gốc toạ độ: hình chiếu đứng đặt góc dưới-trái tại (pad, pad + H)
  const fx = pad, fy = pad + H;
  const origin: Record<ViewKey, [number, number]> = { front: [fx, fy], top: [fx, fy + G + D], left: [fx + L + G, fy] };
  const toSvg = (ox: number, oy: number) => ([u, v]: [number, number]) => [ox + u, oy - v] as const;
  const draw = (view: View, key: ViewKey) => {
    const tr = toSvg(...origin[key]);
    return view.flatMap((s, i) => strokeSegments(s, 0.8).map(([a, b], j) => {
      const A = tr(a), B = tr(b);
      return <line key={`${key}-${i}-${j}`} x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} className={`pj-line ${s.kind}`} />;
    }));
  };
  const dimEls = dims ? model.dims.map((d, i) => {
    const tr = toSvg(...origin[d.view]);
    const sh = dimShape(d, 2.6);
    const [tx, ty] = tr(sh.at);
    return (
      <g key={`d${i}`}>
        {sh.segs.map(([a, b], j) => { const A = tr(a), B = tr(b); return <line key={j} x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} className="pj-line dim" />; })}
        <text x={tx} y={ty} className="pj-dim" transform={sh.vertical ? `rotate(-90 ${tx} ${ty})` : undefined}>{sh.text}</text>
      </g>
    );
  }) : null;
  const capY = dims ? 16 : 9;
  return (
    <svg className="pj-sheet" viewBox={`0 0 ${W} ${Ht}`} role="img" aria-label={`Ba hình chiếu vuông góc của ${model.name}`}>
      {draw(model.views.front, "front")}
      {draw(model.views.top, "top")}
      {draw(model.views.left, "left")}
      {dimEls}
      <text x={fx + L / 2} y={fy + capY} className="pj-cap">Hình chiếu đứng</text>
      <text x={fx + L / 2} y={fy + G + D + capY} className="pj-cap">Hình chiếu bằng</text>
      <text x={fx + L + G + D / 2} y={fy + capY} className="pj-cap">Hình chiếu cạnh</text>
      {isoUrl ? (() => {
        // góc trống bên phải hình chiếu bằng: đặt hình 3D của vật thể để đối chiếu
        const bx = fx + L + G - 6, by = fy + G - 4, bw = W - bx - 4, bh = Ht - by - 12;
        return (
          <g>
            <image href={isoUrl} x={bx} y={by} width={bw} height={bh} preserveAspectRatio="xMidYMid meet" />
            <text x={bx + bw / 2} y={Ht - 6} className="pj-cap iso">Vật thể (hình 3D)</text>
          </g>
        );
      })() : null}
    </svg>
  );
}
