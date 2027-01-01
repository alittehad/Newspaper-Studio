"use client";

import { FormEvent, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/utils/supabase/client";
import SocialStudio from "./SocialStudio";

export default function AuthGate() {
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [recovery, setRecovery] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    let unsubscribe: (() => void) | undefined;

    try {
      const client = createSupabaseBrowserClient();
      if (!alive) return;
      setSupabase(client);

      void client.auth.getSession().then(({ data, error }) => {
        if (!alive) return;
        setUserEmail(data.session?.user.email ?? null);
        if (error) setMessage(error.message);
        setLoading(false);
      }).catch(() => {
        if (alive) {
          setMessage("लॉगिन सेवा से संपर्क नहीं हो पाया। इंटरनेट और Supabase सेटिंग जाँचें।");
          setLoading(false);
        }
      });

      const { data: listener } = client.auth.onAuthStateChange((event, session) => {
        if (!alive) return;
        if (event === "PASSWORD_RECOVERY") setRecovery(true);
        setUserEmail(session?.user.email ?? null);
        setLoading(false);
      });
      unsubscribe = () => listener.subscription.unsubscribe();
    } catch {
      setMessage("Supabase सेटिंग अभी उपलब्ध नहीं है। NEXT_PUBLIC_SUPABASE_URL और publishable key जोड़ें।");
      setLoading(false);
    }

    return () => {
      alive = false;
      unsubscribe?.();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setMessage("लॉगिन सेवा की सेटिंग उपलब्ध नहीं है।");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (recovery) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setRecovery(false);
        setPassword("");
        setMessage("पासवर्ड सफलतापूर्वक बदल गया।");
        return;
      }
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

  async function resetPassword() {
    if (!supabase || !email.trim()) {
      setMessage("पहले अपना ईमेल लिखें।");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      setMessage("पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "रीसेट ईमेल नहीं भेजा जा सका।");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    setMessage(error?.message ?? "आप लॉगआउट हो गए हैं।");
    setBusy(false);
  }

  if (loading) return <main className="zara-auth-page"><div className="zara-auth-card">ZARA AI STUDIO लोड हो रहा है…</div></main>;

  if (!userEmail || recovery) return (
    <main className="zara-auth-page">
      <form className="zara-auth-card" onSubmit={submit}>
        <div className="zara-auth-mark">Z</div>
        <div className="social-eyebrow">ZARA AI STUDIO</div>
        <h1>{recovery ? "नया पासवर्ड सेट करें" : mode === "login" ? "अपने अकाउंट में लॉगिन करें" : "नया अकाउंट बनाएँ"}</h1>
        <p>{recovery ? "अपने अकाउंट के लिए नया पासवर्ड बनाएँ।" : "Instagram और Facebook वर्कस्पेस खोलने के लिए ईमेल से लॉगिन करें।"}</p>
        {!recovery && <label>ईमेल<input type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" /></label>}
        <label>{recovery ? "नया पासवर्ड" : "पासवर्ड"}<input type="password" autoComplete={recovery || mode === "signup" ? "new-password" : "current-password"} minLength={6} required value={password} onChange={event => setPassword(event.target.value)} placeholder="कम-से-कम 6 अक्षर" /></label>
        <button className="social-primary" disabled={busy || !supabase}>{busy ? "कृपया प्रतीक्षा करें…" : recovery ? "नया पासवर्ड सेव करें" : mode === "login" ? "लॉगिन करें" : "रजिस्ट्रेशन करें"}</button>
        {!recovery && mode === "login" && <button type="button" className="zara-auth-switch" onClick={resetPassword} disabled={busy || !supabase}>पासवर्ड भूल गए? ईमेल पर रीसेट लिंक भेजें</button>}
        {!recovery && <button type="button" className="zara-auth-switch" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMessage(""); }}>
          {mode === "login" ? "नया अकाउंट बनाना है? रजिस्ट्रेशन करें" : "पहले से अकाउंट है? लॉगिन करें"}
        </button>}
        {message && <div className="social-notice" role="status">{message}</div>}
        <small>आपका पासवर्ड इस ऐप में सेव नहीं किया जाता; लॉगिन Supabase Auth से होता है।</small>
      </form>
    </main>
  );

  return <><div className="zara-user-bar"><span>लॉगिन: <b>{userEmail}</b></span><button onClick={signOut} disabled={busy}>लॉगआउट</button></div><SocialStudio /></>;
}
