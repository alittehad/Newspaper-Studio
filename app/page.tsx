"use client";

import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import type { User } from "@supabase/supabase-js";
import PdfDocumentPreview from "@/components/pdf-document-preview";

const languages = ["हिंदी", "English", "मराठी", "ગુજરાતી"];

export default function Home() {
  const [language, setLanguage] = useState("हिंदी");
  const [fileName, setFileName] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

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

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setAuthError("");
    setMessage("");
    const supabase = createClient();
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) {
          setMessage("आपका अकाउंट बनाने का अनुरोध सफल रहा। कृपया ईमेल में आए पुष्टि लिंक पर क्लिक करें, फिर लॉगिन करें।");
        } else {
          setMessage("आपका अकाउंट बन गया और आप लॉगिन हो गए हैं।");
          setAuthOpen(false);
        }
      } else if (authMode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setMessage("लॉगिन सफल रहा।");
        setAuthOpen(false);
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setMessage("अगर यह ईमेल अकाउंट से जुड़ा है, तो पासवर्ड रीसेट लिंक भेज दिया गया है।");
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "अभी यह काम पूरा नहीं हो पाया।");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleLogin() {
    setBusy(true);
    setAuthError("");
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) throw error;
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Google से लॉगिन शुरू नहीं हो पाया।");
      setBusy(false);
    }
  }

  async function handleSignOut() {
    const { error } = await createClient().auth.signOut();
    if (error) setAuthError(error.message);
    else setMessage("आप लॉगआउट हो गए हैं।");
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
            <button className="login-button" type="button" onClick={() => { setAuthMode("login"); setAuthOpen(true); setAuthError(""); setMessage(""); }}>लॉगिन / साइन अप</button>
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

      {authOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}>
          <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="modal-close" type="button" aria-label="बंद करें" onClick={() => setAuthOpen(false)}>×</button>
            <div className="eyebrow">NEWSPAPER STUDIO ACCOUNT</div>
            <h2 id="auth-title">{authMode === "signup" ? "नया अकाउंट बनाएँ" : authMode === "reset" ? "पासवर्ड रीसेट करें" : "अपने अकाउंट में लॉगिन करें"}</h2>
            <p className="auth-intro">अपने अखबार के काम को अपने अकाउंट से जोड़ें।</p>
            <button className="google-login-button" type="button" onClick={handleGoogleLogin} disabled={busy}>
              <span className="google-g">G</span> Google से लॉगिन करें
            </button>
            <div className="auth-divider"><span>या ईमेल से लॉगिन करें</span></div>
            <form onSubmit={handleAuth}>
              <label htmlFor="auth-email">ईमेल</label>
              <input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="आपका ईमेल" />
              {authMode !== "reset" && (
                <>
                  <label htmlFor="auth-password">पासवर्ड</label>
                  <input id="auth-password" type="password" autoComplete={authMode === "signup" ? "new-password" : "current-password"} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="कम से कम 6 अक्षर" />
                </>
              )}
              {authError && <p className="notice error-notice" role="alert">{authError}</p>}
              {message && <p className="notice success-notice" role="status">{message}</p>}
              <button className="auth-submit" type="submit" disabled={busy}>{busy ? "कृपया प्रतीक्षा करें..." : authMode === "signup" ? "अकाउंट बनाएँ" : authMode === "reset" ? "रीसेट लिंक भेजें" : "लॉगिन करें"}</button>
            </form>
            <div className="auth-links">
              {authMode === "login" && <><button type="button" onClick={() => { setAuthMode("signup"); setAuthError(""); setMessage(""); }}>नया अकाउंट बनाएँ</button><button type="button" onClick={() => { setAuthMode("reset"); setAuthError(""); setMessage(""); }}>पासवर्ड भूल गए?</button></>}
              {authMode !== "login" && <button type="button" onClick={() => { setAuthMode("login"); setAuthError(""); setMessage(""); }}>लॉगिन पर वापस जाएँ</button>}
            </div>
          </section>
        </div>
      )}
      <footer>Newspaper Studio <span>•</span> आपका अखबार, आपकी पहचान</footer>
    </main>
  );
}
