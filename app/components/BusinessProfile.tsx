"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/utils/supabase/client";

type Profile = { business_name: string; business_description: string; contact_details: string };

export default function BusinessProfile() {
  const [supabase, setSupabase] = useState<SupabaseClient | null>(null);
  const [profile, setProfile] = useState<Profile>({ business_name: "", business_description: "", contact_details: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const client = createSupabaseBrowserClient();
        if (!alive) return;
        setSupabase(client);
        const { data: userData, error: userError } = await client.auth.getUser();
        if (userError || !userData.user) {
          if (alive) setMessage("लॉगिन सत्र नहीं मिला। दोबारा लॉगिन करें।");
          return;
        }
        const { data, error } = await client.from("business_profiles")
          .select("business_name,business_description,contact_details")
          .eq("user_id", userData.user.id).maybeSingle();
        if (!alive) return;
        if (error) setMessage("प्रोफाइल लोड नहीं हुई। पहले नई business_profiles SQL migration लागू करें।");
        else if (data) setProfile(data);
      } catch {
        if (alive) setMessage("Supabase सेटिंग उपलब्ध नहीं है। पेज रीफ्रेश करें या सेटिंग जाँचें।");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => { alive = false; };
  }, []);

  async function save() {
    if (!supabase) {
      setMessage("सेव करने की सेवा उपलब्ध नहीं है। पेज रीफ्रेश करें।");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setMessage("लॉगिन सत्र समाप्त है। दोबारा लॉगिन करें।");
        return;
      }
      const { error } = await supabase.from("business_profiles").upsert({
        user_id: userData.user.id,
        ...profile,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      setMessage(error ? "सेव नहीं हुआ। जाँचें कि business_profiles SQL migration लागू है।" : "बिजनेस प्रोफाइल सुरक्षित हो गई।");
    } catch {
      setMessage("प्रोफाइल सेव नहीं हो पाई। इंटरनेट कनेक्शन जाँचें।");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="social-card">बिजनेस प्रोफाइल लोड हो रही है…</div>;

  return <div className="social-card">
    <div className="social-heading"><div><div className="social-eyebrow">BUSINESS PROFILE</div><h2>बिजनेस प्रोफाइल</h2><p>यह जानकारी आपके लॉगिन अकाउंट में सुरक्षित होगी।</p></div></div>
    <label className="social-field">बिजनेस का नाम<input value={profile.business_name} onChange={event => setProfile(current => ({ ...current, business_name: event.target.value }))} placeholder="बिजनेस का नाम" /></label>
    <label className="social-field">आप क्या काम करते हैं?<textarea rows={4} value={profile.business_description} onChange={event => setProfile(current => ({ ...current, business_description: event.target.value }))} placeholder="अपने प्रोडक्ट, सेवाएँ और खासियत लिखें।" /></label>
    <label className="social-field">पता और संपर्क<input value={profile.contact_details} onChange={event => setProfile(current => ({ ...current, contact_details: event.target.value }))} placeholder="पता / फोन / WhatsApp" /></label>
    <button className="social-primary" onClick={save} disabled={saving || !supabase}>{saving ? "सेव हो रहा है…" : "प्रोफाइल सेव करें"}</button>
    {message && <div className="social-notice" role="status">{message}</div>}
  </div>;
}
