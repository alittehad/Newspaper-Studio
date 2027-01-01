"use client";

import { useState, useTransition } from "react";
import { adjustUserCredits, reviewPayment, saveSiteSetting, setUserActive, setUserPlan } from "./actions";

type UserRow = { id: string; email: string | null; plan: string; credits_balance: number; role: string; is_active: boolean };
type PaymentRow = { id: string; user_id: string; requested_plan: string; amount: number; requested_credits: number; utr: string; status: string; created_at: string };

export function UserControls({ user }: { user: UserRow }) {
  const [plan, setPlan] = useState(user.plan || "free");
  const [amount, setAmount] = useState("3");
  const [reason, setReason] = useState("Admin द्वारा क्रेडिट समायोजन");
  const [active, setActive] = useState(user.is_active !== false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function savePlan() { startTransition(async () => { const r = await setUserPlan(user.id, plan); setMessage(r.message); }); }
  function saveCredits() { startTransition(async () => { const r = await adjustUserCredits(user.id, Number(amount), reason); setMessage(r.message); }); }
  function toggleActive() { startTransition(async () => { const next = !active; const r = await setUserActive(user.id, next); if (r.ok) setActive(next); setMessage(r.message); }); }
  return <div style={{ display: "grid", gap: 9, minWidth: 250 }}>
    <div style={{ display: "flex", gap: 7 }}>
      <select value={plan} onChange={e => setPlan(e.target.value)} style={field}><option value="free">FREE</option><option value="pro">PRO</option><option value="business">BUSINESS</option></select>
      <button type="button" disabled={pending} onClick={savePlan} style={button}>प्लान सेव</button>
    </div>
    <div style={{ display: "flex", gap: 7 }}>
      <input aria-label="क्रेडिट की संख्या" type="number" min="-10000" max="10000" value={amount} onChange={e => setAmount(e.target.value)} style={{ ...field, width: 78 }} />
      <input aria-label="क्रेडिट बदलने का कारण" value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, minWidth: 100, flex: 1 }} />
      <button type="button" disabled={pending || !Number(amount)} onClick={saveCredits} style={button}>क्रेडिट</button>
    </div>
    <button type="button" disabled={pending || user.role === "admin"} onClick={toggleActive} style={{ ...button, background: active ? "#7f1d1d" : "#166534", color: "#fff" }}>{active ? "यूजर निष्क्रिय करें" : "यूजर सक्रिय करें"}</button>
    {message && <small role="status" style={{ color: message.includes("नहीं") || message.includes("केवल") ? "#fca5a5" : "#86efac" }}>{message}</small>}
  </div>;
}

export function PaymentReview({ payment }: { payment: PaymentRow }) {
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function decide(approve: boolean) { startTransition(async () => { const r = await reviewPayment(payment.id, approve, note); setMessage(r.message); }); }
  return <div style={{ display: "grid", gap: 8, minWidth: 180 }}>
    <input value={note} onChange={e => setNote(e.target.value)} placeholder="Admin टिप्पणी (वैकल्पिक)" style={field} />
    <div style={{ display: "flex", gap: 8 }}>
      <button type="button" disabled={pending || payment.status !== "pending"} onClick={() => decide(true)} style={button}>Approve</button>
      <button type="button" disabled={pending || payment.status !== "pending"} onClick={() => decide(false)} style={{ ...button, background: "#7f1d1d", color: "#fff" }}>Reject</button>
    </div>
    {message && <small role="status">{message}</small>}
  </div>;
}

export function SiteSettings({ initial }: { initial: { site_name?: string; announcement?: string; maintenance_mode?: boolean } }) {
  const [siteName, setSiteName] = useState(initial.site_name || "ZARA NEWS REEL STUDIO");
  const [announcement, setAnnouncement] = useState(initial.announcement || "");
  const [maintenance, setMaintenance] = useState(Boolean(initial.maintenance_mode));
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function save(key: string, value: string) { startTransition(async () => { const r = await saveSiteSetting(key, value); setMessage(r.message); }); }
  return <div style={{ display: "grid", gap: 12 }}>
    <label style={labelStyle}>वेबसाइट का नाम<input value={siteName} onChange={e => setSiteName(e.target.value)} style={field}/></label>
    <button type="button" disabled={pending || !siteName.trim()} onClick={() => save("site_name", siteName.trim())} style={button}>नाम सेव करें</button>
    <label style={labelStyle}>यूज़र के लिए घोषणा<textarea value={announcement} onChange={e => setAnnouncement(e.target.value)} rows={3} style={field}/></label>
    <button type="button" disabled={pending} onClick={() => save("announcement", announcement)} style={button}>घोषणा सेव करें</button>
    <label style={{ display: "flex", alignItems: "center", gap: 9, color: "#fff" }}><input type="checkbox" checked={maintenance} onChange={e => setMaintenance(e.target.checked)}/> Maintenance Mode (केवल सेटिंग सेव होगी; सार्वजनिक साइट ब्लॉक नहीं होगी)</label>
    <button type="button" disabled={pending} onClick={() => save("maintenance_mode", String(maintenance))} style={button}>Maintenance सेटिंग सेव करें</button>
    {message && <small role="status" style={{ color: "#86efac" }}>{message}</small>}
  </div>;
}

const field: React.CSSProperties = { background: "#0b1729", color: "#fff", border: "1px solid #40516d", borderRadius: 7, padding: "8px", minWidth: 0, width: "100%" };
const button: React.CSSProperties = { background: "#f4c45d", color: "#172033", border: 0, borderRadius: 7, padding: "8px 10px", fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" };
const labelStyle: React.CSSProperties = { display: "grid", gap: 6, color: "#aebbd0" };
