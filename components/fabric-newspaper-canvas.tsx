"use client";

import { useEffect, useRef } from "react";

export type FabricDesignItem = {
  id: string;
  kind: "masthead" | "headline" | "article" | "image" | "ad" | "section" | "rule";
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
  richHtml?: string;
};

type Props = {
  items: FabricDesignItem[];
  height: number;
  colorMode: "color" | "mono";
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  backgroundImage?: string;
  onItemChange: (id: string, patch: Pick<FabricDesignItem, "x" | "y" | "w" | "h">) => void;
};

export default function FabricNewspaperCanvas({ items, height, colorMode, selectedId, backgroundImage, onSelect, onItemChange }: Props) {
  const elementRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = useRef<any>(null);
  const selectedRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const onItemChangeRef = useRef(onItemChange);

  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);
  useEffect(() => { onSelectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { onItemChangeRef.current = onItemChange; }, [onItemChange]);

  useEffect(() => {
    let cancelled = false;
    let canvas: any = null;

    async function createCanvas() {
      const element = elementRef.current;
      if (!element) return;
      const fabric = await import("fabric");
      if (cancelled) return;

      canvas = new fabric.Canvas(element, {
        width: 760,
        height,
        backgroundColor: "#ffffff",
        preserveObjectStacking: true,
        selection: true,
        fireRightClick: false,
        stopContextMenu: true,
      });
      canvasRef.current = canvas;

      if (backgroundImage) {
        try {
          const background = await fabric.FabricImage.fromURL(backgroundImage);
          background.set({ left: 0, top: 0, scaleX: 760 / Math.max(1, background.width || 1), scaleY: height / Math.max(1, background.height || 1), selectable: false, evented: false });
          canvas.backgroundImage = background;
        } catch { /* Keep the white page if the imported PDF background cannot be loaded. */ }
      }

      const common = {
        selectable: true,
        evented: true,
        lockRotation: true,
        transparentCorners: false,
        cornerColor: "#28724f",
        borderColor: "#28724f",
        cornerSize: 10,
        objectCaching: true,
      };

      const objects = await Promise.all(items.map(async (entry: FabricDesignItem): Promise<any[]> => {
        let object: any;
        if (entry.kind === "article" && (entry.columns || 1) > 1) {
          const count = Math.max(2, Math.min(6, entry.columns || 2));
          const gap = 12;
          const columnWidth = (entry.w - gap * (count - 1)) / count;
          const fontFamily = entry.fontFamily === "serif"
            ? '"Noto Serif Devanagari", Georgia, serif'
            : '"Noto Sans Devanagari", Arial, sans-serif';
          // Measure real line widths and reduce the type slightly when copy would
          // otherwise be clipped at the bottom of the newspaper columns.
          const measureCanvas = document.createElement("canvas");
          const measureContext = measureCanvas.getContext("2d");
          let effectiveFontSize = Math.max(8, entry.fontSize);
          let wrappedLines: string[] = [];
          const wrapAtSize = (fontSize: number) => {
            const output: string[] = [];
            if (!measureContext) return (entry.text || "").split(/\s+/);
            measureContext.font = fontSize + "px " + fontFamily;
            for (const paragraph of (entry.text || "").split(/\n/)) {
              let line = "";
              for (const word of paragraph.split(/\s+/).filter(Boolean)) {
                const candidate = line ? line + " " + word : word;
                if (line && measureContext.measureText(candidate).width > columnWidth - 4) {
                  output.push(line);
                  line = word;
                } else line = candidate;
              }
              if (line) output.push(line);
              output.push("");
            }
            return output;
          };
          wrappedLines = wrapAtSize(effectiveFontSize);
          while (effectiveFontSize > 8 && Math.ceil(wrappedLines.length / count) > Math.floor(entry.h / (effectiveFontSize * 1.2))) {
            effectiveFontSize -= 1;
            wrappedLines = wrapAtSize(effectiveFontSize);
          }
          const linesPerColumn = Math.max(1, Math.ceil(wrappedLines.length / count));
          const result: any[] = [];
          for (let column = 0; column < count; column++) {
            const columnText = wrappedLines.slice(column * linesPerColumn, (column + 1) * linesPerColumn).join("\n").trim();
            const box = new fabric.Textbox(columnText, {
              left: entry.x + column * (columnWidth + gap),
              top: entry.y,
              width: columnWidth,
              height: entry.h,
              fontSize: effectiveFontSize,
              fill: entry.color || "#202020",
              fontFamily,
              textAlign: entry.align || "left",
              splitByGrapheme: true,
              editable: false,
              lineHeight: 1.2,
              padding: 1,
              ...common,
            });
            box.set("newspaperItemId", entry.id);
            box.set("newspaperItemKind", entry.kind);
            box.set("newspaperColumnIndex", column);
            box.set("newspaperColumnCount", count);
            box.set("newspaperColumnGap", gap);
            result.push(box);
            if (column < count - 1) {
              result.push(new fabric.Rect({
                left: entry.x + (column + 1) * columnWidth + column * gap + gap / 2,
                top: entry.y + 3,
                width: 1,
                height: Math.max(12, entry.h - 6),
                fill: "#d8ded9",
                selectable: false,
                evented: false,
                strokeWidth: 0,
              }));
            }
          }
          return result;
        }
        if (entry.kind === "rule") {
          object = new fabric.Rect({
            left: entry.x, top: entry.y, width: entry.w, height: Math.max(1, entry.h),
            fill: entry.background || "#252525", strokeWidth: 0, ...common,
            lockScalingY: true,
          });
        } else if (entry.kind === "image" && entry.image) {
          try {
            const photo = await fabric.FabricImage.fromURL(entry.image);
            photo.set({
              left: entry.x, top: entry.y,
              scaleX: entry.w / Math.max(1, photo.width || 1),
              scaleY: entry.h / Math.max(1, photo.height || 1),
              ...common,
            });
            object = photo;
          } catch {
            object = new fabric.Textbox(entry.text || "फोटो यहाँ लगाएँ", {
              left: entry.x, top: entry.y, width: entry.w, height: entry.h,
              fontSize: 15, fill: "#64736a", backgroundColor: "#edf1ed",
              textAlign: "center", ...common,
            });
          }
        } else {
          object = new fabric.Textbox(entry.text || "", {
            left: entry.x, top: entry.y, width: entry.w, height: entry.h,
            fontSize: entry.fontSize,
            fill: entry.color || "#202020",
            backgroundColor: entry.background && entry.background !== "transparent" ? entry.background : "",
            fontFamily: entry.fontFamily === "serif" || entry.kind === "masthead" || entry.kind === "headline"
              ? '"Noto Serif Devanagari", Georgia, serif'
              : '"Noto Sans Devanagari", Arial, sans-serif',
            fontWeight: entry.kind === "masthead" || entry.kind === "headline" ? "bold" : "normal",
            textAlign: entry.align || "left",
            splitByGrapheme: true,
            editable: false,
            lineHeight: entry.kind === "article" ? 1.2 : 1.12,
            padding: entry.kind === "ad" || entry.kind === "section" ? 7 : 1,
            ...common,
          });
          if (entry.kind === "image") {
            object.set({ backgroundColor: "#edf1ed", fill: "#64736a", textAlign: "center" });
          }
        }
        object.set("newspaperItemId", entry.id);
        object.set("newspaperItemKind", entry.kind);
        return [object];
      }));

      if (cancelled) return;
      objects.flat().forEach((object) => canvas.add(object));
      canvas.on("selection:created", (event: any) => {
        const id = event.selected?.[0]?.get("newspaperItemId") || null;
        onSelectRef.current(id);
      });
      canvas.on("selection:updated", (event: any) => {
        const id = event.selected?.[0]?.get("newspaperItemId") || null;
        onSelectRef.current(id);
      });
      canvas.on("selection:cleared", () => onSelectRef.current(null));
      canvas.on("object:modified", (event: any) => {
        const object = event.target;
        const id = object?.get("newspaperItemId");
        if (!id) return;
        const columnIndex = Number(object.get("newspaperColumnIndex") || 0);
        const columnCount = Number(object.get("newspaperColumnCount") || 1);
        const columnGap = Number(object.get("newspaperColumnGap") || 0);
        const columnWidth = Math.max(24, Math.round(object.getScaledWidth()));
        const left = Math.max(0, Math.round((object.left || 0) - columnIndex * (columnWidth + columnGap)));
        const top = Math.max(0, Math.round(object.top || 0));
        const width = Math.min(760 - left, Math.max(24, Math.round(columnWidth * columnCount + columnGap * (columnCount - 1))));
        const objectHeight = Math.max(18, Math.round(object.getScaledHeight()));
        object.set({ scaleX: 1, scaleY: 1, width: columnWidth, height: objectHeight });
        onItemChangeRef.current(id, { x: left, y: top, w: width, h: objectHeight });
      });
      canvas.on("object:moving", (event: any) => {
        const object = event.target;
        if (!object) return;
        object.set({
          left: Math.max(0, Math.min(760 - object.getScaledWidth(), object.left || 0)),
          top: Math.max(0, Math.min(height - object.getScaledHeight(), object.top || 0)),
        });
      });
      const initial = selectedRef.current;
      if (initial) {
        const selectedObject = canvas.getObjects().find((object: any) => object.get("newspaperItemId") === initial);
        if (selectedObject) canvas.setActiveObject(selectedObject);
      }
      canvas.requestRenderAll();
    }

    void createCanvas();
    return () => {
      cancelled = true;
      if (canvas) {
        if (canvasRef.current === canvas) canvasRef.current = null;
        void canvas.dispose();
      }
    };
  }, [items, height, colorMode, backgroundImage]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!selectedId) {
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      return;
    }
    const selected = canvas.getObjects().find((object: any) => object.get("newspaperItemId") === selectedId);
    if (selected && canvas.getActiveObject() !== selected) {
      canvas.setActiveObject(selected);
      canvas.requestRenderAll();
    }
  }, [selectedId, items]);

  return (
    <div className="fabric-editor-frame" style={{ aspectRatio: `760 / ${height}`, filter: colorMode === "mono" ? "grayscale(1)" : "none" }}>
      <canvas ref={elementRef} aria-label="अखबार का डिजाइन कैनवास" />
    </div>
  );
}
