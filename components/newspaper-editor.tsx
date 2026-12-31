"use client";

import { useEffect, useRef, useState } from "react";
import { PDFDocument } from "pdf-lib";

type Item = { id: string; kind: "text" | "image"; x: number; y: number; text?: string; dataUrl?: string; width: number; height: number; fontSize?: number; color?: string };
type Page = { width: number; height: number; background: string };
type Props = { file: File; onClose: () => void };

export default function NewspaperEditor({ file, onClose }: Props) {
  const [pages, setPages] = useState<Page[]>([]);
  const [items, setItems] = useState<Record<number, Item[]>>({});
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState("आपकी खबर यहाँ लिखें");
  const [fontSize, setFontSize] = useState(24);
  const [color, setColor] = useState("#111111");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("PDF लोड हो रही है...");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        const loaded: Page[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          const p = await pdf.getPage(i);
          const viewport = p.getViewport({ scale: 1.5 });
          const c = document.createElement("canvas");
          c.width = Math.ceil(viewport.width); c.height = Math.ceil(viewport.height);
          const ctx = c.getContext("2d");
          if (!ctx) continue;
          await p.render({ canvasContext: ctx, viewport }).promise;
          loaded.push({ width: c.width, height: c.height, background: c.toDataURL("image/png") });
        }
        if (!cancelled) { setPages(loaded); setStatus(loaded.length + " पेज तैयार हैं"); }
        await pdf.destroy();
      } catch { if (!cancelled) setStatus("PDF नहीं खुल सकी। दूसरी PDF चुनकर देखें।"); }
    }
    void load();
    return () => { cancelled = true; };
  }, [file]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const p = pages[page];
    if (!canvas || !p) return;
    canvas.width = p.width; canvas.height = p.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const bg = new Image();
    bg.onload = () => {
      ctx.clearRect(0, 0, p.width, p.height); ctx.drawImage(bg, 0, 0);
      (items[page] || []).forEach((item) => {
        if (item.kind === "text") {
          ctx.font = "bold " + (item.fontSize || 24) + "px Arial, sans-serif";
          ctx.fillStyle = item.color || "#111111";
          ctx.textBaseline = "top";
          const lines = (item.text || "").split("\n");
          lines.forEach((line, index) => ctx.fillText(line, item.x, item.y + index * (item.fontSize || 24) * 1.35));
          if (selected === item.id) { ctx.strokeStyle = "#16865d"; ctx.lineWidth = 2; ctx.strokeRect(item.x - 5, item.y - 5, item.width, item.height); }
        } else if (item.dataUrl) {
          const img = new Image();
          img.onload = () => { ctx.drawImage(img, item.x, item.y, item.width, item.height); if (selected === item.id) { ctx.strokeStyle = "#16865d"; ctx.strokeRect(item.x, item.y, item.width, item.height); } };
          img.src = item.dataUrl;
        }
      });
    };
    bg.src = p.background;
  }, [pages, page, items, selected]);

  function addText() {
    const item: Item = { id: crypto.randomUUID(), kind: "text", x: 60, y: 70, text, width: Math.max(240, text.length * fontSize * .65), height: fontSize * 1.8, fontSize, color };
    setItems((old) => ({ ...old, [page]: [...(old[page] || []), item] })); setSelected(item.id);
  }
  function addImage(file?: File) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const item: Item = { id: crypto.randomUUID(), kind: "image", x: 70, y: 150, dataUrl: String(reader.result), width: 260, height: 170 };
      setItems((old) => ({ ...old, [page]: [...(old[page] || []), item] })); setSelected(item.id);
    };
    reader.readAsDataURL(file);
  }
  function pointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (e.currentTarget.width / rect.width);
    const y = (e.clientY - rect.top) * (e.currentTarget.height / rect.height);
    const list = items[page] || [];
    const hit = [...list].reverse().find((it) => x >= it.x - 8 && x <= it.x + it.width + 8 && y >= it.y - 8 && y <= it.y + it.height + 8);
    if (hit) { setSelected(hit.id); dragRef.current = { id: hit.id, dx: x - hit.x, dy: y - hit.y }; }
    else setSelected(null);
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!dragRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (e.currentTarget.width / rect.width);
    const y = (e.clientY - rect.top) * (e.currentTarget.height / rect.height);
    const d = dragRef.current;
    setItems((old) => ({ ...old, [page]: (old[page] || []).map((it) => it.id === d.id ? { ...it, x: Math.max(0, x - d.dx), y: Math.max(0, y - d.dy) } : it) }));
  }
  async function exportPdf() {
    if (!pages.length) return;
    setBusy(true); setStatus("PDF तैयार हो रही है...");
    try {
      const out = await PDFDocument.create();
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        const canvas = document.createElement("canvas"); canvas.width = p.width; canvas.height = p.height;
        const ctx = canvas.getContext("2d"); if (!ctx) continue;
        const bg = new Image(); bg.src = p.background; await new Promise<void>((resolve) => { bg.onload = () => resolve(); });
        ctx.drawImage(bg, 0, 0);
        for (const item of items[i] || []) {
          if (item.kind === "text") {
            ctx.font = "bold " + (item.fontSize || 24) + "px Arial, sans-serif"; ctx.fillStyle = item.color || "#111"; ctx.textBaseline = "top";
            (item.text || "").split("\n").forEach((line, index) => ctx.fillText(line, item.x, item.y + index * (item.fontSize || 24) * 1.35));
          } else if (item.dataUrl) {
            const img = new Image(); img.src = item.dataUrl; await new Promise<void>((resolve) => { img.onload = () => resolve(); });
            ctx.drawImage(img, item.x, item.y, item.width, item.height);
          }
        }
        const embedded = await out.embedPng(canvas.toDataURL("image/png"));
        const pdfPage = out.addPage([p.width, p.height]); pdfPage.drawImage(embedded, { x: 0, y: 0, width: p.width, height: p.height });
      }
      const bytes = await out.save(); const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a"); a.href = url; a.download = file.name.replace(/\.pdf$/i, "") + "-edited.pdf"; a.click(); URL.revokeObjectURL(url);
      setStatus("PDF डाउनलोड हो गई।");
    } catch { setStatus("PDF एक्सपोर्ट नहीं हो पाया।"); }
    finally { setBusy(false); }
  }
  function deleteSelected() {
    if (!selected) return;
    setItems((old) => ({ ...old, [page]: (old[page] || []).filter((it) => it.id !== selected) })); setSelected(null);
  }
  const active = (items[page] || []).find((it) => it.id === selected);
  return <section className="editor-shell">
    <div className="editor-head"><div><b>अखबार एडिटर</b><small>{status}</small></div><button type="button" onClick={onClose}>एडिटर बंद करें</button></div>
    <div className="editor-tools">
      <div className="editor-tool-group"><label>नया टेक्स्ट<input value={text} onChange={(e) => setText(e.target.value)} /></label><label>साइज<input type="number" min="8" max="100" value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} /></label><label>रंग<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label><button type="button" onClick={addText}>+ टेक्स्ट जोड़ें</button></div>
      <label className="editor-image-button">+ फोटो जोड़ें<input type="file" accept="image/*" onChange={(e) => addImage(e.target.files?.[0])} /></label>
      <button type="button" disabled={!selected} onClick={deleteSelected}>चुना हुआ हटाएँ</button>
      <button className="editor-export" type="button" disabled={busy || !pages.length} onClick={exportPdf}>{busy ? "तैयार हो रही है..." : "PDF डाउनलोड करें"}</button>
    </div>
    <div className="editor-page-nav"><button disabled={page === 0} onClick={() => { setPage(page - 1); setSelected(null); }}>← पिछला</button><span>पेज {Math.min(page + 1, pages.length)} / {pages.length || "—"}</span><button disabled={page >= pages.length - 1} onClick={() => { setPage(page + 1); setSelected(null); }}>अगला →</button></div>
    {active?.kind === "text" && <div className="editor-selected">चुना टेक्स्ट: <input value={active.text || ""} onChange={(e) => setItems((old) => ({ ...old, [page]: (old[page] || []).map((it) => it.id === active.id ? { ...it, text: e.target.value, width: Math.max(240, e.target.value.length * (it.fontSize || 24) * .65) } : it) }))} /> <span>कैनवास पर खींचकर जगह बदलें</span></div>}
    <div className="editor-canvas-wrap">{pages.length ? <canvas ref={canvasRef} className="editor-canvas" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }} /> : <p>{status}</p>}</div>
    <p className="editor-disclaimer">मूल PDF पेज बैकग्राउंड के रूप में सुरक्षित रहता है। ऊपर जोड़े गए टेक्स्ट और फोटो अलग से रखकर डाउनलोड में शामिल किए जाते हैं। मूल PDF के पुराने टेक्स्ट को अभी सीधे चुनकर बदलना या हटाना संभव नहीं है।</p>
  </section>;
}
