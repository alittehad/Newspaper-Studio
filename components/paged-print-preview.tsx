"use client";

import { useEffect, useRef, useState } from "react";

type Item = {
  id: string; kind: string; x: number; y: number; w: number; h: number;
  text?: string; image?: string; fontSize: number; color: string; background: string;
  columns?: number; align?: string; fontFamily?: string; richHtml?: string;
};
type Page = { items: Item[]; label?: string; pdfBackground?: string };
type Props = { pages: Page[]; size: string; title: string };

const sizes: Record<string, { width: number; height: number }> = {
  Broadsheet: { width: 375, height: 600 },
  Berliner: { width: 315, height: 470 },
  Tabloid: { width: 280, height: 430 },
  A4: { width: 210, height: 297 },
};
const esc = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character] || character));

export default function PagedPrintPreview({ pages, size, title }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const targetRef = useRef<HTMLDivElement>(null);
  const dims = sizes[size] || sizes.A4;
  const height = 760 * dims.height / dims.width;

  useEffect(() => {
    if (!open || !targetRef.current) return;
    let cancelled = false;
    async function render() {
      setBusy(true);
      setError("");
      const target = targetRef.current;
      if (!target) return;
      target.innerHTML = "";
      try {
        const module = await import("pagedjs");
        const Previewer = (module as unknown as { Previewer: new () => { preview: (content: Document, stylesheets: string[], renderTo: HTMLElement) => Promise<unknown> } }).Previewer;
        if (!Previewer) throw new Error("Paged.js प्रीव्यू मॉड्यूल उपलब्ध नहीं है।");
        const pageMarkup = pages.map((page, pageIndex) => {
          const content = page.items.map((entry) => {
            const left = entry.x / 760 * 100;
            const top = entry.y / height * 100;
            const width = entry.w / 760 * 100;
            const itemHeight = entry.h / height * 100;
            const fontMm = entry.fontSize * dims.width / 760;
            const style = `left:${left}%;top:${top}%;width:${width}%;height:${itemHeight}%;font-size:${fontMm}mm;color:${esc(entry.color)};background:${entry.background === "transparent" ? "transparent" : esc(entry.background)};text-align:${entry.align || "left"};font-family:${entry.fontFamily === "serif" ? "Georgia,serif" : "Arial,sans-serif"};column-count:${entry.kind === "article" ? Math.max(1, entry.columns || 1) : 1};`;
            if (entry.kind === "image" && entry.image) return `<img class="print-item print-photo" style="${style}" src="${esc(entry.image)}" alt="${esc(entry.text || "अखबार फोटो")}">`;
            if (entry.kind === "rule") return `<div class="print-item" style="${style}"></div>`;
            const body = entry.kind === "article" && entry.richHtml ? entry.richHtml : esc(entry.text || "").replace(/\n/g, "<br>");
            return `<div class="print-item print-${entry.kind}" style="${style}">${body}</div>`;
          }).join("");
          const background = page.pdfBackground ? `<img class="print-bg" src="${esc(page.pdfBackground)}" alt="">` : "";
          return `<section class="paper-page"><div class="paper-inner">${background}${content}</div></section>`;
        }).join("");
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
          @page{size:${dims.width}mm ${dims.height}mm;margin:0}
          html,body{margin:0;padding:0;background:#ddd}
          .paper-page{width:${dims.width}mm;height:${dims.height}mm;break-after:page;page-break-after:always;background:#fff;overflow:hidden;position:relative;margin:0 auto 12px;box-shadow:0 2px 12px #0002}
          .paper-page:last-child{break-after:auto;page-break-after:auto}
          .paper-inner{position:relative;width:100%;height:100%;overflow:hidden}
          .print-item{position:absolute;box-sizing:border-box;overflow:hidden;line-height:1.18;padding:1mm;white-space:pre-wrap;overflow-wrap:anywhere}
          .print-masthead,.print-headline{font-weight:700}
          .print-article{text-align:justify;column-gap:2.5mm;column-fill:auto}
          .print-ad{border:.2mm dashed #888;display:flex;align-items:center;justify-content:center;text-align:center}
          .print-section{font-weight:700;display:flex;align-items:center}
          .print-photo,.print-bg{position:absolute;object-fit:cover}
          .print-bg{inset:0;width:100%;height:100%;z-index:0}
          .print-photo{padding:0}
          @media print{html,body{background:#fff}.paper-page{margin:0;box-shadow:none}}
        </style></head><body>${pageMarkup}</body></html>`;
        const documentSource = new DOMParser().parseFromString(html, "text/html");
        await new Previewer().preview(documentSource, [], target);
        if (!cancelled) setBusy(false);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "प्रिंट प्रीव्यू तैयार नहीं हो पाया।");
          setBusy(false);
        }
      }
    }
    void render();
    return () => { cancelled = true; };
  }, [open, pages, size, title, dims.width, dims.height, height]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>प्रोफेशनल प्रिंट प्रीव्यू</button>
      {open && <div className="paged-print-modal" role="dialog" aria-modal="true" aria-label="अखबार प्रिंट प्रीव्यू">
        <div className="paged-print-toolbar">
          <div><strong>{title} — प्रिंट प्रीव्यू</strong><small>{pages.length} पेज · {size} · Paged.js</small></div>
          <div><button type="button" onClick={() => window.print()} disabled={busy || !!error}>प्रिंट / PDF सेव करें</button><button type="button" onClick={() => setOpen(false)}>बंद करें</button></div>
        </div>
        {busy && <p className="paged-print-message">सभी पेज प्रिंट लेआउट में तैयार हो रहे हैं…</p>}
        {error && <p className="paged-print-error">प्रीव्यू में समस्या: {error}</p>}
        <div className="paged-print-render" ref={targetRef} />
      </div>}
    </>
  );
}
