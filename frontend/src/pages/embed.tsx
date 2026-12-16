// Ledwell embed route: the editor alone, opened by the Ledwell LED panel in an iframe (no sign-in,
// no HyCanvas backend). The design comes in and goes back through EmbedBridge.

import dynamic from "next/dynamic";
import Head from "next/head";
import { VIEWPORT } from "@/lib/viewport";

const EditorApp = dynamic(() => import("@/components/editor/EditorApp").then((m) => m.EditorApp), {
  ssr: false,
  loading: () => <div className="p-6 text-neutral-500">Editör yükleniyor…</div>,
});
const EmbedBridge = dynamic(() => import("@/components/editor/EmbedBridge").then((m) => m.EmbedBridge), { ssr: false });

export default function EmbedPage() {
  return (
    <>
      <Head>
        <meta key="viewport" name="viewport" content={VIEWPORT} />
        <title>Ledwell Studio</title>
      </Head>
      <EditorApp />
      <EmbedBridge />
    </>
  );
}
