# Ledwell Studio

Ledwell Studio is the page designer of the Ledwell LED screen panel. This repository is a modified version of [HyCanvas](https://github.com/hyscaler/HyCanvas), based on upstream commit `1d253dc`. It is not an official HyCanvas build and is not endorsed by HyScaler. It is distributed under the same license, the [AGPL-3.0](LICENSE). "HyCanvas" is a trademark of HyScaler; this modified version is named Ledwell Studio as the [trademark policy](TRADEMARKS.md) requires.

Modified by Atomsan, December 2026. The changes add an embedded editor mode for the page designer of an LED screen panel:

- `LEDWELL_EMBED=1` builds only the editor as a static export under the base path `/ekran/hc`. The editor talks to its host page through `postMessage` (same origin only) and calls no HyCanvas backend: the API client is a stub (`frontend/src/lib/sdk.ts`), and the service worker is off (`frontend/src/lib/sw.ts`).
- New page `frontend/src/pages/embed.tsx` and bridge `frontend/src/components/editor/EmbedBridge.tsx`: the host sends a design (or a blank page size), and on save the bridge returns the design file, a picture of page 1 without the live elements, and the live elements as boxes.
- Live elements (clock, date, Google rating, Google review, Google review QR) are `embed` nodes with `provider: "ledwell"` (`frontend/src/lib/embed.ts`). They are inserted from a new group in the elements panel, set in the properties panel, and drawn as samples by the engine (`packages/engine/src/render2d.ts`). No schema change: they use the existing `embed` node and its `data` field.
- The embed build carries the name Ledwell Studio and none of the HyCanvas marks in its page head (`frontend/src/pages/_document.tsx`), and the editor header is hidden in embed mode (`EditorApp.tsx`).
- A `setLedwell` store action was added (`frontend/src/store/editor.ts`).
- The page is always the LED screen's size: the host sends it on load, a design made for another size is re-laid out to it (`resizePage`), and the page-size controls show the size read-only (`PropertiesPanel.tsx`).
- The stock library ("Hazır görseller") is served by the host panel under `/ekran/hcapi` (search, collections, filters, image proxy); favorites and recents are kept in the browser, and a placed photo goes into the host's picture pool (`frontend/src/lib/sdk.ts`). Stock tiles whose preview fails to load are hidden.

Build the embedded editor:

```bash
npm ci
npm run build:packages
cd frontend && LEDWELL_EMBED=1 npm run build:dist
```

The output is `frontend/out`.
