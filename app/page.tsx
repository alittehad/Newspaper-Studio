"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut, type User } from "firebase/auth";
import { firebaseAuth } from "@/utils/firebase/client";
import PdfDocumentPreview from "@/components/pdf-document-preview";

const languages = ["हिंदी", "English", "मराठी", "ગુજરાતી"];

export default function Home() {
  const [language, setLanguage] = useState("हिंदी");
  const [fileName, setFileName] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [authError, setAuthError] = useState("");

  useEffect(() => onAuthStateChanged(firebaseAuth, setUser), []);

  function handleFile(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf") {
      alert("कृपया PDF फाइल चुनें।");
      return;
    }
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setFileName(file.name);
    setPdfFile(file);
    setPdfUrl(URL.createObjectURL(file));
  }

  async function handleGoogleSignIn() {
    setBusy(true);
    setAuthError("");
    setMessage("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(firebaseAuth, provider);
      setMessage("Google से लॉगिन सफल रहा।");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Google लॉगिन पूरा नहीं हो पाया।");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    try {
      await signOut(firebaseAuth);
      setMessage("आप लॉगआउट हो गए हैं।");
      setAuthError("");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "लॉगआउट नहीं हो पाया।");
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">N</span><span>Newspaper <b>Studio</b></span></a>
        <div className="top-actions">
          <span className="status"><i /> आपका कार्य सुरक्षित रहेगा</span>
          {user ? (
            <div className="account-actions">
              <span className="account-email">{user.email}</span>
              <button className="login-button" type="button" onClick={handleSignOut}>लॉगआउट</button>
            </div>
          ) : (
            <button className="login-button" type="button" onClick={handleGoogleSignIn} disabled={busy}>{busy ? "कृपया प्रतीक्षा करें..." : "Google से लॉगिन"}</button>
          )}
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
            <div><span className="pdf-icon">PDF</span><div><strong>{fileName}</strong><small>फाइल चुनी गई — अभी केवल इस ब्राउज़र में</small></div></div>
            <button onClick={() => { setFileName(""); setPdfFile(null); setPdfUrl(""); }} type="button">हटाएँ</button>
          </div>
        )}

        {pdfUrl ? (
          <div className="preview">
            <div className="preview-heading"><strong>PDF Preview</strong><a href={pdfUrl} target="_blank" rel="noreferrer">नई विंडो में खोलें ↗</a></div>
            {pdfFile && <PdfDocumentPreview file={pdfFile} />}
          </div>
        ) : (
          <div className="next-steps">
            <h3>इसके बाद क्या कर सकेंगे?</h3>
            <div className="feature-grid">
              <article><span>▤</span><b>पेज एडिट करें</b><p>हेडलाइन, कॉलम और लेख व्यवस्थित करें।</p></article>
              <article><span>▧</span><b>फोटो और विज्ञापन</b><p>तस्वीरें और विज्ञापन जोड़ें।</p></article>
              <article><span>⇩</span><b>PDF डाउनलोड</b><p>तैयार अखबार को PDF में निकालें।</p></article>
            </div>
            <p className="coming-note">पूरा एडिटर, PDF से डिज़ाइन दोबारा बनाने और ऑनलाइन फाइल सेव करने की सुविधाएँ अभी बननी बाकी हैं।</p>
          </div>
        )}
        {message && <p className="notice success-notice" role="status">{message}</p>}
      </section>

      {authError && <p className="notice error-notice" role="alert">{authError}</p>}
      <footer>Newspaper Studio <span>•</span> आपका अखबार, आपकी पहचान</footer>
    </main>
  );
}
