// Ledwell embed mode: the editor runs inside the Ledwell LED panel (same origin, in an iframe) with no
// HyCanvas backend. The panel sends the design in and gets it back with the page image and the live elements.

export const EMBED = process.env.NEXT_PUBLIC_EMBED === "1";

/** Live elements the LED draws itself (Ledwell display.py ITEMS). Values are the panel's defaults. */
export const LW_KINDS: Record<string, { label: string; size: { width: number; height: number }; lw: Record<string, unknown> }> = {
  clock: { label: "Saat", size: { width: 420, height: 160 }, lw: { font: "Oswald", bold: true, color: "#ffffff", align: "c", sec: false } },
  date: { label: "Tarih", size: { width: 620, height: 90 }, lw: { font: "Roboto Condensed", bold: true, color: "#ffffff", align: "c", format: "uzun" } },
  grate: { label: "Google puanı", size: { width: 700, height: 100 }, lw: { font: "Montserrat", bold: true, color: "#ffffff", align: "c", star: "#fbbf24", name: true, count: true } },
  grev: { label: "Google yorumu", size: { width: 900, height: 300 }, lw: { font: "Montserrat", bold: false, color: "#ffffff", align: "c", star: "#fbbf24", sub: "#cbd5e1", sec: 8, min: 4, lines: 3 } },
  gqr: { label: "Google QR", size: { width: 260, height: 260 }, lw: { dark: "#000000", light: "#ffffff" } },
};
export const LW_FONTS = ["Roboto Condensed", "Barlow Condensed", "Oswald", "Montserrat", "Rubik", "Playfair Display"];

type Msg = { hc: string } & Record<string, unknown>;

export function toParent(m: Msg): void {
  window.parent.postMessage(m, window.location.origin);
}

/** Messages from the panel only: same origin and our own parent window. */
export function onParent(fn: (m: Msg) => void): () => void {
  const h = (e: MessageEvent) => {
    if (e.origin !== window.location.origin || e.source !== window.parent) return;
    const d = e.data as Msg | null;
    if (d && typeof d.hc === "string") fn(d);
  };
  window.addEventListener("message", h);
  return () => window.removeEventListener("message", h);
}

let seq = 0;
/** Upload a picture through the panel (its file pool); resolves to the picture's URL. */
export function uploadViaParent(blob: Blob, name: string): Promise<string> {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const off = onParent((m) => {
      if (m.hc !== "uploaded" || m.id !== id) return;
      off();
      if (typeof m.url === "string") resolve(m.url);
      else reject(new Error(typeof m.error === "string" ? m.error : "Görsel yüklenemedi"));
    });
    toParent({ hc: "upload", id, blob, name });
  });
}
