// Tạo gói SCORM 1.2 cho từng module "Kiểm tra nhanh" Công nghệ 8 (mỗi module một gói, để gắn vào từng Module trên Canvas).
// Gói chỉ chứa trang bọc: nhúng trang làm bài trên web, chuyển tên/mã học sinh từ Canvas vào,
// và báo điểm (0–100, điểm cao nhất), trạng thái passed (đúng hết) về Canvas.
//
// Chạy: node scripts/build-cn8-scorm.mjs [thư mục xuất thêm]
// Kết quả: public/cong-nghe-8/scorm/CN8_KTN<số>_<module>.zip

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://physics-lsts.vercel.app";
const MODULES = [
  { order: 1, key: "net-ve", title: "Khổ giấy, nét vẽ và ghi kích thước", before: "KTTX lần 1" },
  { order: 2, key: "goi-do", title: "Ba hình chiếu vuông góc", before: "KTTX lần 2" },
  { order: 3, key: "lo-tru", title: "Hình chiếu có cạnh khuất", before: "KTTX lần 3" },
  { order: 4, key: "mat-bang-phong", title: "Đọc phiếu đo và vẽ mặt bằng một phòng", before: "Bài giữa kì" },
  { order: 5, key: "ban-ve-nha", title: "Bản vẽ nhà một tầng và đồ đạc", before: "Bài cuối kì" },
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function manifest(m) {
  const id = `CN8_KTN${m.order}_${m.key.replace(/-/g, "_").toUpperCase()}`;
  const title = `CN8 · Kiểm tra nhanh ${m.order}: ${m.title}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG_${id}">
    <organization identifier="ORG_${id}">
      <title>${esc(title)}</title>
      <item identifier="ITEM_${id}" identifierref="RES_${id}">
        <title>${esc(title)}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_${id}" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>
`;
}

function page(m) {
  const src = `${BASE}/cong-nghe-8/kiem-tra-nhanh/${m.key}?scorm=1`;
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CN8 · Kiểm tra nhanh ${m.order}: ${esc(m.title)}</title>
<style>
  html, body { margin: 0; height: 100%; background: #fffdf6; font-family: system-ui, sans-serif; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  #bar { position: fixed; right: 10px; bottom: 8px; font-size: 12px; }
  #bar a { color: #555; background: rgba(255,255,255,.9); padding: 3px 8px; border-radius: 8px; text-decoration: none; border: 1px solid #ddd; }
</style>
</head>
<body>
<iframe id="app" title="Kiểm tra nhanh ${m.order}" allow="fullscreen"></iframe>
<div id="bar"><a href="${src.replace("?scorm=1", "")}" target="_blank" rel="noopener">Mở trong tab mới ↗</a></div>
<script>
(function () {
  var ORIGIN = ${JSON.stringify(BASE)};
  var SRC = ${JSON.stringify(src)};
  var frame = document.getElementById("app");

  // Tìm SCORM 1.2 API (window.API) ở các khung cha hoặc cửa sổ mở trang.
  function find(win) {
    for (var i = 0; win && i < 12; i++) {
      try { if (win.API) return win.API; } catch (e) {}
      if (!win.parent || win.parent === win) break;
      win = win.parent;
    }
    return null;
  }
  var api = find(window) || (window.opener ? find(window.opener) : null);
  var live = false;
  function get(k) { try { return live ? String(api.LMSGetValue(k) || "") : ""; } catch (e) { return ""; } }
  function set(k, v) { try { if (live) api.LMSSetValue(k, String(v)); } catch (e) {} }
  function commit() { try { if (live) api.LMSCommit(""); } catch (e) {} }

  if (api) {
    try { live = String(api.LMSInitialize("")) === "true"; } catch (e) { live = false; }
  }
  var status = get("cmi.core.lesson_status");
  if (live && (status === "" || status === "not attempted")) { set("cmi.core.lesson_status", "incomplete"); commit(); }
  if (live) set("cmi.core.exit", "suspend");

  // "Nguyễn, Văn An" (Canvas) → "Văn An Nguyễn"
  var rawName = get("cmi.core.student_name");
  var parts = rawName.split(",");
  var name = parts.length === 2 ? (parts[1].trim() + " " + parts[0].trim()).trim() : rawName.trim();
  var init = { type: "cn8-init", learnerId: get("cmi.core.student_id"), learnerName: name, suspend: get("cmi.suspend_data") };

  window.addEventListener("message", function (ev) {
    if (ev.origin !== ORIGIN || ev.source !== frame.contentWindow || !ev.data || ev.data.type !== "cn8") return;
    var d = ev.data;
    if (d.event === "ready") {
      frame.contentWindow.postMessage(init, ORIGIN);
    } else if (d.event === "state") {
      var score = Math.max(0, Math.min(100, Math.round(Number(d.score) || 0)));
      set("cmi.core.score.min", 0);
      set("cmi.core.score.max", 100);
      set("cmi.core.score.raw", score);
      set("cmi.core.lesson_status", d.passed ? "passed" : (d.complete ? "completed" : "incomplete"));
      if (typeof d.suspend === "string" && d.suspend.length < 4000) { set("cmi.suspend_data", d.suspend); init.suspend = d.suspend; }
      commit();
    }
  });

  var finished = false;
  function finish() {
    if (finished || !live) return;
    finished = true;
    commit();
    try { api.LMSFinish(""); } catch (e) {}
  }
  window.addEventListener("pagehide", finish);
  window.addEventListener("beforeunload", finish);

  frame.src = SRC;
})();
</script>
</body>
</html>
`;
}

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outDir = join(root, "public/cong-nghe-8/scorm");
const extra = process.argv[2] ? resolve(process.argv[2]) : null;
mkdirSync(outDir, { recursive: true });
if (extra) mkdirSync(extra, { recursive: true });

for (const m of MODULES) {
  const work = mkdtempSync(join(tmpdir(), "cn8-scorm-"));
  writeFileSync(join(work, "imsmanifest.xml"), manifest(m));
  writeFileSync(join(work, "index.html"), page(m));
  const name = `CN8_KTN${m.order}_${m.key}.zip`;
  const zipPath = join(outDir, name);
  rmSync(zipPath, { force: true });
  execFileSync("zip", ["-X", "-q", zipPath, "imsmanifest.xml", "index.html"], { cwd: work });
  if (extra) cpSync(zipPath, join(extra, name));
  rmSync(work, { recursive: true, force: true });
  console.log("✓", name, `(${m.before})`);
}
