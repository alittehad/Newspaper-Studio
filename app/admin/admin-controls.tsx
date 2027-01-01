"use client";

import { useState, useTransition } from "react";
import { adjustUserCredits, reviewPayment, setUserPlan } from "./actions";

type UserRow = { id: string; email: string | null; plan: string; credits_balance: number; role: string; is_active: boolean };
type PaymentRow = { id: string; user_id: string; requested_plan: string; amount: number; requested_credits: number; utr: string; status: string; created_at: string; profiles?: { email?: string | null } | null };

export function UserControls({ user }: { user: UserRow }) {
  const [plan, setPlan] = useState(user.plan || "free");
  const [amount, setAmount] = useState("3");
  const [reason, setReason] = useState("Admin द्वारा क्रेडिट समायोजन");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function savePlan() {
    startTransition(async () => {
      const result = await setUserPlan(user.id, plan);
      setMessage(result.message);
    });
  }
  function saveCredits() {
    startTransition(async () => {
      const result = await adjustUserCredits(user.id, Number(amount), reason);
      setMessage(result.message);
    });
  }

  return <div style={{ display: "grid", gap: 9, minWidth: 240 }}>
    <div style={{ display: "flex", gap: 7 }}>
      <select value={plan} onChange={e => setPlan(e.target.value)} style={field}>
        <option value="free">FREE</option><option value="pro">PRO</option><option value="business">BUSINESS</option>
      </select>
      <button type="button" disabled={pending} onClick={savePlan} style={button}>प्लान सेव</button>
    </div>
    <div style={{ display: "flex", gap: 7 }}>
      <input aria-label="क्रेडिट की संख्या" type="number" min="-10000" max="10000" value={amount} onChange={e => setAmount(e.target.value)} style={{ ...field, width: 85 }} />
      <input aria-label="क्रेडिट बदलने का कारण" value={reason} onChange={e => setReason(e.target.value)} style={{ ...field, minWidth: 110, flex: 1 }} />
      <button type="button" disabled={pending || !Number(amount)} onClick={saveCredits} style={button}>क्रेडिट</button>
    </div>
    {message && <small role="status" style={{ color: message.includes("नहीं") || message.includes("केवल") ? "#fca5a5" : "#86efac" }}>{message}</small>}
  </div>;
}

export function PaymentReview({ payment }: { payment: PaymentRow }) {
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  function decide(approve: boolean) {
    startTransition(async () => {
      const result = await reviewPayment(payment.id, approve, note);
      setMessage(result.message);
    });
  }
  return <div style={{ display: "grid", gap: 8, minWidth: 180 }}>
    <input value={note} onChange={e => setNote(e.target.value)} placeholder="Admin टिप्पणी (वैकल्पिक)" style={field} />
    <div style={{ display: "flex", gap: 8 }}>
      <button type="button" disabled={pending || payment.status !== "pending"} onClick={() => decide(true)} style={button}>Approve</button>
      <button type="button" disabled={pending || payment.status !== "pending"} onClick={() => decide(false)} style={{ ...button, background: "#7f1d1d", color: "#fff" }}>Reject</button>
    </div>
    {message && <small role="status">{message}</small>}
  </div>;
}

const field: React.CSSProperties = { background: "#0b1729", color: "#fff", border: "1px solid #40516d", borderRadius: 7, padding: "8px", minWidth: 0 };
const button: React.CSSProperties = { background: "#f4c45d", color: "#172033", border: 0, borderRadius: 7, padding: "8px 10px", fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" };
