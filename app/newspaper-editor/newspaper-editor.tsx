"use client";

import { useEffect, useMemo, useState } from "react";

type Story = { id: number; title: string; subtitle: string; body: string; image: string; caption: string };
type Edition = { name: string; date: string; place: string; price: string; size: string; columns: number; color: string; lead: Story; stories: Story[] };
const today = new Date().toLocaleDateString("hi-IN", { day: "numeric", month: "long", year: "numeric" });
const initial: Edition = {
  name: "आपका अपना अखबार", date: today, place: "नासिक, महाराष्ट्र", price: "₹5", size: "A3", columns: 3, color: "color",
  lead: { id: 1, title: "आज की सबसे बड़ी खबर यहाँ लिखें", subtitle: "मुख्य खबर का संक्षिप्त विवरण यहाँ लिखें ताकि पाठक पूरी खबर पढ़ने के लिए आकर्षित हों।", body: "यहाँ अपनी मुख्य खबर लिखें। समाचार को स्पष्ट, तथ्यात्मक और सरल भाषा में लिखें। पैराग्राफ के बीच खाली लाइन रखें।\n\nदूसरे पैराग्राफ में खबर की पूरी जानकारी, संबंधित लोगों के बयान और जरूरी तथ्य शामिल करें। प्रकाशन से पहले सभी नाम, तारीख और दावों की पुष्टि जरूर करें।", image: "", caption: "मुख्य तस्वीर का कैप्शन" },
  stories: [
    { id: 2, title: "शहर की दूसरी प्रमुख खबर", subtitle: "इस खबर का छोटा परिचय", body: "यहाँ दूसरी खबर का पूरा विवरण लिखें। खबर को छोटे पैराग्राफ में बाँटें ताकि अखबार में पढ़ना आसान हो।", image: "", caption: "" },
    { id: 3, title: "स्थानीय समाचार", subtitle: "स्थानीय खबर का विवरण", body: "यहाँ स्थानीय समाचार लिखें। स्थान, तारीख और जरूरी जानकारी शामिल करें।", image: "", caption: "" },
    { id: 4, title: "खेल और शिक्षा", subtitle: "आज की खास जानकारी", body: "यहाँ खेल, शिक्षा या अन्य समाचार लिखें।", image: "", caption: "" }
  ]
};

