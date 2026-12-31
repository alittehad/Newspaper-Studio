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
        padding: 2,
        objectCaching: true,
      };

      const objects = await Promise.all(items.map(async (entry: FabricDesignItem) => {
        let object: any;
        if (entry.kind === "rule") {
          object = new fabric.Rect({
            left: entry.x, top: entry.y, width: entry.w, height: Math.max(2, entry.h),
            fill: entry.background || "#252525", strokeWidth: 0, ...common,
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
        return object;
      }));

      if (cancelled) {
        await canvas.dispose();
        return;
      }
      objects.forEach((object) => canvas.add(object));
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
        const left = Math.max(0, Math.round(object.left || 0));
        const top = Math.max(0, Math.round(object.top || 0));
        const width = Math.max(24, Math.round(object.getScaledWidth()));
        const objectHeight = Math.max(18, Math.round(object.getScaledHeight()));
        object.set({ scaleX: 1, scaleY: 1, width, height: objectHeight });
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
