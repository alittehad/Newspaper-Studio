"use client";

import { useEffect, useMemo, useState } from "react";
import { PDFDocument } from "pdf-lib";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { firestoreDb } from "@/utils/firebase/client";

type Kind = "masthead" | "headline" | "article" | "image" | "ad" | "section" | "rule";
type DesignItem = {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  text?: string;
  image?: string;
  fontSize: number;
  color: string;
  background: string;
  columns?: number;
  align?: "left" | "center" | "right";
  fontFamily?: "serif" | "sans";
};
type DesignPage = { items: DesignItem[]; pdfBackground?: string };
type Props = {
  file?: File;
  onClose: () => void;
  pageSize: string;
  newspaperName: string;
  userId: string;
  projectId: string;
};

const PAGE_WIDTH = 760;
const SIZE_MM: Record<string, { width: number; height: number }> = {
  Broadsheet: { width: 375, height: 600 },
  Berliner: { width: 315, height: 470 },
  Tabloid: { width: 280, height: 430 },
  A4: { width: 210, height: 297 },
};
const pageHeight = (size: string) => PAGE_WIDTH * (SIZE_MM[size] || SIZE_MM.A4).height / (SIZE_MM[size] || SIZE_MM.A4).width;
const makeId = () => typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random();

function item(kind: Kind, text: string, x: number, y: number, w: number, h: number, extra: Partial<DesignItem> = {}): DesignItem {
  const defaults: Record<Kind, Partial<DesignItem>> = {
    masthead: { fontSize: 43, color: "#141414", background: "transparent", align: "center", fontFamily: "serif" },
    headline: { fontSize: 29, color: "#111111", background: "transparent", align: "left", fontFamily: "serif" },
    article: { fontSize: 14, color: "#202020", background: "transparent", columns: 3, align: "left", fontFamily: "sans" },
    image: { fontSize: 14, color: "#ffffff", background: "#e8ece9" },
    ad: { fontSize: 21, color: "#242424", background: "#f0eee8", align: "center" },
    section: { fontSize: 16, color: "#ffffff", background: "#1c604c", align: "left" },
    rule: { fontSize: 2, color: "#171717", background: "#171717" },
  };
  return { id: makeId(), kind, x, y, w, h, text, ...defaults[kind], ...extra } as DesignItem;
}

function makeTemplate(template: string, name: string): DesignPage {
  if (template === "blank") return { items: [] };
  if (template === "modern") return { items: [
    item("masthead", name, 24, 18, 712, 66, { fontSize: 40, align: "left" }),
    item("rule", "", 24, 91, 712, 5),
    item("section", "आज की खबरें  •  विशेष रिपोर्ट  •  देश-दुनिया", 24, 105, 712, 31),
    item("headline", "आज की सबसे बड़ी खबर यहाँ लिखें", 24, 151, 470, 94, { fontSize: 34 }),
    item("ad", "विज्ञापन\nआपका संदेश यहाँ", 515, 151, 220, 185),
    item("article", "यहाँ खबर का पूरा विवरण लिखें। अपनी रिपोर्ट, तथ्य और महत्वपूर्ण जानकारी इस जगह जोड़ें।", 24, 265, 470, 470, { columns: 3 }),
    item("article", "दूसरी खबर और उसका विवरण यहाँ लिखें।", 515, 365, 220, 245, { columns: 1, fontSize: 13 }),
  ] };
  if (template === "breaking") return { items: [
    item("masthead", name, 24, 18, 712, 62, { fontSize: 38 }),
    item("section", "BREAKING NEWS  •  ताज़ा खबर", 24, 92, 712, 42, { fontSize: 20, background: "#b51f2b" }),
    item("headline", "बड़ी खबर की मुख्य हेडलाइन यहाँ लिखें", 24, 153, 712, 112, { fontSize: 40 }),
    item("article", "यहाँ खबर का विवरण लिखें। पूरी रिपोर्ट, पृष्ठभूमि और लोगों की प्रतिक्रिया शामिल करें।", 24, 285, 712, 360, { columns: 4 }),
    item("ad", "विज्ञापन स्थान", 24, 675, 712, 75),
  ] };
  return { items: [
    item("masthead", name, 24, 14, 712, 76, { fontSize: 45 }),
    item("rule", "", 24, 96, 712, 4),
    item("section", "राष्ट्रीय  |  स्थानीय  |  खेल  |  व्यापार", 24, 108, 712, 28),
    item("headline", "आज की मुख्य खबर की हेडलाइन", 24, 151, 712, 82, { fontSize: 33 }),
    item("article", "खबर की शुरुआत यहाँ लिखें। महत्वपूर्ण जानकारी, बयान और रिपोर्ट का पूरा विवरण यहाँ लिखें।", 24, 247, 440, 430, { columns: 3 }),
    item("ad", "विज्ञापन\nअपना विज्ञापन यहाँ लगाएँ", 485, 247, 250, 155),
    item("headline", "दूसरी खबर की हेडलाइन", 485, 426, 250, 58, { fontSize: 21 }),
    item("article", "दूसरी खबर का विवरण यहाँ लिखें।", 485, 495, 250, 180, { columns: 2, fontSize: 12 }),
  ] };
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const output: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/);
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      if (line && ctx.measureText(test).width > maxWidth) { output.push(line); line = word; }
      else line = test;
    }
    output.push(line);
  }
  return output;
}

