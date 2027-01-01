"use client";

import { useEffect, useState } from "react";

type Channel = "instagram" | "facebook";
type ScheduledPoster = {
  id: string; name: string; title: string; description: string; hashtags: string;
  date: string; time: string; channels: Channel[]; imageData: string;
};

const DB_NAME = "zara-poster-planner";
const STORE = "posters";

function openPosterDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readPosters(): Promise<ScheduledPoster[]> {
  const db = await openPosterDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve((request.result as ScheduledPoster[]).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));
    request.onerror = () => reject(request.error);
  });
}

async function savePoster(poster: ScheduledPoster): Promise<void> {
  const db = await openPosterDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(poster);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function removePoster(id: string): Promise<void> {
  const db = await openPosterDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function makeText(topic: string, business: string) {
  const clean = topic.trim();
  return {
    title: clean.length > 68 ? clean.slice(0, 65).trimEnd() + "..." : clean,
    description: (business.trim() ? business.trim() + " की ओर से: " : "") + clean + "\n\nइस पोस्ट से जुड़ी अधिक जानकारी के लिए हमसे संपर्क करें।",
    tags: "#ZARAAIStudio #India #LatestUpdate #SocialMedia",
  };
}

export default function PosterScheduler() {
  const [posters, setPosters] = useState<ScheduledPoster[]>([]);
  const [business, setBusiness] = useState("");
  const [topic, setTopic] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [channels, setChannels] = useState<Channel[]>(["instagram", "facebook"]);
  const [file, setFile] = useState<File | null>(null);
  const [imageData, setImageData] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    readPosters().then(setPosters).catch(() => setNotice("इस ब्राउज़र में पोस्टर सेव नहीं हो पाए।"));
  }, []);

  function toggleChannel(channel: Channel) {
    setChannels(current => current.includes(channel) ? current.filter(item => item !== channel) : [...current, channel]);
  }

  function generateText() {
    if (!topic.trim()) return setNotice("पहले पोस्टर का विषय या उसमें लिखी मुख्य बात डालें।");
    const draft = makeText(topic, business);
    setTitle(draft.title); setDescription(draft.description); setHashtags(draft.tags);
    setNotice("टेक्स्ट ड्राफ्ट बन गया। यह मुफ्त नियम-आधारित सुझाव है, AI जनरेशन नहीं; पोस्ट करने से पहले जाँचें।");
  }

  function handleFile(next: File | null) {
    setFile(next); setImageData("");
    if (!next) return;
    if (!next.type.startsWith("image/")) { setNotice("कृपया PNG, JPG या WEBP पोस्टर चुनें।"); setFile(null); return; }
    if (next.size > 4 * 1024 * 1024) { setNotice("पोस्टर 4 MB से छोटा रखें।"); setFile(null); return; }
    const reader = new FileReader();
    reader.onload = () => setImageData(String(reader.result || ""));
    reader.onerror = () => setNotice("पोस्टर पढ़ा नहीं जा सका।");
    reader.readAsDataURL(next);
  }

  async function addSchedule() {
    if (!file || !imageData) return setNotice("पहले पोस्टर अपलोड करें।");
    if (!topic.trim() || !title.trim() || !description.trim()) return setNotice("विषय, Title और Description भरें।");
    if (!date || !time || new Date(date + "T" + time).getTime() <= Date.now()) return setNotice("भविष्य की तारीख और समय चुनें।");
    if (!channels.length) return setNotice("कम-से-कम एक प्लेटफॉर्म चुनें।");
    setBusy(true);
    try {
      const item: ScheduledPoster = { id: crypto.randomUUID(), name: file.name, title: title.trim(), description: description.trim(), hashtags: hashtags.trim(), date, time, channels, imageData };
      await savePoster(item);
      setPosters(current => [...current, item].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));
      setTopic(""); setTitle(""); setDescription(""); setHashtags(""); setDate(""); setFile(null); setImageData("");
      setNotice("पोस्टर इसी ब्राउज़र में शेड्यूल सूची में सेव हुआ। यह अभी सोशल मीडिया पर प्रकाशित नहीं होगा।");
    } catch { setNotice("सेव नहीं हुआ। ब्राउज़र स्टोरेज खाली करें या छोटा पोस्टर चुनें।"); }
    finally { setBusy(false); }
  }

  async function deleteSchedule(id: string) {
    try { await removePoster(id); setPosters(current => current.filter(item => item.id !== id)); setNotice("शेड्यूल सूची से पोस्टर हटा दिया गया।"); }
    catch { setNotice("पोस्टर हटाया नहीं जा सका।"); }
  }

  return (
    <div className="poster-planner">
      <div className="social-heading"><div><div className="social-eyebrow">FREE POSTER PLANNER</div><h2>पोस्टर शेड्यूलर</h2><p>अलग-अलग दिनों के पोस्टर अपलोड करें और पोस्टिंग प्लान बनाएँ।</p></div><span className="social-status">₹0 PLANNER</span></div>
      <div className="poster-free-warning"><b>मुफ्त और साफ जानकारी:</b> अभी यह पोस्टर और समय आपके ब्राउज़र में सेव करता है। ब्राउज़र बंद होने पर अपने-आप पोस्ट नहीं करेगा। असली Auto Post के लिए Meta की अनुमति और सुरक्षित सर्वर शेड्यूलर जोड़ना बाकी है।</div>
      <div className="social-card">
        <div className="social-card-title"><span className="social-icon">01</span><div><h3>पोस्टर और तारीख जोड़ें</h3><p>हर दिन के लिए अलग पोस्टर चुनें।</p></div></div>
        <label className="social-field">पोस्टर अपलोड करें<input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => handleFile(event.target.files?.[0] || null)} /></label>
        {imageData && <img className="poster-upload-preview" src={imageData} alt="अपलोड किए गए पोस्टर का प्रीव्यू" />}
        <label className="social-field">बिजनेस / पेज का नाम<input value={business} onChange={event => setBusiness(event.target.value)} placeholder="आपके पेज या संस्था का नाम" /></label>
        <label className="social-field">पोस्टर का विषय या मुख्य जानकारी<textarea value={topic} onChange={event => setTopic(event.target.value)} rows={3} placeholder="पोस्टर में क्या बताया गया है?" /></label>
        <button className="social-secondary" type="button" onClick={generateText}>✦ Title, Description और Hashtags का ड्राफ्ट बनाएँ</button>
        <div className="poster-fields-grid">
          <label className="social-field">Title<input value={title} onChange={event => setTitle(event.target.value)} placeholder="पोस्ट का शीर्षक" /></label>
          <label className="social-field poster-wide">Description<textarea value={description} onChange={event => setDescription(event.target.value)} rows={4} placeholder="पोस्ट का विवरण" /></label>
          <label className="social-field poster-wide">Hashtags / Tags<input value={hashtags} onChange={event => setHashtags(event.target.value)} placeholder="#News #India" /></label>
          <label className="social-field">पोस्ट करने की तारीख<input type="date" value={date} min={new Date().toLocaleDateString("en-CA")} onChange={event => setDate(event.target.value)} /></label>
          <label className="social-field">समय<input type="time" value={time} onChange={event => setTime(event.target.value)} /></label>
        </div>
        <div className="poster-channel-row"><label><input type="checkbox" checked={channels.includes("instagram")} onChange={() => toggleChannel("instagram")} /> Instagram</label><label><input type="checkbox" checked={channels.includes("facebook")} onChange={() => toggleChannel("facebook")} /> Facebook</label></div>
        <button className="social-primary" type="button" disabled={busy} onClick={() => void addSchedule()}>{busy ? "सेव हो रहा है..." : "＋ शेड्यूल सूची में जोड़ें"}</button>
      </div>
      <div className="social-card">
        <div className="social-card-title"><span className="social-icon">02</span><div><h3>आपके शेड्यूल पोस्टर</h3><p>{posters.length} पोस्टर इस ब्राउज़र में सेव हैं।</p></div></div>
        {posters.length === 0 ? <p className="poster-empty">अभी कोई पोस्टर शेड्यूल नहीं है। ऊपर से पहला पोस्टर जोड़ें।</p> : <div className="poster-schedule-list">{posters.map(item => <article className="poster-schedule-item" key={item.id}>
          <img src={item.imageData} alt={item.name} />
          <div className="poster-schedule-info"><b>{item.title}</b><small>{item.date} · {item.time}</small><p>{item.channels.map(channel => channel === "instagram" ? "Instagram" : "Facebook").join(" + ")}</p><small>{item.hashtags}</small><span className="poster-local-status">केवल प्लान सेव · Auto Post बंद</span></div>
          <button className="social-secondary" type="button" onClick={() => void deleteSchedule(item.id)}>हटाएँ</button>
        </article>)}</div>}
      </div>
      {notice && <div className="social-notice" role="status">{notice}</div>}
    </div>
  );
}
