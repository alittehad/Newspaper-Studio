"use client";

import { useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/utils/supabase/client";
import Link from "next/link";
import BusinessProfile from "./BusinessProfile";
import PosterScheduler from "./PosterScheduler";

type Platform = "instagram" | "facebook";
type Format = "post" | "story" | "reel";

export default function SocialStudio() {
  const [platforms, setPlatforms] = useState<Platform[]>(["instagram"]);
  const [format, setFormat] = useState<Format>("post");
  const [business, setBusiness] = useState("");
  const [topic, setTopic] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("#ZARAiStudio #Business");
  const [notice, setNotice] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");

  useEffect(() => {
    let alive = true;
    async function loadBusinessName() {
      try {
        const supabase = createSupabaseBrowserClient();
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) return;
        const { data } = await supabase.from("business_profiles")
          .select("business_name")
          .eq("user_id", userData.user.id)
          .maybeSingle();
        if (alive && data?.business_name) setBusiness(current => current.trim() ? current : data.business_name);
      } catch {
        // The profile migration may not be applied yet; manual entry remains available.
      }
    }
    void loadBusinessName();
    return () => { alive = false; };
  }, []);

  const previewText = useMemo(() => caption.trim() || "आपकी पोस्ट का कैप्शन यहाँ दिखाई देगा।", [caption]);

  function togglePlatform(platform: Platform) {
    setPlatforms(current => current.includes(platform) ? current.filter(p => p !== platform) : [...current, platform]);
  }

  function makeDraft() {
    if (platforms.length === 0) {
      setNotice("कम-से-कम Instagram या Facebook चुनें।");
      return;
    }
    if (!topic.trim()) {
      setNotice("पहले पोस्ट का विषय लिखें।");
      return;
    }
    const name = business.trim() || "हमारे बिजनेस";
    setCaption(`✨ ${name} की ओर से आपके लिए खास जानकारी!\n\n${topic.trim()}\n\nअधिक जानकारी के लिए आज ही हमसे संपर्क करें।\n\n📩 हमें मैसेज करें।`);
    setHashtags("#ZARAAIStudio #BusinessIndia #LocalBusiness");
    setNotice("शुरुआती कैप्शन ड्राफ्ट तैयार है। पोस्ट करने से पहले जानकारी जाँचें।");
  }

  async function copyCaption() {
    const text = [caption, hashtags].filter(Boolean).join("\n\n");
    if (!text.trim()) {
      setNotice("कॉपी करने के लिए पहले कैप्शन लिखें।");
      return;
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setNotice("कैप्शन और हैशटैग कॉपी कर दिए गए।");
    } catch {
      setNotice("कॉपी नहीं हो पाया। ब्राउज़र की अनुमति जाँचें या टेक्स्ट चुनकर कॉपी करें।");
    }
  }

  return (
    <main className="social-app">
      <header className="social-topbar">
        <Link className="social-brand" href="/"><span className="social-brand-mark">Z</span><span>ZARA <b>AI STUDIO</b></span></Link>
        <span className="social-free">FREE-TIER FIRST</span>
      </header>
      <section className="social-hero">
        <div className="social-eyebrow">YOUR BUSINESS SOCIAL MEDIA WORKSPACE</div>
        <h1>आपका बिजनेस, <span>आपका सोशल स्टूडियो।</span></h1>
        <p>Instagram और Facebook के लिए पोस्ट तैयार करें, जाँचें और आगे चलकर एक ही जगह से प्रकाशित करें।</p>
        <div className="social-platform-pills"><span>◎ Instagram</span><span>f Facebook</span><span>✦ Content Studio</span></div>
      </section>
      <div className="social-shell">
        <aside className="social-sidebar">
          <div className="social-side-label">WORKSPACE</div>
          <button className={activeTab === "dashboard" ? "social-nav active" : "social-nav"} onClick={() => setActiveTab("dashboard")}>▦ यूज़र डैशबोर्ड</button>
          <button className={activeTab === "create" ? "social-nav active" : "social-nav"} onClick={() => setActiveTab("create")}>✦ पोस्ट बनाएँ</button>
          <button className={activeTab === "poster" ? "social-nav active" : "social-nav"} onClick={() => setActiveTab("poster")}>▣ पोस्टर शेड्यूलर</button>
          <button className={activeTab === "accounts" ? "social-nav active" : "social-nav"} onClick={() => setActiveTab("accounts")}>◎ अकाउंट कनेक्शन</button>
          <button className={activeTab === "business" ? "social-nav active" : "social-nav"} onClick={() => setActiveTab("business")}>▣ बिजनेस प्रोफाइल</button>
          <div className="social-sidebar-note"><b>आपके नियंत्रण में</b><p>कोई पोस्ट अपने-आप प्रकाशित नहीं होगी। पहले प्रीव्यू और आपकी मंजूरी जरूरी होगी।</p></div>
        </aside>
        <section className="social-content">
          {activeTab === "dashboard" && <div className="social-dashboard">
            <div className="social-heading"><div><div className="social-eyebrow">USER DASHBOARD</div><h2>आपकी सभी सेवाएँ</h2><p>जिस सेवा का काम करना है, उसका कार्ड चुनें।</p></div><span className="social-status">SERVICE HUB</span></div>
            <div className="social-service-grid">
              <button className="social-service-card" onClick={() => { setFormat("post"); setActiveTab("create"); }}><span className="social-service-symbol">▧</span><b>Instagram / Facebook पोस्ट</b><small>फोटो पोस्ट के लिए कैप्शन और प्रीव्यू तैयार करें।</small><em>सेवा खोलें →</em></button>
              <button className="social-service-card" onClick={() => { setFormat("reel"); setActiveTab("create"); }}><span className="social-service-symbol">▶</span><b>रील क्रिएटर</b><small>रील का विषय, कैप्शन और कवर प्रीव्यू तैयार करें।</small><em>सेवा खोलें →</em></button>
              <button className="social-service-card" onClick={() => { setFormat("story"); setActiveTab("create"); }}><span className="social-service-symbol">▣</span><b>स्टोरी क्रिएटर</b><small>Instagram और Facebook स्टोरी का ड्राफ्ट बनाएँ।</small><em>सेवा खोलें →</em></button>
              <button className="social-service-card" onClick={() => setActiveTab("create")}><span className="social-service-symbol">✎</span><b>कैप्शन और हैशटैग</b><small>पोस्ट के लिए टेक्स्ट लिखें, एडिट करें और कॉपी करें।</small><em>सेवा खोलें →</em></button>
              <button className="social-service-card" onClick={() => setActiveTab("poster")}><span className="social-service-symbol">▣</span><b>पोस्टर शेड्यूलर</b><small>अलग-अलग दिनों के पोस्टर अपलोड करें और तारीख-समय का प्लान बनाएँ।</small><em>सेवा खोलें →</em></button>
              <button className="social-service-card" onClick={() => setActiveTab("accounts")}><span className="social-service-symbol">◎</span><b>सोशल अकाउंट कनेक्शन</b><small>Instagram Professional और Facebook Page कनेक्शन सेटअप।</small><em>सेवा खोलें →</em></button>
              <button className="social-service-card" onClick={() => setActiveTab("business")}><span className="social-service-symbol">▤</span><b>बिजनेस प्रोफाइल</b><small>अपने बिजनेस का नाम, जानकारी और संपर्क विवरण रखें।</small><em>सेवा खोलें →</em></button>
              <div className="social-service-card upcoming" aria-disabled="true"><span className="social-service-symbol">▶</span><b>YouTube स्टूडियो</b><small>वीडियो अपलोड, चैनल मैनेजमेंट, थंबनेल और शेड्यूलिंग।</small><em>बाद में चालू होगा · अभी बंद</em></div>
            </div>
            <div className="social-coming-soon"><b>आने वाली सेवाएँ</b><span>AI डिजाइन जनरेशन</span><span>पोस्ट शेड्यूलिंग</span><span>इनसाइट्स / एनालिटिक्स</span><span>सीधे पोस्ट प्रकाशित करना</span><small>ये सुविधाएँ अभी चालू नहीं हैं; तैयार होने पर ही उपलब्ध दिखाई जाएँगी।</small></div>
          </div>}
          {activeTab === "create" && <>
            <div className="social-heading"><div><div className="social-eyebrow">CONTENT CREATOR</div><h2>सोशल मीडिया पोस्ट बनाएँ</h2><p>कंटेंट तैयार करें और पोस्ट का प्रीव्यू देखें।</p></div><span className="social-status">DRAFT MODE</span></div>
            <div className="social-card">
              <div className="social-card-title"><span className="social-icon">01</span><div><h3>कहाँ पोस्ट करना है?</h3><p>सिर्फ चुने हुए प्लेटफॉर्म के लिए पोस्ट तैयार होगी।</p></div></div>
              <div className="social-platform-select">
                <button className={platforms.includes("instagram") ? "social-platform selected insta" : "social-platform insta"} onClick={() => togglePlatform("instagram")}><b>◎ Instagram</b><small>{platforms.includes("instagram") ? "✓ चुना गया" : "चुनने के लिए टैप करें"}</small></button>
                <button className={platforms.includes("facebook") ? "social-platform selected face" : "social-platform face"} onClick={() => togglePlatform("facebook")}><b>f Facebook</b><small>{platforms.includes("facebook") ? "✓ चुना गया" : "चुनने के लिए टैप करें"}</small></button>
              </div>
              <div className="social-format-row"><label>पोस्ट का प्रकार</label><div className="social-segments">{(["post","story","reel"] as Format[]).map(item => <button key={item} className={format === item ? "chosen" : ""} onClick={() => setFormat(item)}>{item === "post" ? "फोटो पोस्ट" : item === "story" ? "स्टोरी" : "रील"}</button>)}</div></div>
            </div>
            <div className="social-compose-grid">
              <div className="social-card">
                <div className="social-card-title"><span className="social-icon">02</span><div><h3>पोस्ट का कंटेंट</h3><p>अपनी जानकारी डालें; गलत कीमत या ऑफर अपने-आप नहीं जोड़े जाएँगे।</p></div></div>
                <label className="social-field">बिजनेस / दुकान का नाम<input value={business} onChange={e=>setBusiness(e.target.value)} placeholder="जैसे: आपका बिजनेस नाम"/></label>\n                <p className="social-small-note">सेव की गई बिजनेस प्रोफाइल उपलब्ध होने पर नाम यहाँ अपने-आप भरेगा।</p>
                <label className="social-field">पोस्ट का विषय<textarea value={topic} onChange={e=>setTopic(e.target.value)} rows={3} placeholder="जैसे: हमारे नए कलेक्शन की जानकारी..."/></label>
                <button className="social-primary" onClick={makeDraft}>✦ शुरुआती कैप्शन ड्राफ्ट बनाएँ</button>
                <p className="social-small-note">यह अभी टेम्पलेट-आधारित ड्राफ्ट है, वास्तविक AI जनरेशन नहीं।</p>
              </div>
              <div className="social-card">
                <div className="social-card-title"><span className="social-icon">03</span><div><h3>पोस्ट प्रीव्यू</h3><p>प्रकाशित करने से पहले टेक्स्ट जाँचें और एडिट करें।</p></div></div>
                <div className="social-preview">
                  <div className="social-preview-head"><span className="social-avatar">Z</span><div><b>{business || "आपका बिजनेस"}</b><small>{platforms.length ? platforms.map(p=>p==="instagram"?"Instagram":"Facebook").join(" + ") : "कोई प्लेटफॉर्म नहीं चुना"}</small></div></div>
                  <div className={"social-preview-art " + format}><span>{format === "reel" ? "▶ REEL COVER" : format === "story" ? "STORY PREVIEW" : "YOUR BUSINESS"}</span><b>{topic || "आपकी पोस्ट का डिजाइन"}</b><small>ZARA AI STUDIO</small></div>
                  <div className="social-preview-copy">{previewText}<p>{hashtags}</p></div>
                </div>
                <label className="social-field">कैप्शन<textarea value={caption} onChange={e=>setCaption(e.target.value)} rows={5} placeholder="अपना कैप्शन लिखें या ड्राफ्ट बनाएँ..."/></label>
                <label className="social-field">हैशटैग<input value={hashtags} onChange={e=>setHashtags(e.target.value)} placeholder="#hashtags"/></label>
                <button className="social-secondary" onClick={copyCaption}>कैप्शन कॉपी करें</button>
                <div className="social-not-ready">अभी पोस्टिंग कनेक्शन सेटअप बाकी है। यहाँ से पोस्ट लाइव प्रकाशित नहीं होगी।</div>
              </div>
            </div>
            {notice && <div className="social-notice">{notice}</div>}
          </>}
          {activeTab === "poster" && <PosterScheduler />}
          {activeTab === "accounts" && <div className="social-card">
            <div className="social-heading"><div><div className="social-eyebrow">OFFICIAL META CONNECTION</div><h2>अकाउंट कनेक्शन</h2><p>Meta के आधिकारिक OAuth से अकाउंट जोड़ेंगे। पासवर्ड कभी नहीं माँगा जाएगा।</p></div></div>
            <div className="social-account-row"><span className="social-account-logo insta">◎</span><div><b>Instagram Professional</b><small>Business या Creator अकाउंट आवश्यक है।</small></div><span className="social-status pending">सेटअप बाकी</span></div>
            <div className="social-account-row"><span className="social-account-logo face">f</span><div><b>Facebook Page</b><small>Page access और Meta permissions आवश्यक हैं।</small></div><span className="social-status pending">सेटअप बाकी</span></div>
            <div className="social-setup-box"><b>कनेक्शन चालू करने के लिए</b><p>Vercel में Meta App ID, Meta App Secret और सही OAuth callback URL सेट करना होगा। Meta Developer App की permissions/review भी लागू हो सकती हैं। ये सेटिंग पूरी होने के बाद ही असली Connect बटन चालू होगा।</p><a href="https://developers.facebook.com/apps/" target="_blank" rel="noreferrer">Meta for Developers खोलें ↗</a></div>
          </div>}
          {activeTab === "business" && <BusinessProfile />}
        </section>
      </div>
      <footer className="social-footer">ZARA AI STUDIO · Instagram + Facebook workspace · अभी ड्राफ्ट और प्रीव्यू उपलब्ध हैं</footer>
    </main>
  );
}
