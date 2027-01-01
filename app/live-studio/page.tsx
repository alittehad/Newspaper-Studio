"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type KeyMode = "chroma" | "plain" | "ai";
type SegmentationResults = { segmentationMask?: HTMLCanvasElement | HTMLImageElement };
interface SelfieSegmentationInstance {
  setOptions(options: { modelSelection: number; selfieMode: boolean }): void;
  onResults(callback: (results: SegmentationResults) => void): void;
  send(input: { image: HTMLVideoElement }): Promise<void>;
}
declare global {
  interface Window {
    SelfieSegmentation?: new (config: { locateFile: (file: string) => string }) => SelfieSegmentationInstance;
  }
}
const presets = [
  { name: "हरा", value: "#00ff00" },
  { name: "नीला", value: "#0000ff" },
  { name: "लाल", value: "#ff0000" },
  { name: "सफेद", value: "#ffffff" },
  { name: "काला", value: "#000000" },
  { name: "गुलाबी", value: "#ff00aa" },
];

export default function LiveNewsStudioPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backgroundRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const outputStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const segmentationRef = useRef<SelfieSegmentationInstance | null>(null);
  const maskRef = useRef<HTMLImageElement | HTMLCanvasElement | null>(null);
  const sendingRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const frameRef = useRef<number>(0);
  const [cameraOn, setCameraOn] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [mode, setMode] = useState<KeyMode>("chroma");
  const [keyColor, setKeyColor] = useState("#00ff00");
  const [tolerance, setTolerance] = useState(75);
  const [softness, setSoftness] = useState(35);
  const [headline, setHeadline] = useState("बड़ी खबर");
  const [ticker, setTicker] = useState("ZARA NEWS STUDIO पर आपका स्वागत है");
  const [reporter, setReporter] = useState("LIVE REPORT");
  const [backgroundName, setBackgroundName] = useState("डिफॉल्ट न्यूज़रूम");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [backgroundUrl, setBackgroundUrl] = useState("");
  const [cameraList, setCameraList] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");

  useEffect(() => {
    let cancelled = false;
    setAiLoading(true);
    const init = async () => {
      try {
        if (!window.SelfieSegmentation) {
          await new Promise<void>((resolve, reject) => {
            const existing = document.querySelector<HTMLScriptElement>('script[data-selfie-segmentation="true"]');
            if (existing) { existing.addEventListener("load", () => resolve(), { once: true }); existing.addEventListener("error", () => reject(new Error("AI मॉडल लोड नहीं हुआ")), { once: true }); return; }
            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/selfie_segmentation.js";
            script.async = true; script.dataset.selfieSegmentation = "true";
            script.onload = () => resolve(); script.onerror = () => reject(new Error("AI मॉडल डाउनलोड नहीं हुआ"));
            document.head.appendChild(script);
          });
        }
        if (cancelled || !window.SelfieSegmentation) return;
        const segmenter = new window.SelfieSegmentation({ locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}` });
        segmenter.setOptions({ modelSelection: 1, selfieMode: false });
        segmenter.onResults((results: { segmentationMask?: HTMLCanvasElement | HTMLImageElement }) => { if (results.segmentationMask) maskRef.current = results.segmentationMask; });
        segmentationRef.current = segmenter;
        setAiReady(true);
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : "AI Background Removal उपलब्ध नहीं है।"); }
      finally { if (!cancelled) setAiLoading(false); }
    };
    void init();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let alive = true;
    navigator.mediaDevices?.enumerateDevices().then((devices) => {
      if (alive) setCameraList(devices.filter((d) => d.kind === "videoinput"));
    }).catch(() => undefined);
    return () => { alive = false; stopCamera(); if (backgroundUrl.startsWith("blob:")) URL.revokeObjectURL(backgroundUrl); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (cameraOn) drawFrame();
    else cancelAnimationFrame(frameRef.current);
    return () => cancelAnimationFrame(frameRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOn, mode, keyColor, tolerance, softness, backgroundUrl, headline, ticker, reporter]);

  async function startCamera() {
    setError(""); setMessage("");
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      setCameraList(devices.filter((d) => d.kind === "videoinput"));
      setCameraOn(true);
      setMessage("कैमरा चालू है। बैकग्राउंड और न्यूज़ ग्राफिक्स सेट करें।");
    } catch (e) {
      setError(e instanceof Error ? e.message : "कैमरा चालू नहीं हो पाया। ब्राउज़र में Camera और Microphone की अनुमति दें।");
    }
  }

  function stopCamera() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
    setRecording(false);
  }

  function drawFrame() {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || !cameraOn) return;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const width = canvas.width, height = canvas.height;
    ctx.clearRect(0, 0, width, height);
    const bg = backgroundRef.current;
    if (bg && bg.complete && bg.naturalWidth) {
      const scale = Math.max(width / bg.naturalWidth, height / bg.naturalHeight);
      const w = bg.naturalWidth * scale, h = bg.naturalHeight * scale;
      ctx.drawImage(bg, (width - w) / 2, (height - h) / 2, w, h);
    } else {
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, "#102746"); gradient.addColorStop(1, "#07111f");
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "rgba(14,45,77,.65)"; ctx.fillRect(width * .05, height * .08, width * .9, height * .72);
      ctx.strokeStyle = "#d6a83e"; ctx.lineWidth = 5; ctx.strokeRect(width * .05, height * .08, width * .9, height * .72);
      ctx.fillStyle = "#fff"; ctx.font = "bold 42px Arial"; ctx.textAlign = "center";
      ctx.fillText("ZARA NEWS STUDIO", width / 2, height * .25);
      ctx.font = "24px Arial"; ctx.fillStyle = "#f5c45d"; ctx.fillText("LIVE NEWS ROOM", width / 2, height * .34);
      ctx.textAlign = "left";
    }
    if (video.readyState >= 2) {
      const temp = document.createElement("canvas"); temp.width = width; temp.height = height;
      const tctx = temp.getContext("2d", { willReadFrequently: true });
      if (tctx) {
        tctx.drawImage(video, 0, 0, width, height);
        if (mode === "chroma") {
          const frame = tctx.getImageData(0, 0, width, height);
          const data = frame.data;
          const hex = keyColor.replace("#", "");
          const kr = parseInt(hex.slice(0, 2), 16), kg = parseInt(hex.slice(2, 4), 16), kb = parseInt(hex.slice(4, 6), 16);
          for (let i = 0; i < data.length; i += 4) {
            const distance = Math.sqrt((data[i] - kr) ** 2 + (data[i + 1] - kg) ** 2 + (data[i + 2] - kb) ** 2);
            const edge = Math.max(0, Math.min(1, (distance - tolerance) / Math.max(1, softness)));
            data[i + 3] = Math.round(data[i + 3] * edge);
          }
          tctx.putImageData(frame, 0, 0);
        } else if (mode === "ai" && maskRef.current) {
          tctx.globalCompositeOperation = "destination-in";
          tctx.drawImage(maskRef.current, 0, 0, width, height);
          tctx.globalCompositeOperation = "source-over";
        }
        ctx.drawImage(temp, 0, 0);
      }
    }
    // Broadcast-style lower thirds and ticker.
    ctx.fillStyle = "rgba(5,12,24,.88)"; ctx.fillRect(0, height - 104, width, 104);
    ctx.fillStyle = "#c51e2b"; ctx.fillRect(0, height - 104, 180, 44);
    ctx.fillStyle = "#fff"; ctx.font = "bold 25px Arial"; ctx.textAlign = "center"; ctx.fillText(reporter || "LIVE", 90, height - 74);
    ctx.fillStyle = "#f4c34f"; ctx.textAlign = "left"; ctx.font = "bold 30px Arial"; ctx.fillText(headline.slice(0, 50), 205, height - 72);
    ctx.fillStyle = "#e6edf7"; ctx.font = "22px Arial"; ctx.fillText(ticker.slice(0, 105), 28, height - 25);
    ctx.textAlign = "right"; ctx.fillStyle = "#ff4545"; ctx.font = "bold 20px Arial"; ctx.fillText("● LIVE", width - 25, 38);
    if (mode === "ai" && segmentationRef.current && video.readyState >= 2 && !sendingRef.current) {
      sendingRef.current = true;
      void segmentationRef.current.send({ image: video }).catch((e: unknown) => setError(e instanceof Error ? e.message : "AI segmentation error")).finally(() => { sendingRef.current = false; });
    }
    frameRef.current = requestAnimationFrame(drawFrame);
  }

  function loadBackground(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("अभी स्टूडियो बैकग्राउंड के लिए JPG, PNG या WebP फोटो चुनें।"); return; }
    if (backgroundUrl.startsWith("blob:")) URL.revokeObjectURL(backgroundUrl);
    const url = URL.createObjectURL(file);
    const img = new Image(); img.onload = () => { backgroundRef.current = img; setBackgroundUrl(url); setBackgroundName(file.name); };
    img.src = url; setError("");
  }

  function startRecording() {
    const canvas = canvasRef.current;
    if (!canvas || !cameraOn) { setError("पहले कैमरा चालू करें।"); return; }
    if (!canvas.captureStream || typeof MediaRecorder === "undefined") { setError("इस ब्राउज़र में रिकॉर्डिंग समर्थित नहीं है। Chrome का नया संस्करण इस्तेमाल करें।"); return; }
    try {
      const canvasStream = canvas.captureStream(30);
      const audioTracks = streamRef.current?.getAudioTracks() ?? [];
      audioTracks.forEach((track) => canvasStream.addTrack(track));
      outputStreamRef.current = canvasStream;
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
      const recorder = new MediaRecorder(canvasStream, { mimeType: mime });
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url; a.download = "zara-news-live.webm"; a.click();
        URL.revokeObjectURL(url); canvasStream.getTracks().forEach((track) => track.stop());
        setMessage("रिकॉर्डिंग डाउनलोड हो गई।");
      };
      recorder.start(1000); recorderRef.current = recorder; setRecording(true); setMessage("रिकॉर्डिंग शुरू हो गई है।");
    } catch (e) { setError(e instanceof Error ? e.message : "रिकॉर्डिंग शुरू नहीं हो सकी।"); }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setRecording(false);
  }

  const panel: React.CSSProperties = { background: "#14223a", border: "1px solid #2c405f", borderRadius: 14, padding: 16 };
  const label: React.CSSProperties = { display: "block", color: "#c7d3e5", fontSize: 13, marginBottom: 7 };
  const field: React.CSSProperties = { width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #405574", background: "#0b1729", color: "#fff" };
  const btn: React.CSSProperties = { border: 0, borderRadius: 9, padding: "11px 15px", background: "#e8b84d", color: "#172033", fontWeight: 800, cursor: "pointer" };

  return <main style={{ minHeight: "100vh", background: "#091321", color: "#f7f9fc", padding: "22px max(14px,calc((100vw - 1200px)/2))" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 22 }}>
      <div><Link href="/dashboard" style={{ color: "#f3c65d", textDecoration: "none", fontWeight: 800 }}>← डैशबोर्ड</Link><h1 style={{ fontSize: 30, margin: "12px 0 4px" }}>LIVE NEWS VIRTUAL STUDIO</h1><p style={{ color: "#9eafc7", margin: 0 }}>लाइव कैमरा · वर्चुअल बैकग्राउंड · न्यूज़ ग्राफिक्स</p></div>
      <span style={{ border: "1px solid #3a5275", borderRadius: 30, padding: "8px 12px", color: "#f4c45d" }}>ZARA NEWS STUDIO</span>
    </header>
    {error && <div role="alert" style={{ ...panel, borderColor: "#a83c49", color: "#ffb5bd", marginBottom: 14 }}>{error}</div>}
    {message && <div role="status" style={{ ...panel, borderColor: "#3a805e", color: "#b8f0ce", marginBottom: 14 }}>{message}</div>}
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.6fr) minmax(280px,1fr)", gap: 18 }}>
      <section style={{ ...panel, padding: 10 }}>
        <div style={{ position: "relative", width: "100%", aspectRatio: "16/9", background: "#050b14", borderRadius: 10, overflow: "hidden" }}>
          <canvas ref={canvasRef} width={1280} height={720} style={{ width: "100%", height: "100%", display: "block", objectFit: "contain" }} />
          <video ref={videoRef} muted playsInline style={{ display: "none" }} />
          {!cameraOn && <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "#9fb1ca", textAlign: "center", padding: 20 }}>कैमरा चालू करें। आपका लाइव न्यूज़ प्रीव्यू यहाँ दिखेगा।</div>}
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", padding: "12px 2px 2px" }}>
          {!cameraOn ? <button style={btn} onClick={startCamera}>कैमरा चालू करें</button> : <button style={{ ...btn, background: "#b83b48", color: "#fff" }} onClick={stopCamera}>कैमरा बंद करें</button>}
          {!recording ? <button style={{ ...btn, background: "#d43c49", color: "#fff" }} onClick={startRecording} disabled={!cameraOn}>● रिकॉर्ड शुरू</button> : <button style={{ ...btn, background: "#7c2730", color: "#fff" }} onClick={stopRecording}>रिकॉर्डिंग रोकें और डाउनलोड</button>}
        </div>
        <p style={{ color: "#8fa2bd", fontSize: 12, lineHeight: 1.5 }}>यह वेबसाइट के अंदर लाइव प्रीव्यू और रिकॉर्डिंग करता है। YouTube/Facebook पर प्रसारण के लिए अभी OBS Studio जैसे मुफ्त RTMP ब्रिज की जरूरत है; वेबसाइट से सीधे स्ट्रीम की सुविधा अभी सक्रिय नहीं है।</p>
      </section>
      <aside style={{ display: "grid", gap: 14, alignContent: "start" }}>
        <section style={panel}>
          <h2 style={{ fontSize: 18, marginTop: 0 }}>कैमरा सेटिंग</h2>
          <label style={label}>कैमरा चुनें</label>
          <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)} style={field}><option value="">डिफॉल्ट कैमरा</option>{cameraList.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}</select>
          <p style={{ color: "#91a4bf", fontSize: 12 }}>कैमरा और माइक्रोफोन की अनुमति दें। वेबसाइट HTTPS पर खुलनी चाहिए।</p>
        </section>
        <section style={panel}>
          <h2 style={{ fontSize: 18, marginTop: 0 }}>बैकग्राउंड हटाएँ</h2>
          <label style={label}>बैकग्राउंड मोड</label>
          <select value={mode} onChange={(e) => setMode(e.target.value as KeyMode)} style={field}><option value="chroma">रंग वाली Green/Blue/Red Screen</option><option value="ai" disabled={!aiReady}>AI Background Removal {aiLoading ? "(लोड हो रहा है…)" : aiReady ? "(तैयार)" : "(उपलब्ध नहीं)"}</option><option value="plain">बिना हटाए सामान्य कैमरा</option></select>
          {mode === "ai" && <p style={{ color: aiReady ? "#a9e7bd" : "#f4c45d", fontSize: 12 }}>{aiLoading ? "AI मॉडल लोड हो रहा है…" : aiReady ? "AI व्यक्ति को पहचानकर बैकग्राउंड हटाएगा। अच्छे प्रकाश में बेहतर परिणाम मिलेगा।" : "AI मॉडल अभी लोड नहीं हुआ। इंटरनेट कनेक्शन जाँचें।"}</p>}
          <label style={{ ...label, marginTop: 12 }}>किस रंग की स्क्रीन है?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>{presets.map((p) => <button key={p.value} onClick={() => { setKeyColor(p.value); setMode("chroma"); }} style={{ border: keyColor === p.value ? "2px solid #fff" : "1px solid #52647d", borderRadius: 8, padding: "7px 9px", background: "#0b1729", color: "#fff", cursor: "pointer" }}><span style={{ display: "inline-block", width: 12, height: 12, borderRadius: 3, background: p.value, verticalAlign: "middle", marginRight: 5 }} />{p.name}</button>)}</div>
          <label style={{ ...label, marginTop: 12 }}>अपना रंग चुनें</label><input type="color" value={keyColor} onChange={(e) => setKeyColor(e.target.value)} style={{ width: "100%", height: 40, background: "transparent", border: 0 }} />
          <label style={{ ...label, marginTop: 10 }}>रंग हटाने की मात्रा: {tolerance}</label><input type="range" min="10" max="220" value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} style={{ width: "100%" }} />
          <label style={{ ...label, marginTop: 10 }}>किनारों की सफाई: {softness}</label><input type="range" min="5" max="100" value={softness} onChange={(e) => setSoftness(Number(e.target.value))} style={{ width: "100%" }} />
        </section>
        <section style={panel}>
          <h2 style={{ fontSize: 18, marginTop: 0 }}>स्टूडियो बैकग्राउंड</h2>
          <label style={label}>अपना न्यूज़ स्टूडियो फोटो अपलोड करें</label><input type="file" accept="image/*" onChange={(e) => loadBackground(e.target.files?.[0])} style={{ ...field, padding: 8 }} />
          <p style={{ color: "#91a4bf", fontSize: 12 }}>वर्तमान बैकग्राउंड: {backgroundName}</p>
          <button style={{ ...btn, background: "#344967", color: "#fff" }} onClick={() => { backgroundRef.current = null; setBackgroundUrl(""); setBackgroundName("डिफॉल्ट न्यूज़रूम"); }}>डिफॉल्ट स्टूडियो लगाएँ</button>
        </section>
        <section style={panel}>
          <h2 style={{ fontSize: 18, marginTop: 0 }}>YouTube / Facebook पर Live</h2>
          <p style={{ color: "#aebbd0", fontSize: 13, lineHeight: 1.6 }}>इस वेबसाइट का प्रीव्यू OBS Studio में कैप्चर करके बिना किसी पेड ब्रिज के लाइव भेज सकते हैं। OBS मुफ्त और ओपन-सोर्स है।</p>
          <ol style={{ color: "#d4deec", fontSize: 13, lineHeight: 1.8, paddingLeft: 20 }}>
            <li>OBS Studio को <a href="https://obsproject.com/download" target="_blank" rel="noreferrer" style={{ color: "#f4c45d" }}>obsproject.com/download</a> से इंस्टॉल करें।</li>
            <li>OBS में Sources के + से Window Capture चुनें और इस Live News Studio वाली Chrome विंडो चुनें।</li>
            <li>YouTube Live या Facebook Live में Stream सेटअप खोलें और वहाँ से Server तथा Stream Key लें।</li>
            <li>OBS के Settings → Stream में संबंधित प्लेटफॉर्म चुनकर Stream Key डालें; इसे किसी के साथ साझा न करें।</li>
            <li>OBS में Start Streaming दबाएँ। प्लेटफॉर्म पर Preview देखकर ही Go Live करें।</li>
          </ol>
          <p style={{ color: "#f4c45d", fontSize: 12, lineHeight: 1.5 }}>ध्यान दें: Vercel वेबसाइट सीधे RTMP सर्वर नहीं चला सकती। इसलिए इस समय वेबसाइट में Stream Key जमा करने का विकल्प नहीं रखा है। OBS आपके कंप्यूटर से सुरक्षित रूप से प्रसारण भेजता है।</p>
        </section>
        <section style={panel}>
          <h2 style={{ fontSize: 18, marginTop: 0 }}>लाइव न्यूज़ ग्राफिक्स</h2>
          <label style={label}>हेडलाइन</label><input value={headline} onChange={(e) => setHeadline(e.target.value)} style={field} maxLength={60} />
          <label style={{ ...label, marginTop: 10 }}>नीचे चलने वाली न्यूज़ पट्टी</label><input value={ticker} onChange={(e) => setTicker(e.target.value)} style={field} maxLength={120} />
          <label style={{ ...label, marginTop: 10 }}>रिपोर्टर / LIVE नाम</label><input value={reporter} onChange={(e) => setReporter(e.target.value)} style={field} maxLength={25} />
        </section>
      </aside>
    </div>
    <p style={{ color: "#778ba7", fontSize: 12, marginTop: 20 }}>टिप: Chroma Key के लिए एक समान रोशनी वाला हरा, नीला या चुना हुआ रंग का पर्दा इस्तेमाल करें। लाल/सफेद/काले रंग पर कपड़ों और त्वचा से रंग मिलता हो तो कटिंग प्रभावित हो सकती है। बेहतर रिजल्ट के लिए अच्छा प्रकाश जरूरी है।</p>
  </main>;
}
