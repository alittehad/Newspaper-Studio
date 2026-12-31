"use client";

import { useEffect, useRef, useState } from "react";

type Props = { file: File };

export default function PdfDocumentPreview({ file }: Props) {
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let pdf: { numPages: number; getPage: (n: number) => Promise<any>; destroy: () => Promise<void> } | null = null;

    async function renderPdf() {
      setLoading(true);
      setError("");
      setPageCount(0);
      try {
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();
        const bytes = new Uint8Array(await file.arrayBuffer());
        pdf = await pdfjs.getDocument({ data: bytes }).promise;
        if (cancelled) return;
        setPageCount(pdf.numPages);
        const container = containerRef.current;
        if (!container) return;
        container.replaceChildren();

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(pageNumber);
          const viewport = page.getViewport({ scale: 1.35 });
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (!context) continue;
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          canvas.style.width = "100%";
          canvas.style.height = "auto";
          canvas.style.display = "block";
          const wrapper = document.createElement("section");
          wrapper.className = "pdf-page-card";
          const heading = document.createElement("div");
          heading.className = "pdf-page-label";
          heading.textContent = `पेज ${pageNumber} / ${pdf.numPages}`;
          wrapper.append(heading, canvas);
          container.append(wrapper);
          await page.render({ canvasContext: context, viewport }).promise;
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "PDF नहीं खुल सकी।");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    renderPdf();
    return () => {
      cancelled = true;
      if (pdf) void pdf.destroy();
    };
  }, [file]);

  return (
    <div className="pdf-document-viewer">
      <div className="pdf-viewer-toolbar">
        <strong>अखबार के पेज</strong>
        {pageCount > 0 && <span>{pageCount} पेज मिले</span>}
      </div>
      {loading && <p className="pdf-viewer-message">PDF के पेज तैयार हो रहे हैं...</p>}
      {error && <p className="notice error-notice">{error}</p>}
      <div ref={containerRef} className="pdf-pages-list" />
      <p className="pdf-viewer-note">यह अभी पेज देखने की सुविधा है। पेज में बदलाव और PDF में सेव करने का एडिटर अगला चरण है।</p>
    </div>
  );
}
