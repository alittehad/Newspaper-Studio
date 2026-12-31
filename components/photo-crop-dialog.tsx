"use client";

import { useEffect, useRef, useState } from "react";
import Cropper from "cropperjs";

type Props = {
  src: string;
  onApply: (dataUrl: string) => void;
  onCancel: () => void;
};

export default function PhotoCropDialog({ src, onApply, onCancel }: Props) {
  const imageRef = useRef<HTMLImageElement>(null);
  const cropperRef = useRef<Cropper | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;
    const start = () => {
      if (cropperRef.current) cropperRef.current.destroy();
      cropperRef.current = new Cropper(image, {
        viewMode: 1,
        autoCropArea: 0.92,
        responsive: true,
        background: false,
        movable: true,
        zoomable: true,
        rotatable: true,
        scalable: false,
      });
      setReady(true);
    };
    if (image.complete && image.naturalWidth > 0) start();
    else image.addEventListener("load", start, { once: true });
    return () => {
      image.removeEventListener("load", start);
      cropperRef.current?.destroy();
      cropperRef.current = null;
    };
  }, [src]);

  function apply() {
    const cropper = cropperRef.current;
    if (!cropper) return;
    const canvas = cropper.getCroppedCanvas({ maxWidth: 1800, maxHeight: 1800, fillColor: "#ffffff" });
    if (!canvas) return;
    onApply(canvas.toDataURL("image/jpeg", 0.82));
  }

  return (
    <div className="photo-crop-backdrop" role="dialog" aria-modal="true" aria-label="फोटो काटें">
      <div className="photo-crop-dialog">
        <div className="photo-crop-heading"><div><strong>फोटो काटें और सेट करें</strong><small>फोटो को खिसकाएँ या ज़ूम करें।</small></div><button type="button" onClick={onCancel}>बंद करें</button></div>
        <div className="photo-crop-workspace"><img ref={imageRef} src={src} alt="काटने के लिए चुनी गई फोटो" /></div>
        <div className="photo-crop-actions">
          <button type="button" onClick={() => cropperRef.current?.rotate(-90)} disabled={!ready}>↶ घुमाएँ</button>
          <button type="button" onClick={() => cropperRef.current?.zoom(0.1)} disabled={!ready}>ज़ूम +</button>
          <button type="button" onClick={() => cropperRef.current?.zoom(-0.1)} disabled={!ready}>ज़ूम −</button>
          <button type="button" className="primary" onClick={apply} disabled={!ready}>फोटो लगाएँ</button>
        </div>
      </div>
    </div>
  );
}