async function imageFromSource(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("फोटो नहीं खुल पाई।"));
    image.src = src;
  });
}

async function compressImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  const source = await imageFromSource(objectUrl);
  URL.revokeObjectURL(objectUrl);
  const scale = Math.min(1, 1400 / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("फोटो तैयार नहीं हो पाई।");
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.72);
}

export default function NewspaperEditor({ file, onClose, pageSize, newspaperName, userId, projectId }: Props) {
  const [size, setSize] = useState(pageSize || "Broadsheet");
  const [name, setName] = useState(newspaperName || "मेरा अखबार");
  const [pages, setPages] = useState<DesignPage[]>([makeTemplate("classic", newspaperName || "मेरा अखबार")]);
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState("डिजाइन शुरू करें");
  const [busy, setBusy] = useState(false);
  const [columns, setColumns] = useState(3);
  const [template, setTemplate] = useState("classic");
  const [colorMode, setColorMode] = useState<"color" | "mono">("color");
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [importedFile, setImportedFile] = useState<File | null>(file || null);
  const current = pages[pageIndex] || { items: [] };
  const selected = current.items.find((entry) => entry.id === selectedId) || null;
  const height = useMemo(() => pageHeight(size), [size]);

  useEffect(() => {
    let live = true;
    async function restore() {
      if (file) { if (live) setDraftLoaded(true); return; }
      try {
        const ref = doc(firestoreDb, "users", userId, "projects", projectId, "designs", "current");
        const snap = await getDoc(ref);
        if (snap.exists() && live) {
          const saved = JSON.parse(String(snap.data().design || "")) as { name?: string; size?: string; colorMode?: "color" | "mono"; template?: string; pages?: DesignPage[] };
          if (saved.pages?.length) {
            setPages(saved.pages); setName(saved.name || newspaperName); setSize(saved.size || pageSize); setColorMode(saved.colorMode || "color"); setTemplate(saved.template || "classic");
            setStatus("आपका पिछला डिजाइन खुल गया।");
          }
        }
      } catch { if (live) setStatus("नया डिजाइन शुरू करें।"); }
      if (live) setDraftLoaded(true);
    }
    void restore();
    return () => { live = false; };
  }, [userId, projectId, newspaperName, pageSize, file]);

  useEffect(() => { setImportedFile(file || null); }, [file]);

  useEffect(() => {
    if (!importedFile) return;
    let cancelled = false;
    async function importPdf() {
      setBusy(true); setStatus("PDF के पेज जोड़े जा रहे हैं...");
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await importedFile!.arrayBuffer()) }).promise;
        const imported: DesignPage[] = [];
        for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
          if (cancelled) break;
          const pdfPage = await pdf.getPage(pageNo);
          const viewport = pdfPage.getViewport({ scale: 1.35 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) continue;
          await pdfPage.render({ canvasContext: context, viewport }).promise;
          imported.push({ items: [], pdfBackground: canvas.toDataURL("image/jpeg", 0.8) });
        }
        if (!cancelled && imported.length) { setPages(imported); setPageIndex(0); setStatus(imported.length + " PDF पेज आयात हुए। आप इनके ऊपर नए आइटम लगा सकते हैं।"); }
        await pdf.destroy();
      } catch { if (!cancelled) setStatus("PDF आयात नहीं हो सकी।"); }
      finally { if (!cancelled) setBusy(false); }
    }
    void importPdf();
    return () => { cancelled = true; };
  }, [importedFile]);

  function updateItem(id: string, patch: Partial<DesignItem>) {
    setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: pg.items.map((entry) => entry.id === id ? { ...entry, ...patch } : entry) } : pg));
  }
  function add(kind: Kind) {
    const defaults: Record<Kind, [string, number, number, number, number]> = {
      masthead: [name, 24, 18, 712, 70],
      headline: ["नई खबर की हेडलाइन", 24, 150, 470, 76],
      article: ["यहाँ खबर की पूरी जानकारी लिखें।", 24, 250, 460, 260],
      image: ["फोटो का विवरण", 24, 530, 330, 180],
      ad: ["विज्ञापन स्थान", 390, 530, 345, 160],
      section: ["स्थानीय समाचार", 24, 105, 712, 32],
      rule: ["", 24, 145, 712, 4],
    };
    const [text, x, y, w, h] = defaults[kind];
    const created = item(kind, text, x, Math.min(y, height - 70), w, Math.min(h, height - 20), { columns: kind === "article" ? columns : undefined });
    setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: [...pg.items, created] } : pg));
    setSelectedId(created.id);
  }
  function applyTemplate(value: string) {
    setTemplate(value);
    setPages((old) => old.map((pg, index) => index === pageIndex ? makeTemplate(value, name) : pg));
    setSelectedId(null);
  }
  function moveItem(id: string, event: React.PointerEvent<HTMLDivElement>) {
    event.stopPropagation();
    const root = event.currentTarget.parentElement;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const entry = current.items.find((it) => it.id === id);
    if (!entry) return;
    const originalX = entry.x;
    const originalY = entry.y;
    event.currentTarget.setPointerCapture(event.pointerId);
    const onMove = (pointerEvent: PointerEvent) => {
      const dx = (pointerEvent.clientX - startX) * PAGE_WIDTH / rect.width;
      const dy = (pointerEvent.clientY - startY) * PAGE_WIDTH / rect.width;
      updateItem(id, { x: Math.max(0, Math.min(PAGE_WIDTH - entry.w, originalX + dx)), y: Math.max(0, Math.min(height - entry.h, originalY + dy)) });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
  }
  async function addPhoto(photo?: File) {
    if (!photo) return;
    try {
      setStatus("फोटो तैयार हो रही है...");
      const data = await compressImage(photo);
      const created = item("image", photo.name, 24, 250, 330, 210, { image: data });
      setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: [...pg.items, created] } : pg));
      setSelectedId(created.id); setStatus("फोटो जोड़ दी गई।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "फोटो नहीं जुड़ पाई।"); }
  }
  async function replaceSelectedPhoto(photo?: File) {
    if (!photo || !selected || selected.kind !== "image") return;
    try {
      setStatus("फोटो बदली जा रही है...");
      const data = await compressImage(photo);
      updateItem(selected.id, { image: data, text: photo.name });
      setStatus("चुनी हुई फोटो बदल दी गई।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "फोटो नहीं बदली जा सकी।"); }
  }
  function updateName(value: string) {
    setName(value);
    setPages((old) => old.map((pg) => ({ ...pg, items: pg.items.map((entry) => entry.kind === "masthead" && entry.y < 110 ? { ...entry, text: value } : entry) })));
  }
  function newPage() {
    setPages((old) => [...old, makeTemplate(template, name)]);
    setPageIndex(pages.length); setSelectedId(null);
  }
  function duplicatePage() {
    const clone = JSON.parse(JSON.stringify(current)) as DesignPage;
    clone.items = clone.items.map((entry) => ({ ...entry, id: makeId() }));
    setPages((old) => [...old.slice(0, pageIndex + 1), clone, ...old.slice(pageIndex + 1)]);
    setPageIndex(pageIndex + 1); setSelectedId(null);
  }
  function deletePage() {
    if (pages.length <= 1) { setPages([{ items: [] }]); setSelectedId(null); return; }
    setPages((old) => old.filter((_, index) => index !== pageIndex));
    setPageIndex(Math.max(0, pageIndex - 1)); setSelectedId(null);
  }
  async function saveDesign() {
    setBusy(true); setStatus("डिजाइन ऑनलाइन सेव हो रहा है...");
    try {
      const design = JSON.stringify({ version: 1, name, size, colorMode, template, pages });
      if (design.length > 850000 || new TextEncoder().encode(design).length > 850000) throw new Error("डिजाइन बड़ा है। कुछ फोटो हटाकर फिर सेव करें।");
      await setDoc(doc(firestoreDb, "users", userId, "projects", projectId, "designs", "current"), { design, updatedAt: serverTimestamp() });
      setStatus("डिजाइन आपके अकाउंट में ऑनलाइन सेव हो गया।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "ऑनलाइन सेव नहीं हो पाया।"); }
    finally { setBusy(false); }
  }
  async function exportPdf() {
    setBusy(true); setStatus("अखबार की PDF तैयार हो रही है...");
    try {
      const output = await PDFDocument.create();
      const dimensions = SIZE_MM[size] || SIZE_MM.A4;
      for (const pg of pages) {
        const canvas = document.createElement("canvas");
        canvas.width = PAGE_WIDTH * 2; canvas.height = Math.round(pageHeight(size) * 2);
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.scale(2, 2);
        ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, PAGE_WIDTH, pageHeight(size));
        if (pg.pdfBackground) {
          const bg = await imageFromSource(pg.pdfBackground);
          ctx.drawImage(bg, 0, 0, PAGE_WIDTH, pageHeight(size));
        }
        for (const entry of pg.items) {
          if (entry.kind === "rule") {
            ctx.fillStyle = entry.background; ctx.fillRect(entry.x, entry.y, entry.w, Math.max(2, entry.h)); continue;
          }
          if (entry.kind === "image" && entry.image) {
            const img = await imageFromSource(entry.image);
            ctx.drawImage(img, entry.x, entry.y, entry.w, entry.h); continue;
          }
          if (entry.kind === "ad" || entry.kind === "section") {
            ctx.fillStyle = entry.background; if (entry.background !== "transparent") ctx.fillRect(entry.x, entry.y, entry.w, entry.h);
          }
          const isHeadline = entry.kind === "headline" || entry.kind === "masthead";
          ctx.font = (isHeadline || entry.kind === "masthead" ? "bold " : "") + entry.fontSize + "px " + (entry.fontFamily === "serif" || entry.kind === "masthead" || entry.kind === "headline" ? "Georgia, serif" : "Arial, sans-serif");
          ctx.fillStyle = entry.color; ctx.textBaseline = "top";
          const pad = entry.kind === "ad" || entry.kind === "section" ? 9 : 0;
          const maxWidth = entry.w - pad * 2;
          const lineHeight = entry.fontSize * 1.3;
          const colCount = entry.kind === "article" ? Math.max(1, entry.columns || 1) : 1;
          const colGap = 15;
          const colWidth = (maxWidth - colGap * (colCount - 1)) / colCount;
          const lines = wrapText(ctx, entry.text || "", colCount > 1 ? colWidth : maxWidth);
          const maxLines = Math.max(1, Math.floor(entry.h / lineHeight));
          let lineIndex = 0;
          for (let col = 0; col < colCount && lineIndex < lines.length; col++) {
            const x = entry.x + pad + col * (colWidth + colGap);
            const maxLinesThisCol = maxLines;
            for (let row = 0; row < maxLinesThisCol && lineIndex < lines.length; row++, lineIndex++) {
              const line = lines[lineIndex];
              let lineX = x;
              if (entry.align === "center") lineX = x + Math.max(0, (colWidth - ctx.measureText(line).width) / 2);
              if (entry.align === "right") lineX = x + Math.max(0, colWidth - ctx.measureText(line).width);
              ctx.fillText(line, lineX, entry.y + pad + row * lineHeight, colCount > 1 ? colWidth : undefined);
            }
          }
        }
        if (colorMode === "mono") {
          const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
          for (let i = 0; i < pixels.data.length; i += 4) {
            const gray = Math.round(pixels.data[i] * 0.299 + pixels.data[i + 1] * 0.587 + pixels.data[i + 2] * 0.114);
            pixels.data[i] = gray; pixels.data[i + 1] = gray; pixels.data[i + 2] = gray;
          }
          ctx.putImageData(pixels, 0, 0);
        }
        const embedded = await output.embedPng(canvas.toDataURL("image/png"));
        const pdfPage = output.addPage([dimensions.width * 72 / 25.4, dimensions.height * 72 / 25.4]);
        pdfPage.drawImage(embedded, { x: 0, y: 0, width: pdfPage.getWidth(), height: pdfPage.getHeight() });
      }
      const bytes = await output.save();
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
      const link = document.createElement("a"); link.href = url; link.download = (name || "newspaper").replace(/[^a-zA-Z0-9\u0900-\u097F-]/g, "-") + ".pdf"; link.click();
      URL.revokeObjectURL(url); setStatus("आपका अखबार PDF में डाउनलोड हो गया।");
    } catch (error) { setStatus(error instanceof Error ? error.message : "PDF नहीं बन पाई।"); }
    finally { setBusy(false); }
  }

  return <section className="full-editor">
    <div className="full-editor-top">
      <div><strong>Newspaper Studio — अखबार डिजाइनर</strong><small>{status}</small></div>
      <div className="full-editor-actions"><button type="button" onClick={saveDesign} disabled={busy || !draftLoaded}>ऑनलाइन सेव करें</button><button type="button" className="primary" onClick={exportPdf} disabled={busy}>PDF डाउनलोड</button><button type="button" onClick={onClose}>बंद करें</button></div>
    </div>
    <div className="design-settings">
      <label>अखबार का नाम<input value={name} onChange={(e) => updateName(e.target.value)} /></label>
      <label>पेज आकार<select value={size} onChange={(e) => setSize(e.target.value)}>{Object.keys(SIZE_MM).map((v) => <option key={v}>{v}</option>)}</select></label>
      <label>लेख के कॉलम<select value={columns} onChange={(e) => setColumns(Number(e.target.value))}>{[1,2,3,4,5,6].map((v) => <option key={v} value={v}>{v} कॉलम</option>)}</select></label>
      <label>तैयार डिजाइन<select value={template} onChange={(e) => applyTemplate(e.target.value)}><option value="classic">क्लासिक अखबार</option><option value="modern">मॉडर्न अखबार</option><option value="breaking">ब्रेकिंग न्यूज़</option><option value="blank">खाली पेज</option></select></label>
      <label>प्रिंट स्टाइल<select value={colorMode} onChange={(e) => setColorMode(e.target.value as "color" | "mono")}><option value="color">रंगीन अखबार</option><option value="mono">सादा / ब्लैक-एंड-व्हाइट</option></select></label>
      <label className="pdf-import-control">पुरानी PDF आयात करें<input type="file" accept="application/pdf,.pdf" onChange={(e) => { const picked = e.target.files?.[0]; if (picked) setImportedFile(picked); }} /></label>
    </div>
    <div className="design-workspace">
      <aside className="design-sidebar">
        <h3>अखबार में जोड़ें</h3>
        <button onClick={() => add("masthead")}>अखबार का नाम</button>
        <button onClick={() => add("headline")}>बड़ी हेडलाइन</button>
        <button onClick={() => add("article")}>खबर / लेख</button>
        <label className="add-photo">फोटो जोड़ें<input type="file" accept="image/*" onChange={(e) => addPhoto(e.target.files?.[0])} /></label>
        <button onClick={() => add("ad")}>विज्ञापन बॉक्स</button>
        <button onClick={() => add("section")}>रंगीन पट्टी / सेक्शन</button>
        <button onClick={() => add("rule")}>लाइन जोड़ें</button>
        <hr />
        <h3>पेज नियंत्रण</h3>
        <button onClick={newPage}>+ नया पेज</button>
        <button onClick={duplicatePage}>पेज कॉपी करें</button>
        <button onClick={deletePage}>पेज हटाएँ</button>
        <div className="page-count">पेज {pageIndex + 1} / {pages.length}</div>
      </aside>
      <div className="design-stage">
        <div className="design-stage-toolbar"><button type="button" disabled={pageIndex === 0} onClick={() => { setPageIndex(pageIndex - 1); setSelectedId(null); }}>← पिछला पेज</button><span>खबर चुनें → दाईं ओर लिखावट बदलें → पेज पर खींचकर जगह बदलें</span><button type="button" disabled={pageIndex >= pages.length - 1} onClick={() => { setPageIndex(pageIndex + 1); setSelectedId(null); }}>अगला पेज →</button></div>
        <div className="newspaper-page" style={{ aspectRatio: `${PAGE_WIDTH} / ${height}`, filter: colorMode === "mono" ? "grayscale(1)" : "none" }} onPointerDown={() => setSelectedId(null)}>
          {current.pdfBackground && <img className="page-pdf-background" src={current.pdfBackground} alt="PDF background" />}
          {current.items.map((entry) => <div key={entry.id} onPointerDown={(e) => { setSelectedId(entry.id); moveItem(entry.id, e); }} className={`design-item kind-${entry.kind} ${selectedId === entry.id ? "chosen" : ""}`} style={{ left: entry.x / PAGE_WIDTH * 100 + "%", top: entry.y / height * 100 + "%", width: entry.w / PAGE_WIDTH * 100 + "%", height: entry.h / height * 100 + "%", color: entry.color, background: entry.kind === "image" && entry.image ? "transparent" : entry.background, fontSize: `clamp(7px, ${entry.fontSize / PAGE_WIDTH * 100}cqw, 42px)`, fontFamily: entry.fontFamily === "serif" || entry.kind === "masthead" || entry.kind === "headline" ? "Georgia, serif" : "Arial, sans-serif", textAlign: entry.align || "left", columnCount: entry.kind === "article" ? entry.columns || 1 : 1, columnRule: entry.kind === "article" && (entry.columns || 1) > 1 ? "1px solid #d8ddd9" : "none" }}>
            {entry.kind === "image" && entry.image ? <img src={entry.image} alt={entry.text || "अखबार फोटो"} /> : entry.text}
          </div>)}
        </div>
      </div>
      <aside className="design-properties">
        <h3>आसान एडिटिंग</h3>
        {selected ? <>
          {selected.kind !== "image" && selected.kind !== "rule" && <label>यहाँ खबर या हेडलाइन लिखें<textarea className="easy-text-editor" value={selected.text || ""} onChange={(e) => updateItem(selected.id, { text: e.target.value })} rows={7} placeholder="अपनी खबर यहाँ लिखें..." /></label>}
          {selected.kind === "image" && <><label>फोटो का नाम<input value={selected.text || ""} readOnly /></label><label className="replace-photo">फोटो बदलने के लिए यहाँ चुनें<input type="file" accept="image/*" onChange={(e) => replaceSelectedPhoto(e.target.files?.[0])} /></label></>}
          {selected.kind !== "image" && selected.kind !== "rule" && <>
            <div className="easy-font-size">
              <span>अक्षर छोटे-बड़े करें</span>
              <div>
                <button type="button" aria-label="अक्षर छोटे करें" onClick={() => updateItem(selected.id, { fontSize: Math.max(8, selected.fontSize - 2) })}>−</button>
                <strong>{selected.fontSize}</strong>
                <button type="button" aria-label="अक्षर बड़े करें" onClick={() => updateItem(selected.id, { fontSize: Math.min(72, selected.fontSize + 2) })}>+</button>
              </div>
            </div>
            <label>फॉन्ट का प्रकार<select value={selected.fontFamily || "sans"} onChange={(e) => updateItem(selected.id, { fontFamily: e.target.value === "serif" ? "serif" : "sans" })}><option value="sans">सादा</option><option value="serif">अखबार जैसा</option></select></label>
            <div className="easy-align">
              <span>लिखावट की जगह</span>
              <div>
                <button type="button" className={(selected.align || "left") === "left" ? "active" : ""} onClick={() => updateItem(selected.id, { align: "left" })}>बाएँ</button>
                <button type="button" className={selected.align === "center" ? "active" : ""} onClick={() => updateItem(selected.id, { align: "center" })}>बीच</button>
                <button type="button" className={selected.align === "right" ? "active" : ""} onClick={() => updateItem(selected.id, { align: "right" })}>दाएँ</button>
              </div>
            </div>
          </>}
          {selected.kind !== "image" && selected.kind !== "rule" && <label>अक्षरों का रंग<input type="color" value={selected.color} onChange={(e) => updateItem(selected.id, { color: e.target.value })} /></label>}
          {(selected.kind === "ad" || selected.kind === "section" || selected.kind === "image") && <label>बॉक्स का रंग<input type="color" value={selected.background === "transparent" ? "#ffffff" : selected.background} onChange={(e) => updateItem(selected.id, { background: e.target.value })} /></label>}
          {selected.kind === "article" && <label>खबर के कॉलम<select value={selected.columns || 1} onChange={(e) => updateItem(selected.id, { columns: Number(e.target.value) })}>{[1,2,3,4,5,6].map((v) => <option key={v} value={v}>{v} कॉलम</option>)}</select></label>}
          <details className="design-advanced">
            <summary>जगह और आकार बदलें</summary>
            <label>बाएँ-दाएँ जगह<input type="range" min="0" max={Math.max(0, PAGE_WIDTH - selected.w)} value={Math.min(selected.x, PAGE_WIDTH - selected.w)} onChange={(e) => updateItem(selected.id, { x: Number(e.target.value) })} /></label>
            <label>ऊपर-नीचे जगह<input type="range" min="0" max={Math.max(0, height - selected.h)} value={Math.min(selected.y, height - selected.h)} onChange={(e) => updateItem(selected.id, { y: Number(e.target.value) })} /></label>
            <label>चौड़ाई<input type="range" min="60" max={PAGE_WIDTH} value={selected.w} onChange={(e) => updateItem(selected.id, { w: Number(e.target.value), x: Math.min(selected.x, PAGE_WIDTH - Number(e.target.value)) })} /></label>
            <label>ऊँचाई<input type="range" min="35" max={Math.round(height)} value={selected.h} onChange={(e) => updateItem(selected.id, { h: Number(e.target.value), y: Math.min(selected.y, height - Number(e.target.value)) })} /></label>
          </details>
          <button type="button" className="delete-design-item" onClick={() => { setPages((old) => old.map((pg, index) => index === pageIndex ? { ...pg, items: pg.items.filter((entry) => entry.id !== selected.id) } : pg)); setSelectedId(null); }}>चुना हुआ हटाएँ</button>
        </> : <p>पेज पर जिस खबर, फोटो या बॉक्स को बदलना है, उसे एक बार चुनें। टेक्स्ट यहीं लिखें। पेज पर खींचकर उसकी जगह बदलें।</p>}
      </aside>
    </div>
    {!draftLoaded && <p className="editor-saving-note">आपका पुराना डिजाइन देखा जा रहा है...</p>}
    <p className="editor-saving-note">यह एडिटर खाली पेज से नया अखबार बनाने और पुरानी PDF के ऊपर नया डिजाइन लगाने, दोनों के लिए है। मूल PDF के अंदर छपा हुआ टेक्स्ट सीधे हटाने/बदलने की सुविधा अभी नहीं है।</p>
  </section>;
}
