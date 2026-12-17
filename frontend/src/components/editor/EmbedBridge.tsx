// Ledwell embed bridge: loads the design the panel sends and, on save, hands back
// - the design file (picture URLs made host-independent),
// - the page rendered as one picture WITHOUT the live elements,
// - the live elements (clock, date, Google...) as Ledwell page items, positioned in 1/10000 of the page.

import { useEffect } from "react";
import { createBlankDesign, type DesignFile, type Node } from "@hc/schema";
import { createScene, renderScene, type CanvasLike, type Viewport } from "@hc/engine";
import { resizePage, worldAABB } from "@hc/editor";
import { useEditor } from "@/store/editor";
import { imageAssets } from "@/lib/assetProvider";
import { LW_KINDS, onParent, toParent, uploadViaParent } from "@/lib/embed";

const MEDYA = "lw-medya://";   // stored form of the panel's picture URLs; the prefix differs per host
const MAX_PNG = 4.5 * 1024 * 1024;   // the panel accepts pictures up to 5 MB

let base = "";

const hex = (c: { r: number; g: number; b: number }) =>
  "#" + [c.r, c.g, c.b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");
const rgb = (h: string) => ({ r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255, a: 1 });

const isLive = (n: Node) => n.type === "embed" && (n as { provider?: string }).provider === "ledwell";

function walk(nodes: Node[], fn: (n: Node) => void): void {
  for (const n of nodes) {
    fn(n);
    const kids = (n as { children?: Node[] }).children;
    if (Array.isArray(kids)) walk(kids, fn);
  }
}

function withoutLive(nodes: Node[]): Node[] {
  return nodes.filter((n) => !isLive(n)).map((n) => {
    const kids = (n as { children?: Node[] }).children;
    return Array.isArray(kids) ? ({ ...n, children: withoutLive(kids) } as Node) : n;
  });
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/** A live node as a Ledwell page item (display.py ITEMS: every field present, nothing extra). */
function liveItem(doc: DesignFile, n: Node, pw: number, ph: number): Record<string, unknown> | null {
  const kind = (n as { src?: string }).src ?? "";
  const def = LW_KINDS[kind];
  const box = worldAABB(doc, n.id);
  if (!def || !box || n.hidden) return null;
  const o = { ...def.lw, ...((n.data?.lw ?? {}) as Record<string, unknown>) };
  const at = { x: clamp((box.x / pw) * 1e4, -5000, 15000), y: clamp((box.y / ph) * 1e4, -5000, 15000), w: clamp((box.width / pw) * 1e4, 1, 20000), h: clamp((box.height / ph) * 1e4, 1, 20000) };
  // Text size in 1/1000 of the screen height, matching the editor's sample (62% of the box height)
  const txt = (k = 0.62) => ({ font: o.font, bold: o.bold !== false, fs: clamp((box.height / ph) * 1000 * k, 5, 600), color: o.color, align: o.align });
  if (kind === "clock") return { t: "clock", ...at, ...txt(), sec: !!o.sec };
  if (kind === "date") return { t: "date", ...at, ...txt(), format: o.format };
  if (kind === "grate") return { t: "grate", ...at, ...txt(0.6), star: o.star, name: o.name !== false, count: o.count !== false };
  if (kind === "grev") return { t: "grev", ...at, ...txt(1 / (2.1 + 1.2 * clamp(Number(o.lines) || 3, 2, 8))), star: o.star, sub: o.sub, sec: clamp(Number(o.sec) || 8, 3, 60), min: clamp(Number(o.min) || 4, 1, 5), lines: clamp(Number(o.lines) || 3, 2, 8) };
  return { t: "gqr", ...at, dark: o.dark, light: o.light };
}

async function pagePicture(doc: DesignFile): Promise<Blob | null> {
  const pg = doc.pages[0];
  const flat: DesignFile = { ...doc, pages: [{ ...pg, children: withoutLive(pg.children) }] };
  const w = Math.max(1, Math.round(pg.width)), h = Math.max(1, Math.round(pg.height));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, w, h);
  const vp: Viewport = { zoom: 1, panX: 0, panY: 0, dpr: 1, width: w, height: h };
  renderScene(createScene(flat, 0), ctx as unknown as CanvasLike, vp, { assets: imageAssets });
  const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (png && png.size <= MAX_PNG) return png;
  return new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));   // busy photos: JPEG stays under the limit
}

/** Pictures dropped or pasted into the editor live as data:/blob: URLs; move them into the panel's file pool. */
async function storeAssets(doc: DesignFile): Promise<DesignFile> {
  const assets = await Promise.all((doc.assets ?? []).map(async (a) => {
    if (a.kind !== "image" || !/^(data|blob):/.test(a.url)) return a;
    const blob = await (await fetch(a.url)).blob();
    return { ...a, url: await uploadViaParent(blob, `${a.id}.${blob.type === "image/jpeg" ? "jpg" : blob.type === "image/webp" ? "webp" : "png"}`) };
  }));
  return { ...doc, assets };
}

async function save(): Promise<void> {
  const st = useEditor.getState();
  let doc = st.doc;
  const pg = doc.pages[0];
  if (!pg) throw new Error("Tasarımda sayfa yok");
  doc = await storeAssets(doc);
  const live: Record<string, unknown>[] = [];
  walk(pg.children, (n) => {
    if (!isLive(n)) return;
    const it = liveItem(doc, n, pg.width, pg.height);
    if (it) live.push(it);
  });
  const png = await pagePicture(doc);
  if (!png) throw new Error("Sayfa resmi oluşturulamadı");
  const file = JSON.stringify(doc).split(`${base}/logo/`).join(MEDYA);
  toParent({ hc: "saved", file, png, live, bg: pg.background?.type === "solid" ? hex(pg.background.color.srgb) : "#000000" });
}

export function EmbedBridge() {
  useEffect(() => {
    const off = onParent((m) => {
      if (m.hc === "load") {
        base = typeof m.base === "string" ? m.base : "";
        const w = Number(m.w) || 1920, h = Number(m.h) || 1080;
        let doc: DesignFile;
        if (typeof m.file === "string" && m.file) {
          doc = JSON.parse(m.file.split(MEDYA).join(`${base}/logo/`)) as DesignFile;
          // the page is always the screen's size: a design made for another size is re-laid out to it
          doc = { ...doc, pages: doc.pages.map((p) => (Math.round(p.width) === w && Math.round(p.height) === h ? p : resizePage(p, { width: w, height: h }))) };
        }
        else {
          doc = createBlankDesign({ width: w, height: h, title: typeof m.title === "string" ? m.title : "Sayfa" });
          doc.pages[0].background = { type: "solid", color: { srgb: rgb(typeof m.bg === "string" ? m.bg : "#000000") } };
        }
        useEditor.getState().loadDoc(doc);
        toParent({ hc: "loaded" });
      } else if (m.hc === "save") {
        save().catch((e: unknown) => toParent({ hc: "error", error: e instanceof Error ? e.message : String(e) }));
      }
    });
    toParent({ hc: "ready" });
    return off;
  }, []);
  return null;
}