export default function NewspaperEditor() {
  const [edition, setEdition] = useState<Edition>(initial);
  const [saved, setSaved] = useState(false);
  const [showSettings, setShowSettings] = useState(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("zara-newspaper-edition-v1");
      if (stored) setEdition({ ...initial, ...JSON.parse(stored) as Partial<Edition> });
    } catch { /* ignore invalid local draft */ }
  }, []);

  useEffect(() => {
    const styleId = "zara-newspaper-print-size";
    let style = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!style) { style = document.createElement("style"); style.id = styleId; document.head.appendChild(style); }
    const sizes: Record<string, string> = { A3: "A3 portrait", A4: "A4 portrait", Tabloid: "11in 17in", Berliner: "315mm 470mm" };
    style.textContent = "@media print { @page { size: " + (sizes[edition.size] || "A3 portrait") + "; margin: 10mm; } }";
  }, [edition.size]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { localStorage.setItem("zara-newspaper-edition-v1", JSON.stringify(edition)); setSaved(true); }
      catch { setSaved(false); }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [edition]);

  const update = (key: keyof Edition, value: string | number) => setEdition((old) => ({ ...old, [key]: value }));
  const updateLead = (key: keyof Story, value: string) => setEdition((old) => ({ ...old, lead: { ...old.lead, [key]: value } }));
  const updateStory = (id: number, key: keyof Story, value: string) => setEdition((old) => ({ ...old, stories: old.stories.map((story) => story.id === id ? { ...story, [key]: value } : story) }));
  const addStory = () => setEdition((old) => ({ ...old, stories: [...old.stories, { id: Date.now(), title: "नई खबर का शीर्षक", subtitle: "", body: "यहाँ खबर लिखें।", image: "", caption: "" }] }));
  const uploadImage = (file: File | undefined, callback: (url: string) => void) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return alert("कृपया फोटो फाइल चुनें।");
    if (file.size > 5 * 1024 * 1024) return alert("फोटो 5 MB से छोटी रखें।");
    const reader = new FileReader();
    reader.onload = () => callback(String(reader.result || ""));
    reader.readAsDataURL(file);
  };
  const words = useMemo(() => [edition.lead, ...edition.stories].reduce((n, story) => n + story.body.trim().split(/\s+/).filter(Boolean).length, 0), [edition]);
  const printPdf = () => window.print();

  return <div className="news-editor-layout">
    <aside className="news-editor-tools">
      <div className="news-tools-top"><div><b>अखबार एडिटर</b><small>डिजाइन और सामग्री बदलें</small></div><button type="button" onClick={() => setShowSettings((v) => !v)}>{showSettings ? "सेटिंग छिपाएँ" : "सेटिंग"}</button></div>
      {showSettings && <section className="news-tool-section">
        <h3>अखबार की जानकारी</h3>
        <label>अखबार का नाम<input value={edition.name} onChange={(e) => update("name", e.target.value)} /></label>
        <div className="news-two-fields"><label>तारीख<input value={edition.date} onChange={(e) => update("date", e.target.value)} /></label><label>कीमत<input value={edition.price} onChange={(e) => update("price", e.target.value)} /></label></div>
        <label>शहर / संस्करण<input value={edition.place} onChange={(e) => update("place", e.target.value)} /></label>
        <h3>पेज डिजाइन</h3>
        <div className="news-two-fields"><label>अखबार का आकार<select value={edition.size} onChange={(e) => update("size", e.target.value)}><option value="A3">A3 Broadsheet</option><option value="A4">A4</option><option value="Tabloid">Tabloid</option><option value="Berliner">Berliner</option></select></label><label>कॉलम<select value={edition.columns} onChange={(e) => update("columns", Number(e.target.value))}><option value={2}>2 कॉलम</option><option value={3}>3 कॉलम</option><option value={4}>4 कॉलम</option><option value={5}>5 कॉलम</option></select></label></div>
        <label>प्रिंट स्टाइल<select value={edition.color} onChange={(e) => update("color", e.target.value)}><option value="color">रंगीन अखबार</option><option value="mono">ब्लैक एंड व्हाइट</option></select></label>
        <p className="news-local-save">{saved ? "✓ इस ब्राउज़र में ड्राफ्ट सेव है" : "ड्राफ्ट सेव हो रहा है…"}</p>
      </section>}
      <section className="news-tool-section">
        <h3>मुख्य खबर संपादित करें</h3>
        <label>मुख्य हेडलाइन<textarea rows={3} value={edition.lead.title} onChange={(e) => updateLead("title", e.target.value)} /></label>
        <label>सब-हेडलाइन<textarea rows={2} value={edition.lead.subtitle} onChange={(e) => updateLead("subtitle", e.target.value)} /></label>
        <label>मुख्य खबर<textarea rows={9} value={edition.lead.body} onChange={(e) => updateLead("body", e.target.value)} /></label>
        <label>मुख्य फोटो<input type="file" accept="image/*" onChange={(e) => uploadImage(e.target.files?.[0], (url) => updateLead("image", url))} /></label>
        {edition.lead.image && <button className="news-remove-image" onClick={() => updateLead("image", "")}>मुख्य फोटो हटाएँ</button>}
        <label>फोटो कैप्शन<input value={edition.lead.caption} onChange={(e) => updateLead("caption", e.target.value)} /></label>
      </section>
      {edition.stories.map((story, index) => <section className="news-tool-section" key={story.id}>
        <div className="news-story-tool-head"><h3>खबर {index + 2}</h3><button type="button" onClick={() => setEdition((old) => ({ ...old, stories: old.stories.filter((s) => s.id !== story.id) }))}>हटाएँ</button></div>
        <label>हेडलाइन<input value={story.title} onChange={(e) => updateStory(story.id, "title", e.target.value)} /></label>
        <label>उप-शीर्षक<input value={story.subtitle} onChange={(e) => updateStory(story.id, "subtitle", e.target.value)} /></label>
        <label>खबर<textarea rows={5} value={story.body} onChange={(e) => updateStory(story.id, "body", e.target.value)} /></label>
        <label>फोटो<input type="file" accept="image/*" onChange={(e) => uploadImage(e.target.files?.[0], (url) => updateStory(story.id, "image", url))} /></label>
        {story.image && <button className="news-remove-image" onClick={() => updateStory(story.id, "image", "")}>फोटो हटाएँ</button>}
        <label>कैप्शन<input value={story.caption} onChange={(e) => updateStory(story.id, "caption", e.target.value)} /></label>
      </section>)}
      <button className="news-add-story" onClick={addStory}>＋ नई खबर जोड़ें</button>
      <div className="news-print-actions"><button onClick={printPdf}>PDF / प्रिंट निकालें</button><small>ब्राउज़र में Destination: Save as PDF चुनें।</small></div>
      <p className="news-editor-note">ड्राफ्ट इसी डिवाइस और ब्राउज़र में सेव होता है। अभी क्लाउड में सेव या दूसरे डिवाइस पर सिंक नहीं होता।</p>
    </aside>

    <section className={`news-preview-wrap ${edition.color === "mono" ? "news-mono" : ""}`}>
      <div className="news-preview-toolbar"><span>लाइव प्रीव्यू · {edition.size} · {edition.columns} कॉलम · {words} शब्द</span><button onClick={printPdf}>PDF डाउनलोड / प्रिंट</button></div>
      <article className={`newspaper-page size-${edition.size.toLowerCase()}`} style={{ "--news-columns": edition.columns } as React.CSSProperties}>
        <header className="paper-masthead"><div className="paper-topline"><span>{edition.place}</span><span>स्थानीय समाचार · निष्पक्ष पत्रकारिता</span><span>{edition.price}</span></div><h1>{edition.name || "आपका अखबार"}</h1><div className="paper-date-line"><span>जनहित में जारी</span><strong>{edition.date}</strong><span>विशेष संस्करण</span></div></header>
        <div className="paper-breaking">आज की ताज़ा खबरें <span>◆</span> शहर · देश · दुनिया · समाज</div>
        <section className="paper-lead">
          <div className="paper-kicker">मुख्य समाचार</div>
          <h2>{edition.lead.title}</h2>
          <p className="paper-lead-sub">{edition.lead.subtitle}</p>
          {edition.lead.image && <figure><img src={edition.lead.image} alt="मुख्य समाचार" />{edition.lead.caption && <figcaption>{edition.lead.caption}</figcaption>}</figure>}
          <div className="paper-lead-body">{edition.lead.body.split(/\n+/).filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}</div>
        </section>
        <div className="paper-stories" style={{ columnCount: edition.columns }}>
          {edition.stories.map((story) => <section className="paper-story" key={story.id}>
            {story.image && <figure><img src={story.image} alt="" />{story.caption && <figcaption>{story.caption}</figcaption>}</figure>}
            <h3>{story.title}</h3>{story.subtitle && <h4>{story.subtitle}</h4>}
            {story.body.split(/\n+/).filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}
          </section>)}
        </div>
        <footer className="paper-footer"><span>{edition.name}</span><span>{edition.place}</span><span>समाचार की पुष्टि कर प्रकाशित करें</span></footer>
      </article>
    </section>
  </div>;
}
