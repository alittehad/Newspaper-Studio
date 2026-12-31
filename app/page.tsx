"use client";

import { useState } from "react";

const languages = ["हिंदी", "English", "मराठी", "ગુજરાતી"];

export default function Home() {
  const [language, setLanguage] = useState("हिंदी");
  const [fileName, setFileName] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");

  function handleFile(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf") {
      alert("कृपया PDF फाइल चुनें।");
      return;
    }
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setFileName(file.name);
    setPdfUrl(URL.createObjectURL(file));
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">N</span><span>Newspaper <b>Studio</b></span></a>
        <div className="top-actions">
          <span className="status"><i /> आपका कार्य सुरक्षित रहेगा</span>
          <button className="login-button" type="button" onClick={() => alert("लॉगिन सुविधा अगले चरण में जोड़ी जाएगी।")}>लॉगिन</button>
        </div>
      </header>

      <section className="hero">
        <div className="eyebrow">YOUR NEWSROOM, YOUR DESIGN</div>
        <h1>अपना अखबार <span>बनाएँ।</span></h1>
        <p>PDF अपलोड करें, उसका डिज़ाइन तैयार करें और अपना अखबार प्रकाशित करें।</p>
        <div className="language-row" aria-label="भाषा चुनें">
          {languages.map((item) => (
            <button key={item} className={language === item ? "language active" : "language"} onClick={() => setLanguage(item)}>{item}</button>
          ))}
        </div>
      </section>

      <section className="workspace">
        <div className="section-heading">
          <div><span className="step">01</span><div><h2>अपनी PDF से शुरुआत करें</h2><p>अपने पुराने अखबार की PDF अपलोड करें।</p></div></div>
          <span className="file-tag">PDF UPLOAD</span>
        </div>

        <label className="upload-panel" htmlFor="pdf-upload">
          <span className="upload-icon">↑</span>
          <strong>PDF फाइल यहाँ चुनें</strong>
          <span>अपने कंप्यूटर से अखबार की PDF अपलोड करें</span>
          <small>केवल PDF फाइल</small>
          <input id="pdf-upload" type="file" accept="application/pdf,.pdf" onChange={(e) => handleFile(e.target.files?.[0])} />
        </label>

        {fileName && (
          <div className="file-info">
            <div><span className="pdf-icon">PDF</span><div><strong>{fileName}</strong><small>फाइल चुनी गई</small></div></div>
            <button onClick={() => { setFileName(""); setPdfUrl(""); }} type="button">हटाएँ</button>
          </div>
        )}

        {pdfUrl ? (
          <div className="preview">
            <div className="preview-heading"><strong>PDF Preview</strong><a href={pdfUrl} target="_blank" rel="noreferrer">नई विंडो में खोलें ↗</a></div>
            <iframe title="PDF preview" src={pdfUrl} />
          </div>
        ) : (
          <div className="next-steps">
            <h3>इसके बाद क्या कर सकेंगे?</h3>
            <div className="feature-grid">
              <article><span>▤</span><b>पेज एडिट करें</b><p>हेडलाइन, कॉलम और लेख व्यवस्थित करें।</p></article>
              <article><span>▧</span><b>फोटो और विज्ञापन</b><p>तस्वीरें और विज्ञापन जोड़ें।</p></article>
              <article><span>⇩</span><b>PDF डाउनलोड</b><p>तैयार अखबार को PDF में निकालें।</p></article>
            </div>
            <p className="coming-note">एडिटर, अकाउंट और PDF से डिज़ाइन दोबारा बनाने की सुविधाएँ अगले चरणों में जोड़ी जाएँगी।</p>
          </div>
        )}
      </section>
      <footer>Newspaper Studio <span>•</span> आपका अखबार, आपकी पहचान</footer>
    </main>
  );
}