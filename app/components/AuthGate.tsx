"use client";

import { FormEvent, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/utils/supabase/client";
import SocialStudio from "./SocialStudio";

export default function AuthGate() {
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      setUserEmail(data.session?.user.email ?? null);
      if (error) setMessage(error.message);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null);
      setLoading(false);
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = mode === "login"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) {
        setMessage("रजिस्ट्रेशन हो गया। अपने ईमेल में आया confirmation link खोलकर फिर लॉगिन करें।");
      } else {
        setMessage(mode === "signup" ? "अकाउंट बन गया।" : "लॉगिन सफल रहा।");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "लॉगिन नहीं हो पाया। दोबारा कोशिश करें।");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    setMessage(error?.message ?? "आप लॉगआउट हो गए हैं।");
    setBusy(false);
  }

  if (loading) return <main className="zara-auth-page"><div className="zara-auth-card">ZARA AI STUDIO लोड हो रहा है…</div></main>;

  if (!userEmail) return (
    <main className="zara-auth-page">
      <form className="zara-auth-card" onSubmit={submit}>
        <div className="zara-auth-mark">Z</div>
        <div className="social-eyebrow">ZARA AI STUDIO</div>
        <h1>{mode === "login" ? "अपने अकाउंट में लॉगिन करें" : "नया अकाउंट बनाएँ"}</h1>
        <p>Instagram और Facebook वर्कस्पेस खोलने के लिए ईमेल से लॉगिन करें।</p>
        <label>ईमेल<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" /></label>
        <label>पासवर्ड<input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={6} required value={password} onChange={event => setPassword(event.target.value)} placeholder="कम-से-कम 6 अक्षर" /></label>
        <button className="social-primary" disabled={busy}>{busy ? "कृपया प्रतीक्षा करें…" : mode === "login" ? "लॉगिन करें" : "रजिस्ट्रेशन करें"}</button>
        <button type="button" className="zara-auth-switch" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }}>
          {mode === "login" ? "नया अकाउंट बनाना है? रजिस्ट्रेशन करें" : "पहले से अकाउंट है? लॉगिन करें"}
        </button>
        {message && <div className="social-notice" role="status">{message}</div>}
        <small>आपका पासवर्ड इस ऐप में सेव नहीं किया जाता; लॉगिन Supabase Auth से होता है।</small>
      </form>
    </main>
  );

  return <><div className="zara-user-bar"><span>लॉगिन: <b>{userEmail}</b></span><button onClick={signOut} disabled={busy}>लॉगआउट</button></div><SocialStudio /></>;
}
