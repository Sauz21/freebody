"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { EXAMPLES } from "@/lib/examples";
import type { Extraction, Interpreted } from "@/lib/extraction";

const MAX_SIDE = 1568; // larger than this only costs more, the model sees no extra detail

async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 1_000_000) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
    return blob ? new File([blob], "problem.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

export default function Intake({ onExample, onResult }: { onExample: (x: Extraction) => void; onResult: (r: Interpreted) => void }) {
  const [text, setText] = useState("");
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<{ title: string; reason: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const take = useCallback((file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError({ title: "That isn't a picture", reason: "Use a PNG, JPEG, WebP or GIF, or type the problem." }); return; }
    setError(null);
    setShot((old) => { if (old) URL.revokeObjectURL(old.url); return { file, url: URL.createObjectURL(file) }; });
  }, []);

  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (file) { e.preventDefault(); take(file); }
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [take]);

  async function submit() {
    setBusy(true); setError(null);
    try {
      const form = new FormData();
      if (text.trim()) form.set("text", text.trim());
      if (shot) form.set("image", await shrink(shot.file));
      const res = await fetch("/api/parse", { method: "POST", body: form });
      const out = (await res.json()) as Interpreted;
      if (out.ok) onResult(out);
      else setError({ title: res.ok ? "This one can't be modelled" : "That didn't work", reason: out.reason });
    } catch { setError({ title: "That didn't work", reason: "The server couldn't be reached. Check your connection and try again." }); }
    finally { setBusy(false); }
  }

  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); };

  return (
    <>
      <h1>Watch your homework problem happen</h1>
      <p className="lede">Paste a screenshot of a physics or data structures problem. You get a model you can play, pause and change.</p>
      <form className={`sheet drop${over ? " over" : ""}`} onSubmit={(e) => { e.preventDefault(); submit(); }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        {shot && <div className="shot"><img src={shot.url} alt="Your problem" /></div>}
        <label className="sr" htmlFor="problem">Problem</label>
        <textarea id="problem" value={text} maxLength={4000} onChange={(e) => setText(e.target.value)}
          placeholder={shot ? "Add anything the picture doesn't show (optional)" : "Paste a screenshot here, or type the problem"} />
        <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="row">
          <button className="btn primary" disabled={busy || (!text.trim() && !shot)}>{busy ? "Reading the problem…" : "Show me"}</button>
          {shot
            ? <button type="button" className="link" onClick={() => { URL.revokeObjectURL(shot.url); setShot(null); }}>Remove picture</button>
            : <button type="button" className="link" onClick={() => picker.current?.click()}>Choose a picture</button>}
        </div>
      </form>
      {error && <div className="notice" role="alert"><strong>{error.title}</strong>{error.reason}</div>}
      <h2>Or try one of these</h2>
      <ul className="examples">
        {EXAMPLES.map((x) => <li key={x.id}><button className="link" onClick={() => onExample(x.extraction)}>{x.label}</button></li>)}
      </ul>
    </>
  );
}
