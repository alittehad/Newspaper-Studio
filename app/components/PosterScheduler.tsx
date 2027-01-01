"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/utils/supabase/client";
import { createWorker } from "tesseract.js";

type Channel = "instagram" | "facebook";
type MetaAccount = { id: string; page_id: string; page_name: string; instagram_user_id: string | null; instagram_username: string | null };
type ScheduledPost = { id: string; platform: Channel; caption: string; scheduled_at: string; status: string; last_error: string | null; image_url: string };

function captionDraft(topic: string, pageName: string) {
  const clean = topic.trim();
  return {
    title: clean.length > 70 ? clean.slice(0, 67).trimEnd() + "..." : clean,
    caption: (pageName ? pageName + " की ओर से: " : "") + clean + "\n\nअधिक जानकारी के लिए हमसे संपर्क करें।",
    hashtags: "#ZARAAIStudio " + [...new Set((clean.match(/[\p{L}\p{N}]+/gu) || []).filter(word => word.length > 2))].slice(0, 5).map(word => "#" + word.replace(/[^\p{L}\p{N}]/gu, "")).join(" "),
  };
}

export default function PosterScheduler() {
  const [accounts, setAccounts] = useState<MetaAccount[]>([]);
  const [posts, setPosts] = useState<ScheduledPost[]>([]);
  const [accountId, setAccountId] = useState("");
  const [business, setBusiness] = useState("");
  const [topic, setTopic] = useState("");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [channels, setChannels] = useState<Channel[]>(["instagram", "facebook"]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);

  async function refresh() {
    const supabase = createSupabaseBrowserClient();
    const [{ data: accountRows, error: accountError }, { data: postRows, error: postError }] = await Promise.all([
      supabase.from("meta_connected_accounts").select("id,page_id,page_name,instagram_user_id,instagram_username").order("page_name"),
      supabase.from("scheduled_posts").select("id,platform,caption,scheduled_at,status,last_error,image_url").order("scheduled_at", { ascending: true }).limit(100),
    ]);
    if (accountError) setNotice("Meta कनेक्शन सूची नहीं मिली। पहले Supabase की नई SQL migration लागू करें।");
    else {
      setAccounts((accountRows || []) as MetaAccount[]);
      if (accountRows?.length && !accountId) setAccountId(accountRows[0].id);
    }
    if (postError) setNotice("शेड्यूल सूची लोड नहीं हुई। Supabase migration जाँचें।");
    else setPosts((postRows || []) as ScheduledPost[]);
  }

  useEffect(() => { void refresh().catch(() => setNotice("Supabase से कनेक्ट नहीं हो पाया।")); }, []);

  function toggleChannel(channel: Channel) {
    setChannels(current => current.includes(channel) ? current.filter(item => item !== channel) : [...current, channel]);
  }

  function generateText() {
    if (!topic.trim()) { setNotice("पहले पोस्टर का विषय या मुख्य जानकारी लिखें।"); return; }
    const draft = captionDraft(topic, business);
    setTitle(draft.title); setCaption(draft.caption); setHashtags(draft.hashtags);
    setNotice("कैप्शन का मुफ्त ड्राफ्ट तैयार है। यह अभी नियम-आधारित सुझाव है, AI vision नहीं; पोस्ट करने से पहले जाँचें।");
  }

  async function readPosterText() {
    if (!file) { setNotice("पहले पोस्टर अपलोड करें।"); return; }
    setReading(true);
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      worker = await createWorker("hin+eng");
      const result = await worker.recognize(file);
      const extracted = result.data.text.trim();
      if (!extracted) throw new Error("पोस्टर से पढ़ने योग्य टेक्स्ट नहीं मिला।");
      setTopic(extracted);
      const draft = captionDraft(extracted, business);
      setTitle(draft.title);
      setCaption(draft.caption);
      setHashtags(draft.hashtags);
      setNotice("पोस्टर से हिंदी/English टेक्स्ट पढ़कर Title, Caption और hashtags का ड्राफ्ट बना दिया। यह मुफ्त OCR + नियम-आधारित ड्राफ्ट है, ChatGPT जैसा AI नहीं; प्रकाशित करने से पहले जाँचें।");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "पोस्टर का टेक्स्ट नहीं पढ़ा जा सका।");
    } finally {
      if (worker) await worker.terminate();
      setReading(false);
    }
  }

  function handleFile(next: File | null) {
    setFile(next); setPreview("");
    if (!next) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(next.type)) { setNotice("JPG, PNG या WEBP पोस्टर चुनें।"); setFile(null); return; }
    if (next.size > 5 * 1024 * 1024) { setNotice("पोस्टर 5 MB से छोटा रखें।"); setFile(null); return; }
    setPreview(URL.createObjectURL(next));
  }

  async function addSchedule() {
    if (!file) { setNotice("पहले पोस्टर अपलोड करें।"); return; }
    if (!accountId) { setNotice("पहले अकाउंट कनेक्शन में Facebook Page जोड़ें।"); return; }
    if (!topic.trim() || !title.trim() || !caption.trim()) { setNotice("विषय, Title और Caption भरें।"); return; }
    if (!date || !time || new Date(date + "T" + time).getTime() <= Date.now()) { setNotice("भविष्य की तारीख और समय चुनें।"); return; }
    if (!channels.length) { setNotice("कम-से-कम एक प्लेटफॉर्म चुनें।"); return; }
    const account = accounts.find(item => item.id === accountId);
    if (!account) { setNotice("चुना हुआ अकाउंट उपलब्ध नहीं है।"); return; }
    if (channels.includes("instagram") && !account.instagram_user_id) { setNotice("इस Page से Instagram Professional अकाउंट लिंक नहीं है।"); return; }
    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw new Error("लॉगिन सत्र समाप्त है। फिर से लॉगिन करें।");
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = authData.user.id + "/" + crypto.randomUUID() + "." + extension;
      const { error: uploadError } = await supabase.storage.from("poster-assets").upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage.from("poster-assets").getPublicUrl(path);
      const fullCaption = [title.trim(), caption.trim(), hashtags.trim()].filter(Boolean).join("\n\n");
      const scheduledAt = new Date(date + "T" + time).toISOString();
      const rows = channels.map(platform => ({
        user_id: authData.user.id, account_id: account.id, platform,
        image_url: publicData.publicUrl, caption: fullCaption, scheduled_at: scheduledAt,
      }));
      const { error: insertError } = await supabase.from("scheduled_posts").insert(rows);
      if (insertError) throw insertError;
      setTopic(""); setTitle(""); setCaption(""); setHashtags(""); setDate(""); setFile(null); setPreview("");
      setNotice("पोस्टर क्लाउड में सेव और शेड्यूल हो गया। पोस्ट तय समय पर तभी प्रकाशित होगा जब Meta कनेक्शन और Scheduler सेटअप पूरा हो।");
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "पोस्टर शेड्यूल नहीं हो पाया।");
    } finally { setBusy(false); }
  }

  async function cancelPost(id: string) {
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.from("scheduled_posts").update({ status: "cancelled" }).eq("id", id).eq("status", "pending");
      if (error) throw error;
      setNotice("पोस्ट रद्द कर दिया गया।");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "पोस्ट रद्द नहीं हुआ।"); }
  }

  return (
    <div className="poster-planner">
      <div className="social-heading"><div><div className="social-eyebrow">FREE-TIER META PUBLISHING</div><h2>पोस्टर शेड्यूलर</h2><p>एक-एक दिन का पोस्टर जोड़ें और Instagram / Facebook पर समय तय करें।</p></div><span className="social-status">₹0 FIRST</span></div>
      <div className="poster-free-warning"><b>ऑटो-पोस्टिंग सेटअप:</b> Meta Developer App, Supabase SQL और GitHub Scheduler secrets पूरे होने के बाद ही पोस्ट अपने-आप प्रकाशित होंगे। Meta permissions/review और मुफ्त सेवाओं की सीमाएँ लागू हैं।</div>
      <div className="social-card">
        <div className="social-card-title"><span className="social-icon">01</span><div><h3>कनेक्ट किया हुआ अकाउंट</h3><p>पहले अकाउंट कनेक्शन टैब में Meta Page जोड़ें।</p></div></div>
        <label className="social-field">Facebook Page चुनें<select value={accountId} onChange={event => setAccountId(event.target.value)}><option value="">अकाउंट चुनें</option>{accounts.map(account => <option key={account.id} value={account.id}>{account.page_name}{account.instagram_username ? " · @" + account.instagram_username : ""}</option>)}</select></label>
        {accounts.length === 0 && <p className="poster-empty">अभी कोई Meta Page कनेक्ट नहीं है। अकाउंट कनेक्शन टैब खोलें।</p>}
        <div className="poster-account-list">{accounts.map(account => <span key={account.id}>✓ {account.page_name}{account.instagram_username ? " · Instagram @" + account.instagram_username : " · Instagram लिंक नहीं"}</span>)}</div>
      </div>
      <div className="social-card">
        <div className="social-card-title"><span className="social-icon">02</span><div><h3>पोस्टर और पोस्ट की जानकारी</h3><p>हर तारीख के लिए अलग पोस्टर और विवरण भरें।</p></div></div>
        <label className="social-field">पोस्टर अपलोड करें<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => handleFile(event.target.files?.[0] || null)} /></label>
        {preview && <><img className="poster-upload-preview" src={preview} alt="पोस्टर प्रीव्यू" /><button className="social-secondary" type="button" disabled={reading} onClick={() => void readPosterText()}>{reading ? "पोस्टर पढ़ रहा है..." : "✦ पोस्टर से टेक्स्ट पढ़कर Title / Caption / Tags बनाएँ (मुफ्त)"}</button></>}
        <label className="social-field">बिजनेस / पेज का नाम<input value={business} onChange={event => setBusiness(event.target.value)} placeholder="आपकी संस्था या पेज का नाम" /></label>
        <label className="social-field">पोस्टर का विषय / उसमें लिखी मुख्य जानकारी<textarea value={topic} onChange={event => setTopic(event.target.value)} rows={3} placeholder="पोस्टर में क्या लिखा है? मुख्य जानकारी यहाँ लिखें।" /></label>
        <button className="social-secondary" type="button" onClick={generateText}>✦ Title, Caption और Hashtags का मुफ्त ड्राफ्ट</button>
        <div className="poster-fields-grid">
          <label className="social-field">Title<input value={title} onChange={event => setTitle(event.target.value)} placeholder="पोस्ट का शीर्षक" /></label>
          <label className="social-field poster-wide">Caption / Description<textarea value={caption} onChange={event => setCaption(event.target.value)} rows={4} placeholder="पोस्ट का विवरण" /></label>
          <label className="social-field poster-wide">Hashtags<input value={hashtags} onChange={event => setHashtags(event.target.value)} placeholder="#News #India" /></label>
          <label className="social-field">तारीख<input type="date" value={date} min={new Date().toLocaleDateString("en-CA")} onChange={event => setDate(event.target.value)} /></label>
          <label className="social-field">समय<input type="time" value={time} onChange={event => setTime(event.target.value)} /></label>
        </div>
        <div className="poster-channel-row"><label><input type="checkbox" checked={channels.includes("instagram")} onChange={() => toggleChannel("instagram")} /> Instagram</label><label><input type="checkbox" checked={channels.includes("facebook")} onChange={() => toggleChannel("facebook")} /> Facebook</label></div>
        <button className="social-primary" type="button" disabled={busy} onClick={() => void addSchedule()}>{busy ? "सेव हो रहा है..." : "＋ पोस्ट शेड्यूल करें"}</button>
      </div>
      <div className="social-card">
        <div className="social-card-title"><span className="social-icon">03</span><div><h3>पोस्टिंग कैलेंडर</h3><p>{posts.length} पोस्ट इस अकाउंट में दर्ज हैं।</p></div></div>
        {posts.length === 0 ? <p className="poster-empty">अभी कोई शेड्यूल पोस्ट नहीं है।</p> : <div className="poster-schedule-list">{posts.map(post => <article className="poster-schedule-item" key={post.id}>
          <img src={post.image_url} alt="Scheduled poster" />
          <div className="poster-schedule-info"><b>{post.platform === "instagram" ? "Instagram" : "Facebook"} · {post.caption.slice(0, 70)}</b><small>{new Date(post.scheduled_at).toLocaleString()}</small><span className={"poster-local-status " + post.status}>{post.status === "pending" ? "शेड्यूल" : post.status === "published" ? "प्रकाशित" : post.status === "failed" ? "असफल" : post.status === "cancelled" ? "रद्द" : "प्रकाशित हो रहा है"}</span>{post.last_error && <small>{post.last_error}</small>}</div>
          {post.status === "pending" && <button className="social-secondary" type="button" onClick={() => void cancelPost(post.id)}>रद्द करें</button>}
        </article>)}</div>}
      </div>
      {notice && <div className="social-notice" role="status">{notice}</div>}
    </div>
  );
}
