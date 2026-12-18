import { crc32 } from "node:zlib";
import { SITE_ORIGIN, type Lesson } from "./lessons";
import { subjects } from "./subjects";

// A SCORM 1.2 package that only wraps the web page: lessons are fixed once on
// the website and every package already on Canvas follows. The wrapper hands
// the Canvas identity to the page and passes score/completion back.

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const label = (lesson: Lesson) => `${subjects.find((subject) => subject.key === lesson.subject)!.label} · ${lesson.title}`;

function manifest(lesson: Lesson) {
  const id = lesson.key.replace(/-/g, "_").toUpperCase();
  const title = esc(label(lesson));
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="ORG_${id}">
    <organization identifier="ORG_${id}">
      <title>${title}</title>
      <item identifier="ITEM_${id}" identifierref="RES_${id}"><title>${title}</title></item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_${id}" type="webcontent" adlcp:scormtype="sco" href="index.html"><file href="index.html"/></resource>
  </resources>
</manifest>
`;
}

function wrapperPage(lesson: Lesson) {
  const url = `${SITE_ORIGIN}${lesson.path}`;
  const embedded = `${url}${lesson.path.includes("?") ? "&" : "?"}scorm=1`;
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(label(lesson))}</title>
<style>
  html, body { margin: 0; height: 100%; background: #fffdf6; font-family: system-ui, sans-serif; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  #bar { position: fixed; right: 10px; bottom: 8px; font-size: 12px; }
  #bar a { color: #555; background: rgba(255,255,255,.9); padding: 3px 8px; border-radius: 8px; text-decoration: none; border: 1px solid #ddd; }
</style>
</head>
<body>
<iframe id="app" title="${esc(lesson.title)}" allow="fullscreen"></iframe>
<div id="bar"><a href="${esc(url)}" target="_blank" rel="noopener">Mở trong tab mới ↗</a></div>
<script>
(function () {
  var ORIGIN = ${JSON.stringify(SITE_ORIGIN)};
  var SCORED = ${lesson.scored};
  var frame = document.getElementById("app");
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
  if (api) { try { live = String(api.LMSInitialize("")) === "true"; } catch (e) {} }
  var status = get("cmi.core.lesson_status");
  if (live && (status === "" || status === "not attempted")) { set("cmi.core.lesson_status", "incomplete"); commit(); }
  if (live) set("cmi.core.exit", "suspend");

  // Canvas: "Nguyễn, Văn An" -> "Văn An Nguyễn"
  var parts = get("cmi.core.student_name").split(",");
  var name = (parts.length === 2 ? parts[1].trim() + " " + parts[0].trim() : parts.join(",")).trim();
  var init = { type: "cn8-init", learnerId: get("cmi.core.student_id"), learnerName: name, suspend: get("cmi.suspend_data") };
  var timer = 0;

  window.addEventListener("message", function (ev) {
    if (ev.origin !== ORIGIN || ev.source !== frame.contentWindow || !ev.data || ev.data.type !== "cn8") return;
    var d = ev.data;
    if (d.event === "ready") {
      frame.contentWindow.postMessage(init, ORIGIN);
    } else if (d.event === "active" && !SCORED && !timer) {
      // The lesson is really on screen (signed in, opened by the teacher).
      timer = setTimeout(function () {
        if (status !== "completed" && status !== "passed") { set("cmi.core.lesson_status", "completed"); commit(); }
      }, 60000);
    } else if (d.event === "state" && SCORED) {
      set("cmi.core.score.min", 0);
      set("cmi.core.score.max", 100);
      set("cmi.core.score.raw", Math.max(0, Math.min(100, Math.round(Number(d.score) || 0))));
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
  frame.src = ${JSON.stringify(embedded)};
})();
</script>
</body>
</html>
`;
}

/** A plain uncompressed zip: two small text files do not need a library. */
function zip(files: { name: string; text: string }[]) {
  const body: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const data = Buffer.from(file.text);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x0800, 2); // names are UTF-8
    common.writeUInt16LE(0x21, 8); // 1980-01-01, so identical lessons give identical files
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), common, name, data]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), common, tail, name]));
    body.push(local);
    offset += local.length;
  }
  const central = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...body, central, end]);
}

export function buildScormPackage(lesson: Lesson) {
  return zip([{ name: "imsmanifest.xml", text: manifest(lesson) }, { name: "index.html", text: wrapperPage(lesson) }]);
}
