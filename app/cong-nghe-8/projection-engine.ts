import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { dimShape, strokeSegments, type Dim, type Part, type Pt, type ProjectionModel, type View, type ViewKey } from "@/lib/projection-models";

export type CameraPreset = "iso" | "front" | "top" | "left" | "sheet";

const INK = 0x171717;
const BODY = 0xdbe7f6;
const PLANE_COLORS = { front: 0xbfe8c8, top: 0xcfe0ff, left: 0xffe1c7 };
const VIEW_COLORS = { front: 0xc42d21, top: 0x2457c5, left: 0xd77a00 };
const DIM_COLOR = 0x0f5b52;
// hướng nhìn của góc "Xoay 3D" (từ trước – trái – trên), dùng cho hình 3D ở góc trống của bản vẽ
const ISO_DIR = new THREE.Vector3(-0.62, 0.48, 0.62).normalize();

// mm (x phải, y ra sau, z lên) -> three (X, Y lên, Z hướng về người xem phía trước)
const MM_TO_THREE = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

function shapeFrom(outline: Pt[], holes?: { c: Pt; r: number }[]) {
  const s = new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, b)));
  for (const h of holes ?? []) {
    const p = new THREE.Path();
    p.absarc(h.c[0], h.c[1], h.r, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  return s;
}

function partGeometry(part: Part): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  let g: THREE.BufferGeometry;
  switch (part.type) {
    case "box": {
      const [dx, dy, dz] = part.size;
      g = new THREE.BoxGeometry(dx, dy, dz);
      m.makeTranslation(part.at[0] + dx / 2, part.at[1] + dy / 2, part.at[2] + dz / 2);
      break;
    }
    case "extrudeX":
      g = new THREE.ExtrudeGeometry(shapeFrom(part.outline, part.holes), { depth: part.length, bevelEnabled: false, curveSegments: 48 });
      m.set(0, 0, 1, part.x0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
      break;
    case "extrudeY":
      g = new THREE.ExtrudeGeometry(shapeFrom(part.outline, part.holes), { depth: part.length, bevelEnabled: false, curveSegments: 48 });
      m.set(1, 0, 0, 0, 0, 0, -1, part.y0 + part.length, 0, 1, 0, 0, 0, 0, 0, 1);
      break;
    case "extrudeZ":
      g = new THREE.ExtrudeGeometry(shapeFrom(part.outline, part.holes), { depth: part.length, bevelEnabled: false, curveSegments: 48 });
      m.makeTranslation(0, 0, part.z0);
      break;
    case "cylinderZ":
      g = new THREE.CylinderGeometry(part.r, part.r, part.h, 64);
      m.set(1, 0, 0, part.c[0], 0, 0, -1, part.c[1], 0, 1, 0, part.z0 + part.h / 2, 0, 0, 0, 1);
      break;
    case "coneZ": {
      const sides = part.sides ?? 64;
      g = new THREE.ConeGeometry(part.r, part.h, sides, 1, false, sides === 4 ? Math.PI / 4 : 0);
      m.set(1, 0, 0, part.c[0], 0, 0, -1, part.c[1], 0, 1, 0, part.z0 + part.h / 2, 0, 0, 0, 1);
      break;
    }
  }
  g.applyMatrix4(m);
  return g;
}

type Round = { a: number[]; b: number[]; r: number; cone?: boolean };

/** Trục của các mặt tròn xoay (khối trụ, khối nón, lỗ) để vẽ đường bao theo hướng nhìn. */
function partRounds(part: Part): Round[] {
  const out: Round[] = [];
  const roundOutline = (pts: Pt[]) => {
    if (pts.length < 16) return null;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { c: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] as Pt, r: (Math.max(...xs) - Math.min(...xs)) / 2 };
  };
  switch (part.type) {
    case "cylinderZ":
      out.push({ a: [part.c[0], part.c[1], part.z0], b: [part.c[0], part.c[1], part.z0 + part.h], r: part.r });
      break;
    case "coneZ":
      if ((part.sides ?? 64) > 8) out.push({ a: [part.c[0], part.c[1], part.z0], b: [part.c[0], part.c[1], part.z0 + part.h], r: part.r, cone: true });
      break;
    case "extrudeX": case "extrudeY": case "extrudeZ": {
      const circles = [...(part.holes ?? [])];
      const o = roundOutline(part.outline);
      if (o) circles.push(o);
      for (const h of circles) {
        const [p, q] = h.c;
        if (part.type === "extrudeX") out.push({ a: [part.x0, p, q], b: [part.x0 + part.length, p, q], r: h.r });
        else if (part.type === "extrudeY") out.push({ a: [p, part.y0, q], b: [p, part.y0 + part.length, q], r: h.r });
        else out.push({ a: [p, q, part.z0], b: [p, q, part.z0 + part.length], r: h.r });
      }
      break;
    }
  }
  return out;
}

