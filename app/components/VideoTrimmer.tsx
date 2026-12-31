"use client";

import { useEffect, useRef, useState } from "react";

type Props = { onExport: (file: File) => void };

export default function VideoTrimmer({ onExport }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState<string>("");
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => () => { if (source) URL.revokeObjectURL(source); }, [source]);

  function loadFile(file?: File) {
    setError("");
    setStatus("");
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setError("कृपया वीडियो फाइल चुनें।");
      return;
    }
    if (source) URL.revokeObjectURL(source);
    setSource(URL.createObjectURL(file));
    setDuration(0);
    setStart(0);
    setEnd(0);
  }

  function updateStart(value: number) {
    const next = Math.min(value, Math.max(0, end - 0.5));
    setStart(next);
    if (videoRef.current) videoRef.current.currentTime = next;
  }

  function updateEnd(value: number) {
    const next = Math.max(value, Math.min(duration, start + 0.5));
    setEnd(next);
  }

  async function exportClip() {
    const video = videoRef.current;
    if (!video || !source || end <= start || busy) return;
    const capture = (video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream });
    const stream = capture.captureStream?.() || capture.mozCaptureStream?.();
    if (!stream || typeof MediaRecorder === "undefined") {
      setError("इस ब्राउज़र में वीडियो एक्सपोर्ट उपलब्ध नहीं है। Chrome के नए संस्करण में कोशिश करें।");
      return;
    }
    const mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find(x => MediaRecorder.isTypeSupported(x));
    if (!mime) {
      setError("इस ब्राउज़र में समर्थित WebM वीडियो रिकॉर्डिंग उपलब्ध नहीं है।");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("क्लिप तैयार हो रहा है… इस दौरान टैब खुला रखें।");
    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder | null = null;
    try {
      video.pause();
      if (Math.abs(video.currentTime - start) > 0.05) {
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error("वीडियो seek नहीं हो पाया।")), 10000);
          const ready = () => { window.clearTimeout(timer); video.removeEventListener("seeked", ready); resolve(); };
          video.addEventListener("seeked", ready, { once: true });
          video.currentTime = start;
        });
      }
      const activeRecorder = new MediaRecorder(stream, { mimeType: mime });
      recorder = activeRecorder;
      activeRecorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        activeRecorder.onerror = () => reject(new Error("क्लिप रिकॉर्ड नहीं हो पाया।"));
        activeRecorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      });
      activeRecorder.start(250);
      await video.play();
      await new Promise<void>((resolve, reject) => {
        const tick = () => {
          if (video.currentTime >= end || video.ended) {
            video.pause();
            video.removeEventListener("timeupdate", tick);
            resolve();
          }
        };
        video.addEventListener("timeupdate", tick);
        video.addEventListener("error", () => reject(new Error("वीडियो प्लेबैक में समस्या आई।")), { once: true });
      });
      recorder.stop();
      const blob = await finished;
      if (!blob.size) throw new Error("खाली क्लिप बना। फिर कोशिश करें।");
      const file = new File([blob], "trimmed-video.webm", { type: mime });
      onExport(file);
      setStatus("ट्रिम किया हुआ WebM क्लिप तैयार है और अपलोड फॉर्म में चुन लिया गया है।");
    } catch (e) {
      setError(e instanceof Error ? e.message : "वीडियो ट्रिम नहीं हो पाया।");
      if (recorder && recorder.state !== "inactive") recorder.stop();
    } finally {
      stream.getTracks().forEach(track => track.stop());
      setBusy(false);
    }
  }

  const stamp = (n: number) => {
    const safe = Math.max(0, Math.floor(n || 0));
    return Math.floor(safe / 60) + ":" + String(safe % 60).padStart(2, "0");
  };

  return <div className="yt-trimmer">
    <label className="yt-trim-file">वीडियो चुनें<input type="file" accept="video/*" onChange={e => loadFile(e.target.files?.[0])}/></label>
    {source && <>
      <video ref={videoRef} src={source} controls playsInline preload="metadata" className="yt-trim-video" onLoadedMetadata={e => { const d=e.currentTarget.duration; setDuration(d); setEnd(d); }} />
      <div className="yt-trim-controls">
        <label>शुरुआत: {stamp(start)}<input type="range" min="0" max={Math.max(0,duration-0.5)} step="0.1" value={start} onChange={e=>updateStart(Number(e.target.value))}/></label>
        <label>अंत: {stamp(end)}<input type="range" min={Math.min(duration,start+0.5)} max={duration||1} step="0.1" value={end} onChange={e=>updateEnd(Number(e.target.value))}/></label>
      </div>
      <p className="yt-trim-hint">चुना गया हिस्सा: {stamp(Math.max(0,end-start))} · एक्सपोर्ट WebM में होगा। बड़े वीडियो में समय और मेमोरी अधिक लग सकती है।</p>
      <button type="button" className="yt-primary-button" onClick={exportClip} disabled={busy || duration<=0 || end<=start}>{busy?"क्लिप बन रहा है…":"ट्रिम करके अपलोड फॉर्म में भेजें →"}</button>
    </>}
    {status && <p className="yt-trim-status">{status}</p>}
    {error && <p className="yt-message error">{error}</p>}
  </div>;
}
