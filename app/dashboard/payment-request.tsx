"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function PaymentRequest() {
  const [plan, setPlan] = useState("pro");
  const [amount, setAmount] = useState("");
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setMessage("सही भुगतान राशि भरें।");
      return;
    }
    if (utr.trim().length < 6) {
      setMessage("कृपया सही UTR / Transaction ID भरें।");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error("कृपया दोबारा लॉगिन करें।");
      const { error } = await supabase.from("payment_requests").insert({
        user_id: user.id,
        requested_plan: plan,
        amount: numericAmount,
        requested_credits: 0,
        utr: utr.trim(),
      });
      if (error) throw error;
      setMessage("आपका भुगतान अनुरोध भेज दिया गया है। Admin बैंक/UPI ऐप में UTR जाँचकर निर्णय करेगा।");
      setAmount("");
      setUtr("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "अनुरोध भेजा नहीं जा सका।");
    } finally {
      setBusy(false);
    }
  }

  return <section style={{ background: "#15223a", border: "1px solid #2b3d5c", borderRadius: 16, padding: 22 }}>
    <h2>प्लान भुगतान अनुरोध</h2>
    <p style={{ color: "#aebbd0", lineHeight: 1.6 }}>UPI से भुगतान करने के बाद अपना UTR यहाँ भेजें। भुगतान की पुष्टि Admin बैंक/UPI ऐप में जाँचकर करेगा। अनुरोध भेजने से प्लान अपने-आप सक्रिय नहीं होगा।</p>
    <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
      <label style={label}>प्लान
        <select value={plan} onChange={e => setPlan(e.target.value)} style={field}>
          <option value="pro">PRO</option><option value="business">BUSINESS</option>
        </select>
      </label>
      <label style={label}>भुगतान राशि (₹)
        <input type="number" min="1" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} style={field} placeholder="जितना भुगतान किया" />
      </label>
      <label style={label}>UTR / Transaction ID
        <input required value={utr} onChange={e => setUtr(e.target.value)} style={field} placeholder="UPI ऐप से UTR डालें" />
      </label>
      <button disabled={busy} type="submit" style={button}>{busy ? "भेजा जा रहा है…" : "भुगतान अनुरोध भेजें"}</button>
    </form>
    {message && <p role="status" style={{ color: message.includes("नहीं") || message.includes("सही") ? "#fbbf24" : "#86efac" }}>{message}</p>}
  </section>;
}
const label: React.CSSProperties = { display: "grid", gap: 6, color: "#e2e8f0", fontSize: 14 };
const field: React.CSSProperties = { background: "#0b1729", color: "#fff", border: "1px solid #40516d", borderRadius: 8, padding: 11 };
const button: React.CSSProperties = { background: "#f4c45d", color: "#172033", border: 0, borderRadius: 8, padding: 12, fontWeight: 800, cursor: "pointer" };