function fatLines(segments: number[], color: number, width: number, dashed = false) {
  const geo = new LineSegmentsGeometry();
  geo.setPositions(segments);
  const mat = new LineMaterial({ color, linewidth: width, dashed, dashSize: 3.5, gapSize: 2.2, worldUnits: false });
  const lines = new LineSegments2(geo, mat);
  if (dashed) lines.computeLineDistances();
  return lines;
}

function arrowLabel(text: string, color: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#" + color.toString(16).padStart(6, "0");
  ctx.beginPath(); ctx.arc(64, 64, 56, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.font = "bold 72px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 64, 68);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  sprite.renderOrder = 10;
  return sprite;
}

function textSprite(text: string, color: number) {
  const c = document.createElement("canvas");
  const ctx0 = c.getContext("2d")!;
  const font = "600 64px Arial, sans-serif";
  ctx0.font = font;
  const w = Math.ceil(ctx0.measureText(text).width) + 20;
  c.width = w; c.height = 80;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "rgba(255,253,248,0.85)";
  ctx.fillRect(0, 6, w, 68);
  ctx.font = font;
  ctx.fillStyle = "#" + color.toString(16).padStart(6, "0");
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, 42);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.renderOrder = 9;
  return { sprite, aspect: w / 80 };
}

export class ProjectionEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
  private controls: OrbitControls;
  private root = new THREE.Group();
  private objectGroup = new THREE.Group();
  private planesGroup = new THREE.Group();
  private arrowsGroup = new THREE.Group();
  /** Bản sao vật thể nhìn theo hướng 3D, đặt ở góc trống khi các mặt phẳng chiếu đã mở ra. */
  private isoGroup = new THREE.Group();
  private isoMeshMats: THREE.MeshLambertMaterial[] = [];
  private isoLineMats: LineMaterial[] = [];
  private p2 = new THREE.Group();
  private p3 = new THREE.Group();
  private hiddenLines: LineSegments2 | null = null;
  private silVisible: LineSegments2 | null = null;
  private silHidden: LineSegments2 | null = null;
  private rounds: { a: THREE.Vector3; b: THREE.Vector3; r: number; cone?: boolean }[] = [];
  private lastDir = new THREE.Vector3();
  private bodyMaterials: THREE.MeshLambertMaterial[] = [];
  private edgeMaterials: LineMaterial[] = [];
  private allLineMaterials = new Set<LineMaterial>();
  private frame = 0;
  private ro: ResizeObserver;
  private dims = { L: 1, D: 1, H: 1, g: 1, m: 1 };
  private unfold = 0;
  private unfoldTarget = 0;
  private showPlanes = false;
  private xray = false;
  private showDims = false;
  private dimGroups: THREE.Group[] = [];
  private camAnim: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; sFrom: number; sTo: number; t: number } | null = null;
  private halfSize = 60;
  onUnfoldChange?: (v: number) => void;
  onUserRotate?: () => void;

  constructor(private host: HTMLDivElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0xfffdf8);
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = "none";

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-0.6, 1, 0.8);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(1, -0.3, 0.4);
    this.scene.add(fill);

    this.root.add(this.objectGroup, this.planesGroup, this.arrowsGroup, this.isoGroup);
    this.scene.add(this.root);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minZoom = 0.4;
    this.controls.maxZoom = 4;
    this.renderer.domElement.addEventListener("pointerdown", () => {
      if (!this.controls.enableRotate) return;
      this.camAnim = null;
      this.setArrowsAllowed(true);
      this.onUserRotate?.();
    });

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    const loop = () => {
      this.frame = requestAnimationFrame(loop);
      this.tick();
    };
    loop();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.ro.disconnect();
    this.controls.dispose();
    this.clearGroup(this.root);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private clearGroup(g: THREE.Object3D) {
    g.traverse((o) => {
      const any = o as THREE.Mesh;
      any.geometry?.dispose?.();
      const mat = any.material as THREE.Material | THREE.Material[] | undefined;
      const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const x of mats) { (x as THREE.SpriteMaterial).map?.dispose(); x.dispose(); }
    });
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.allLineMaterials.forEach((m) => m.resolution.set(w, h));
    this.applyFrustum(this.halfSize);
  }

  private applyFrustum(half: number) {
    this.halfSize = half;
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    const a = w / h;
    this.camera.left = -half * a; this.camera.right = half * a;
    this.camera.top = half; this.camera.bottom = -half;
    this.camera.updateProjectionMatrix();
  }

  private track(m: LineMaterial) {
    this.allLineMaterials.add(m);
    m.resolution.set(this.host.clientWidth || 1, this.host.clientHeight || 1);
    return m;
  }

  setModel(model: ProjectionModel) {
    this.clearGroup(this.objectGroup); this.objectGroup.clear();
    this.clearGroup(this.planesGroup); this.planesGroup.clear();
    this.clearGroup(this.arrowsGroup); this.arrowsGroup.clear();
    this.clearGroup(this.isoGroup); this.isoGroup.clear();
    this.isoMeshMats = []; this.isoLineMats = [];
    this.allLineMaterials.clear();
    this.bodyMaterials = []; this.edgeMaterials = [];

    const [L, D, H] = model.size;
    const big = Math.max(L, D, H);
    this.dims = { L, D, H, g: big * 0.45, m: big * 0.26 };
    const center = new THREE.Matrix4().makeTranslation(-L / 2, -H / 2, D / 2).multiply(MM_TO_THREE);

    const visible: number[] = [];
    this.rounds = [];
    for (const part of model.parts) {
      for (const r of partRounds(part)) {
        this.rounds.push({ a: new THREE.Vector3(...r.a).applyMatrix4(center), b: new THREE.Vector3(...r.b).applyMatrix4(center), r: r.r, cone: r.cone });
      }
      const g = partGeometry(part);
      g.applyMatrix4(center);
      g.computeVertexNormals();
      const mat = new THREE.MeshLambertMaterial({ color: BODY, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: THREE.DoubleSide });
      this.bodyMaterials.push(mat);
      this.objectGroup.add(new THREE.Mesh(g, mat));
      const e = new THREE.EdgesGeometry(g, 20);
      visible.push(...(e.attributes.position.array as Float32Array));
      e.dispose();
    }
    const vis = fatLines(visible, INK, 2.6);
    this.track(vis.material as LineMaterial);
    this.edgeMaterials.push(vis.material as LineMaterial);
    vis.renderOrder = 3;
    this.objectGroup.add(vis);

    const hid = fatLines(visible, 0x5a5a5a, 1.6, true);
    const hm = this.track(hid.material as LineMaterial);
    hm.depthFunc = THREE.GreaterDepth;
    hm.depthWrite = false;
    hid.renderOrder = 2;
    hid.visible = this.xray;
    this.hiddenLines = hid;
    this.objectGroup.add(hid);

    this.silVisible = fatLines([0, 0, 0, 0, 0, 0], INK, 2.6);
    this.track(this.silVisible.material as LineMaterial);
    this.edgeMaterials.push(this.silVisible.material as LineMaterial);
    this.silVisible.renderOrder = 3;
    this.silHidden = fatLines([0, 0, 0, 0, 0, 0], 0x5a5a5a, 1.6, true);
    const shm = this.track(this.silHidden.material as LineMaterial);
    shm.depthFunc = THREE.GreaterDepth;
    shm.depthWrite = false;
    this.silHidden.renderOrder = 2;
    this.silHidden.visible = this.xray;
    this.objectGroup.add(this.silVisible, this.silHidden);
    this.lastDir.set(0, 0, 0);

    this.dimGroups = [];
    const objDims = this.dimGroup(model.dims, {
      front: ([u, v]) => new THREE.Vector3(u, D / 2, v).applyMatrix4(center),
      top: ([u, v]) => new THREE.Vector3(u, v, 0).applyMatrix4(center),
      left: ([u, v]) => new THREE.Vector3(0, D - u, v).applyMatrix4(center),
    }, 1, true);
    this.objectGroup.add(objDims);

    this.buildPlanes(model);
    this.buildIsoCorner(model, center);
    this.buildArrows();
    this.setUnfoldImmediate(this.unfold);
    this.setPlanes(this.showPlanes);
  }

  private buildPlanes(model: ProjectionModel) {
    const { L, D, H, g, m } = this.dims;
    const P1z = -(D / 2 + g), P2y = -(H / 2 + g), P3x = L / 2 + g;
    const eps = 0.25;
    const x0 = -(L / 2 + m), y1 = H / 2 + m, z1 = D / 2 + m;
    const planeMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const outline = (pts: THREE.Vector3[]) => {
      const seg: number[] = [];
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; seg.push(a.x, a.y, a.z, b.x, b.y, b.z); }
      const l = fatLines(seg, 0x6b8f71, 1.2);
      this.track(l.material as LineMaterial);
      return l;
    };

    // P1 – mặt phẳng chiếu đứng (phía sau vật)
    const w1 = P3x - x0, h1 = y1 - P2y;
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(w1, h1), planeMat(PLANE_COLORS.front));
    p1.position.set((x0 + P3x) / 2, (P2y + y1) / 2, P1z);
    this.planesGroup.add(p1, outline([new THREE.Vector3(x0, P2y, P1z), new THREE.Vector3(P3x, P2y, P1z), new THREE.Vector3(P3x, y1, P1z), new THREE.Vector3(x0, y1, P1z)]));
    const mapFront = ([u, v]: Pt) => new THREE.Vector3(u - L / 2, v - H / 2, P1z + eps);
    this.planesGroup.add(this.viewLines(model.views.front, mapFront, VIEW_COLORS.front));
    this.planesGroup.add(this.dimGroup(model.dims, { front: mapFront }, 1.7));

    // P2 – mặt phẳng chiếu bằng (phía dưới), quay quanh bản lề P1∩P2
    this.p2 = new THREE.Group();
    this.p2.position.set(0, P2y, P1z);
    const d2 = z1 - P1z;
    const p2m = new THREE.Mesh(new THREE.PlaneGeometry(w1, d2), planeMat(PLANE_COLORS.top));
    p2m.rotation.x = -Math.PI / 2;
    p2m.position.set((x0 + P3x) / 2, 0, d2 / 2);
    this.p2.add(p2m, outline([new THREE.Vector3(x0, 0, 0), new THREE.Vector3(P3x, 0, 0), new THREE.Vector3(P3x, 0, d2), new THREE.Vector3(x0, 0, d2)]));
    const mapTop = ([u, v]: Pt) => new THREE.Vector3(u - L / 2, eps, D / 2 - v - P1z);
    this.p2.add(this.viewLines(model.views.top, mapTop, VIEW_COLORS.top));
    this.p2.add(this.dimGroup(model.dims, { top: mapTop }, 1.7));
    this.planesGroup.add(this.p2);

    // P3 – mặt phẳng chiếu cạnh (bên phải), quay quanh bản lề P1∩P3
    this.p3 = new THREE.Group();
    this.p3.position.set(P3x, 0, P1z);
    const p3m = new THREE.Mesh(new THREE.PlaneGeometry(d2, h1), planeMat(PLANE_COLORS.left));
    p3m.rotation.y = Math.PI / 2;
    p3m.position.set(0, (P2y + y1) / 2, d2 / 2);
    this.p3.add(p3m, outline([new THREE.Vector3(0, P2y, 0), new THREE.Vector3(0, y1, 0), new THREE.Vector3(0, y1, d2), new THREE.Vector3(0, P2y, d2)]));
    const mapLeft = ([u, v]: Pt) => new THREE.Vector3(-eps, v - H / 2, u - D / 2 - P1z);
    this.p3.add(this.viewLines(model.views.left, mapLeft, VIEW_COLORS.left));
    this.p3.add(this.dimGroup(model.dims, { left: mapLeft }, 1.7));
    this.planesGroup.add(this.p3);
  }

  private viewLines(view: View, map: (p: Pt) => THREE.Vector3, color: number) {
    const group = new THREE.Group();
    const byKind: Record<string, number[]> = { visible: [], hidden: [], center: [] };
    for (const s of view) {
      for (const [a, b] of strokeSegments(s)) {
        const A = map(a), B = map(b);
        byKind[s.kind].push(A.x, A.y, A.z, B.x, B.y, B.z);
      }
    }
    if (byKind.visible.length) { const l = fatLines(byKind.visible, color, 2.6); this.track(l.material as LineMaterial); group.add(l); }
    if (byKind.hidden.length) { const l = fatLines(byKind.hidden, color, 1.6); this.track(l.material as LineMaterial); group.add(l); }
    if (byKind.center.length) { const l = fatLines(byKind.center, color, 1.2); this.track(l.material as LineMaterial); group.add(l); }
    return group;
  }

  /** Kích thước của các hình chiếu: đường kích thước, đường gióng (nét mảnh) và chữ số. */
  private dimGroup(dims: Dim[], maps: Partial<Record<ViewKey, (p: Pt) => THREE.Vector3>>, textScale = 1, overlay = false) {
    const group = new THREE.Group();
    const big = Math.max(this.dims.L, this.dims.D, this.dims.H);
    const th = Math.max(4.2, big * 0.058) * textScale;
    const seg: number[] = [];
    for (const d of dims) {
      const map = maps[d.view];
      if (!map) continue;
      const sh = dimShape(d, Math.max(3, big * 0.04));
      for (const [a, b] of sh.segs) { const A = map(a), B = map(b); seg.push(A.x, A.y, A.z, B.x, B.y, B.z); }
      const { sprite, aspect } = textSprite(sh.text, DIM_COLOR);
      const w = th * aspect;
      sprite.scale.set(w, th, 1);
      const at: Pt = sh.vertical ? [sh.at[0] - w / 2, sh.at[1]] : [sh.at[0], sh.at[1] + th / 2];
      sprite.position.copy(map(at));
      group.add(sprite);
    }
    if (seg.length) {
      const l = fatLines(seg, DIM_COLOR, 1.3);
      this.track(l.material as LineMaterial);
      l.renderOrder = overlay ? 8 : 4;
      if (overlay) (l.material as LineMaterial).depthTest = false;
      group.add(l);
    }
    group.visible = this.showDims;
    this.dimGroups.push(group);
    return group;
  }

  setDims(on: boolean) {
    this.showDims = on;
    for (const g of this.dimGroups) g.visible = on;
  }

  /**
   * Hình 3D của vật thể ở góc dưới bên phải – góc còn trống khi đã mở 3 mặt phẳng chiếu –
   * để học sinh nhìn cùng lúc vật thể và ba hình chiếu của nó.
   */
  private buildIsoCorner(model: ProjectionModel, center: THREE.Matrix4) {
    const { L, D, H, g, m } = this.dims;
    const inner = new THREE.Group();
    const edges: number[] = [];
    for (const part of model.parts) {
      const geo = partGeometry(part);
      geo.applyMatrix4(center);
      geo.computeVertexNormals();
      const mat = new THREE.MeshLambertMaterial({ color: BODY, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, transparent: true, opacity: 0 });
      this.isoMeshMats.push(mat);
      inner.add(new THREE.Mesh(geo, mat));
      const e = new THREE.EdgesGeometry(geo, 20);
      edges.push(...(e.attributes.position.array as Float32Array));
      e.dispose();
    }
    // đường bao của mặt trụ, mặt nón theo hướng nhìn cố định
    const look = ISO_DIR.clone().negate();
    for (const c of this.rounds) {
      const u = c.b.clone().sub(c.a).normalize();
      const n = u.clone().cross(look);
      if (n.length() < 0.02) continue;
      n.normalize().multiplyScalar(c.r);
      for (const s of [1, -1]) {
        const p = c.a.clone().addScaledVector(n, s);
        const q = c.cone ? c.b.clone() : c.b.clone().addScaledVector(n, s);
        edges.push(p.x, p.y, p.z, q.x, q.y, q.z);
      }
    }
    const lines = fatLines(edges, INK, 2);
    const lm = this.track(lines.material as LineMaterial);
    lm.transparent = true; lm.opacity = 0;
    this.isoLineMats.push(lm);
    lines.renderOrder = 3;
    inner.add(lines);
    // quay để hướng nhìn 3D trùng với hướng nhìn thẳng vào bản vẽ
    const rot = new THREE.Matrix4().lookAt(ISO_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    inner.quaternion.setFromRotationMatrix(rot).invert();
    inner.updateMatrixWorld(true);
    const box = new THREE.Box3();
    inner.traverse((o) => { if ((o as THREE.Mesh).isMesh) box.expandByObject(o); });
    const size = box.getSize(new THREE.Vector3());
    const mid = box.getCenter(new THREE.Vector3());
    const P1z = -(D / 2 + g), P2y = -(H / 2 + g), P3x = L / 2 + g;
    const d2 = D + m + g;
    const s = (0.78 * d2) / Math.max(size.x, size.y);
    this.isoGroup.scale.setScalar(s);
    this.isoGroup.position.set(P3x + d2 / 2 - mid.x * s, P2y - d2 / 2 - mid.y * s + d2 * 0.04, P1z + Math.max(L, D, H) * 2);
    this.isoGroup.add(inner);
    const { sprite, aspect } = textSprite("Vật thể", 0x4a4a4a);
    const th = Math.max(L, D, H) * 0.075 / s;
    sprite.scale.set(th * aspect, th, 1);
    sprite.position.set(mid.x, mid.y - (d2 * 0.47) / s, 0);
    (sprite.material as THREE.SpriteMaterial).transparent = true;
    (sprite.material as THREE.SpriteMaterial).opacity = 0;
    this.isoGroup.add(sprite);
    this.isoGroup.visible = false;
  }

  /** Ảnh PNG của hình 3D ở góc trống (dùng cho bản vẽ tự kiểm tra). */
  snapshotIso(px = 420): string | null {
    const inner = this.isoGroup.children[0];
    if (!inner) return null;
    const box = new THREE.Box3();
    inner.traverse((o) => { if ((o as THREE.Mesh).isMesh) box.expandByObject(o); });
    if (box.isEmpty()) return null;
    const size = box.getSize(new THREE.Vector3());
    const mid = box.getCenter(new THREE.Vector3());
    const half = Math.max(size.x, size.y) / 2 * 1.06;
    const cam = new THREE.OrthographicCamera(mid.x - half, mid.x + half, mid.y + half, mid.y - half, -1e5, 1e5);
    cam.position.set(0, 0, 1e4); cam.lookAt(0, 0, 0);
    const saved = { obj: this.objectGroup.visible, planes: this.planesGroup.visible, arrows: this.arrowsGroup.visible, iso: this.isoGroup.visible, label: this.isoGroup.children[1]?.visible ?? false };
    const op = { mesh: this.isoMeshMats.map((x) => x.opacity), line: this.isoLineMats.map((x) => x.opacity) };
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.objectGroup.visible = this.planesGroup.visible = this.arrowsGroup.visible = false;
    this.isoGroup.visible = true;
    if (this.isoGroup.children[1]) this.isoGroup.children[1].visible = false;
    this.isoMeshMats.forEach((x) => { x.opacity = 1; });
    this.isoLineMats.forEach((x) => { x.opacity = 1; x.resolution.set(px * 0.7, px * 0.7); });
    this.renderer.setSize(px, px, false);
    this.renderer.setClearColor(0xffffff);
    this.renderer.render(this.scene, cam);
    const url = this.renderer.domElement.toDataURL("image/png");
    this.renderer.setClearColor(0xfffdf8);
    this.renderer.setSize(w, h, false);
    this.isoLineMats.forEach((x) => x.resolution.set(w, h));
    this.isoMeshMats.forEach((x, i) => { x.opacity = op.mesh[i]; });
    this.isoLineMats.forEach((x, i) => { x.opacity = op.line[i]; });
    this.objectGroup.visible = saved.obj; this.planesGroup.visible = saved.planes; this.arrowsGroup.visible = saved.arrows;
    this.isoGroup.visible = saved.iso;
    if (this.isoGroup.children[1]) this.isoGroup.children[1].visible = saved.label;
    this.renderer.render(this.scene, this.camera);
    return url;
  }

  private buildArrows() {
    const { L, D, H } = this.dims;
    const len = Math.max(L, D, H) * 0.45;
    const mk = (dir: THREE.Vector3, origin: THREE.Vector3, color: number, label: string) => {
      const a = new THREE.ArrowHelper(dir, origin, len, color, len * 0.28, len * 0.16);
      const s = arrowLabel(label, color);
      const sz = Math.max(L, D, H) * 0.13;
      s.scale.set(sz, sz, sz);
      s.position.copy(origin).addScaledVector(dir, -sz * 0.7);
      this.arrowsGroup.add(a, s);
    };
    mk(new THREE.Vector3(0, 0, -1), new THREE.Vector3(L * 0.15, 0, D / 2 + len * 1.15), VIEW_COLORS.front, "1");
    mk(new THREE.Vector3(0, -1, 0), new THREE.Vector3(L * 0.15, H / 2 + len * 1.15, 0), VIEW_COLORS.top, "2");
    mk(new THREE.Vector3(1, 0, 0), new THREE.Vector3(-L / 2 - len * 1.15, 0, D * 0.15), VIEW_COLORS.left, "3");
  }

  private arrowsAllowed = true;
  setArrowsAllowed(on: boolean) {
    this.arrowsAllowed = on;
    this.arrowsGroup.visible = this.showPlanes && this.unfold < 0.05 && on;
  }

  setXray(on: boolean) {
    this.xray = on;
    if (this.hiddenLines) this.hiddenLines.visible = on;
    if (this.silHidden) this.silHidden.visible = on;
  }

  setPlanes(on: boolean) {
    this.showPlanes = on;
    this.planesGroup.visible = on;
    this.applyIsoCorner();
    this.arrowsGroup.visible = on && this.unfold < 0.05 && this.arrowsAllowed;
  }

  setUnfoldTarget(v: number) { this.unfoldTarget = v; }

  setUnfoldImmediate(v: number) {
    this.unfold = this.unfoldTarget = v;
    this.applyUnfold();
  }

  private applyUnfold() {
    const a = this.unfold * Math.PI / 2;
    this.p2.rotation.x = a;
    this.p3.rotation.y = a;
    const fade = Math.min(1, this.unfold * 1.6);
    for (const m of this.bodyMaterials) {
      m.transparent = fade > 0.01;
      m.opacity = 1 - fade * 0.9;
      m.depthWrite = fade < 0.5;
    }
    for (const m of this.edgeMaterials) {
      m.transparent = fade > 0.01;
      m.opacity = 1 - fade * 0.85;
    }
    this.objectGroup.visible = this.unfold < 0.999;
    this.arrowsGroup.visible = this.showPlanes && this.unfold < 0.05 && this.arrowsAllowed;
    this.applyIsoCorner();
  }

  private applyIsoCorner() {
    const k = Math.max(0, Math.min(1, (this.unfold - 0.55) / 0.4));
    this.isoGroup.visible = this.showPlanes && k > 0;
    this.isoMeshMats.forEach((x) => { x.opacity = k; x.depthWrite = k > 0.95; });
    this.isoLineMats.forEach((x) => { x.opacity = k; });
    const label = this.isoGroup.children[1] as THREE.Sprite | undefined;
    if (label) (label.material as THREE.SpriteMaterial).opacity = k;
  }

  private presetFor(p: CameraPreset) {
    const { L, D, H, g, m } = this.dims;
    const R = 500;
    const big = Math.max(L, D, H);
    const withPlanes = this.showPlanes;
    const target = new THREE.Vector3();
    let pos: THREE.Vector3;
    let half = withPlanes ? (Math.max(L, H) / 2 + g + m) * 1.15 : big * 0.85;
    switch (p) {
      case "front": pos = new THREE.Vector3(0, 0, R); if (!withPlanes) half = Math.max(H, L / 1.4) * 0.75; break;
      case "top": pos = new THREE.Vector3(0, R, R * 0.002); if (!withPlanes) half = Math.max(D, L / 1.4) * 0.75; break;
      case "left": pos = new THREE.Vector3(-R, 0, 0); if (!withPlanes) half = Math.max(H, D / 1.4) * 0.75; break;
      case "sheet": {
        const P1z = -(D / 2 + g), P2y = -(H / 2 + g), P3x = L / 2 + g;
        const d2 = D / 2 + m - P1z;
        const xMin = -(L / 2 + m), xMax = P3x + d2, yMax = H / 2 + m, yMin = P2y - d2;
        target.set((xMin + xMax) / 2, (yMin + yMax) / 2, P1z);
        pos = target.clone().add(new THREE.Vector3(0, 0, R));
        const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
        half = Math.max((yMax - yMin) / 2, (xMax - xMin) / 2 / (w / h)) * 1.08;
        break;
      }
      default: pos = new THREE.Vector3(-0.62, 0.48, 0.62).normalize().multiplyScalar(R);
        if (withPlanes) target.set(g * 0.35, -g * 0.35, -g * 0.35);
    }
    if (p !== "sheet") pos.add(target);
    if (this.showDims && p !== "sheet") half *= 1.15;
    return { pos, target, half };
  }

  goTo(p: CameraPreset, instant = false) {
    const { pos, target, half } = this.presetFor(p);
    this.controls.enableRotate = p !== "sheet";
    this.setArrowsAllowed(p === "iso");
    if (instant) {
      this.camera.position.copy(pos); this.controls.target.copy(target);
      this.camera.zoom = 1; this.applyFrustum(half); this.controls.update();
      return;
    }
    this.camAnim = {
      from: this.camera.position.clone().sub(this.controls.target), to: pos.clone().sub(target),
      tFrom: this.controls.target.clone(), tTo: target,
      sFrom: this.halfSize / this.camera.zoom, sTo: half, t: 0,
    };
  }

  /** Đường bao (đường sinh biên) của mặt trụ, mặt nón theo hướng nhìn hiện tại. */
  private updateSilhouettes() {
    if (!this.silVisible || !this.silHidden || !this.rounds.length) return;
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    if (d.angleTo(this.lastDir) < 0.002) return;
    this.lastDir.copy(d);
    const seg: number[] = [];
    for (const c of this.rounds) {
      const u = c.b.clone().sub(c.a).normalize();
      const n = u.clone().cross(d);
      if (n.length() < 0.02) continue;
      n.normalize().multiplyScalar(c.r);
      for (const s of [1, -1]) {
        const p = c.a.clone().addScaledVector(n, s);
        const q = c.cone ? c.b.clone() : c.b.clone().addScaledVector(n, s);
        seg.push(p.x, p.y, p.z, q.x, q.y, q.z);
      }
    }
    if (!seg.length) seg.push(0, 0, 0, 0, 0, 0);
    (this.silVisible.geometry as LineSegmentsGeometry).setPositions(seg);
    (this.silHidden.geometry as LineSegmentsGeometry).setPositions(seg);
    this.silHidden.computeLineDistances();
  }

  private tick() {
    if (Math.abs(this.unfold - this.unfoldTarget) > 1e-4) {
      const step = 0.018;
      this.unfold += Math.sign(this.unfoldTarget - this.unfold) * Math.min(step, Math.abs(this.unfoldTarget - this.unfold));
      this.applyUnfold();
      this.onUnfoldChange?.(this.unfold);
    }
    if (this.camAnim) {
      const a = this.camAnim;
      a.t = Math.min(1, a.t + 0.035);
      const e = a.t < 0.5 ? 2 * a.t * a.t : 1 - Math.pow(-2 * a.t + 2, 2) / 2;
      const target = a.tFrom.clone().lerp(a.tTo, e);
      // nội suy theo hướng (cầu) để chuyển góc nhìn mượt
      const r = a.from.length() + (a.to.length() - a.from.length()) * e;
      const dir = a.from.clone().normalize().lerp(a.to.clone().normalize(), e);
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
      this.camera.position.copy(target).addScaledVector(dir.normalize(), r);
      this.controls.target.copy(target);
      this.camera.zoom = 1;
      this.applyFrustum(a.sFrom + (a.sTo - a.sFrom) * e);
      this.camera.lookAt(target);
      if (a.t >= 1) { this.camAnim = null; this.controls.update(); }
    } else {
      this.controls.update();
    }
    this.updateSilhouettes();
    this.renderer.render(this.scene, this.camera);
  }
}
