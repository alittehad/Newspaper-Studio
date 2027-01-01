"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const BUCKET = "zara-payment-qr";
const FILE_PATH = "upi-qr";

export default function PaymentQrSettings() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState("");

  async function uploadQr(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setMessage("कृपया PNG, JPG या WEBP फोटो चुनें।");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("QR फोटो 5 MB से छोटी होनी चाहिए।");
      return;
    }

    setBusy(true);
    setMessage("QR अपलोड हो रहा है…");
    try {
      const supabase = createClient();
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) throw new Error("कृपया दोबारा लॉगिन करें।");
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${FILE_PATH}.${ext}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
        upsert: true,
        contentType: file.type,
        cacheControl: "0",
      });
      if (error) throw error;
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      const url = `${data.publicUrl}?v=${Date.now()}`;
      setPreview(url);
      setMessage("QR कोड सफलतापूर्वक अपलोड हो गया। अब यही QR भुगतान पेज पर दिखाया जा सकता है।");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "QR अपलोड नहीं हो पाया। Supabase SQL सेटअप जाँचें।");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  return (
    <section style={{ marginTop: 30, padding: 22, background: "#17243b", border: "1px solid #34445e", borderRadius: 16 }}>
      <h2 style={{ margin: "0 0 8px" }}>UPI QR कोड सेटिंग</h2>
      <p style={{ color: "#aebbd0", marginTop: 0 }}>अपना UPI QR यहाँ अपलोड करें। PNG, JPG या WEBP — अधिकतम 5 MB। नया QR अपलोड करने पर पुरानी फाइल बदल जाएगी।</p>
      <label style={{ display: "inline-flex", padding: "11px 16px", borderRadius: 9, background: "#f4c45d", color: "#172033", fontWeight: 700, cursor: busy ? "wait" : "pointer", opacity: busy ? .6 : 1 }}>
        {busy ? "अपलोड हो रहा है…" : "QR फोटो चुनें और अपलोड करें"}
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={uploadQr} style={{ display: "none" }} />
      </label>
      {preview && <div style={{ marginTop: 18 }}><p style={{ color: "#aebbd0" }}>अपलोड किया गया QR:</p><img src={preview} alt="UPI payment QR code" style={{ width: 220, maxWidth: "100%", background: "#fff", padding: 10, borderRadius: 12 }} /></div>}
      {message && <p role="status" style={{ marginBottom: 0, color: message.includes("सफलतापूर्वक") ? "#86efac" : "#fbbf24" }}>{message}</p>}
      <p style={{ color: "#aebbd0", fontSize: 12, marginBottom: 0 }}>ध्यान दें: QR अपलोड होने के बाद भी भुगतान की पुष्टि एडमिन UTR को बैंक/UPI ऐप में जाँचकर ही करेगा।</p>
    </section>
  );
}
