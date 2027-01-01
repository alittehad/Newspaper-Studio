import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import PaymentQrSettings from "./payment-qr-settings";
import { PaymentReview, UserControls } from "./admin-controls";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error: roleError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (roleError || profile?.role !== "admin") redirect("/dashboard");

  const [usersResult, projectsResult, subsResult, creditsResult, paymentsResult] = await Promise.all([
    supabase.from("profiles").select("id,email,role,plan,credits_balance,is_active,created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("studio_projects").select("id", { count: "exact", head: true }),
    supabase.from("subscriptions").select("id", { count: "exact", head: true }),
    supabase.from("credit_transactions").select("id,amount,kind,created_at,reference").order("created_at", { ascending: false }).limit(12),
    supabase.from("payment_requests").select("id,user_id,requested_plan,amount,requested_credits,utr,status,created_at").order("created_at", { ascending: false }).limit(100),
  ]);

  const users = usersResult.data ?? [];
  const userEmails = new Map(users.map((item) => [item.id, item.email || item.id]));
  const hasSetupError = Boolean(usersResult.error || paymentsResult.error);
  const panelStyle: React.CSSProperties = { background: "#17243b", border: "1px solid #34445e", borderRadius: 16, padding: 20, marginTop: 20 };
  const muted: React.CSSProperties = { color: "#aebbd0" };

  return <main style={{ minHeight: "100vh", background: "#0a1220", color: "#fff", padding: "28px max(16px,calc((100vw - 1200px)/2))" }}>
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <div><Link href="/dashboard" style={{ color: "#f4c45d", textDecoration: "none" }}>← Creator Dashboard</Link><h1 style={{ fontSize: 34, margin: "14px 0 4px" }}>ZARA Admin Panel</h1><p style={muted}>Admin: {user.email}</p></div>
      <span style={{ background: "#14532d", color: "#bbf7d0", borderRadius: 30, padding: "7px 12px", fontWeight: 800 }}>ADMIN ACCESS</span>
    </header>

    <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 12, marginTop: 22 }}>
      {[[ "कुल यूजर", usersResult.count ?? users.length ], [ "प्रोजेक्ट", projectsResult.count ?? "—" ], [ "सब्सक्रिप्शन", subsResult.count ?? "—" ], [ "पेमेंट अनुरोध", paymentsResult.count ?? (paymentsResult.data?.length ?? "—") ]].map(([label, value]) =>
        <article key={String(label)} style={{ ...panelStyle, marginTop: 0 }}><p style={muted}>{label}</p><strong style={{ fontSize: 30 }}>{value}</strong></article>
      )}
    </section>

    {hasSetupError && <section style={{ ...panelStyle, borderColor: "#b45309" }}>
      <h2 style={{ marginTop: 0 }}>डेटाबेस SQL सेटअप बाकी है</h2>
      <p style={muted}>यूजर मैनेजमेंट और पेमेंट समीक्षा चालू करने के लिए GitHub में <code>supabase/admin-panel.sql</code> फाइल का पूरा SQL Supabase → SQL Editor में चलाएँ। SQL सफल होने के बाद पेज Refresh करें।</p>
      <p style={{ color: "#fcd34d" }}>डेटाबेस सेटअप से पहले इस पैनल में अधूरी जानकारी दिखाई दे सकती है।</p>
    </section>}

    <PaymentQrSettings />

    <section style={panelStyle}>
      <h2 style={{ marginTop: 0 }}>यूजर मैनेजमेंट</h2>
      <p style={muted}>अधिकतम 200 हाल के यूजर। प्लान बदलने और क्रेडिट समायोजित करने की हर कार्रवाई लॉग में दर्ज होगी।</p>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760, textAlign: "left" }}>
          <thead><tr><th style={th}>ईमेल / यूजर ID</th><th style={th}>रोल</th><th style={th}>प्लान</th><th style={th}>क्रेडिट</th><th style={th}>Admin नियंत्रण</th></tr></thead>
          <tbody>{users.map((item) => <tr key={item.id}>
            <td style={td}><strong>{item.email || "ईमेल उपलब्ध नहीं"}</strong><div style={{ ...muted, fontSize: 11 }}>{item.id}</div></td>
            <td style={td}>{item.role}</td><td style={td}>{item.plan}</td><td style={td}>{item.credits_balance}</td>
            <td style={td}><UserControls user={{ id: item.id, email: item.email, role: item.role, plan: item.plan, credits_balance: item.credits_balance, is_active: item.is_active }} /></td>
          </tr>)}</tbody>
        </table>
      </div>
      {users.length === 0 && <p style={muted}>कोई यूजर रिकॉर्ड उपलब्ध नहीं है।</p>}
    </section>

    <section style={panelStyle}>
      <h2 style={{ marginTop: 0 }}>UPI पेमेंट जाँच</h2>
      <p style={muted}>UTR को अपने बैंक/UPI ऐप में देखकर ही भुगतान मंजूर करें। केवल स्क्रीनशॉट या यूजर के दावे पर भरोसा न करें।</p>
      {paymentsResult.error ? <p style={{ color: "#fbbf24" }}>पेमेंट टेबल उपलब्ध नहीं है। ऊपर दिया गया SQL सेटअप चलाएँ।</p> : paymentsResult.data?.length ? <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 850, textAlign: "left" }}>
          <thead><tr><th style={th}>यूजर</th><th style={th}>प्लान</th><th style={th}>राशि</th><th style={th}>UTR</th><th style={th}>क्रेडिट</th><th style={th}>स्थिति</th><th style={th}>जाँच</th></tr></thead>
          <tbody>{paymentsResult.data.map((payment) => <tr key={payment.id}>
            <td style={td}>{userEmails.get(payment.user_id) || payment.user_id}</td><td style={td}>{payment.requested_plan}</td><td style={td}>₹{payment.amount}</td><td style={td}>{payment.utr}</td><td style={td}>{payment.requested_credits}</td><td style={td}>{payment.status}</td><td style={td}><PaymentReview payment={payment} /></td>
          </tr>)}</tbody>
        </table>
      </div> : <p style={muted}>अभी कोई पेमेंट अनुरोध नहीं है।</p>}
    </section>

    <section style={panelStyle}>
      <h2 style={{ marginTop: 0 }}>हाल के क्रेडिट रिकॉर्ड</h2>
      {creditsResult.error ? <p style={muted}>क्रेडिट टेबल अभी उपलब्ध नहीं है।</p> : <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
        <thead><tr><th style={th}>प्रकार</th><th style={th}>क्रेडिट</th><th style={th}>कारण / संदर्भ</th><th style={th}>तारीख</th></tr></thead>
        <tbody>{(creditsResult.data ?? []).map((entry) => <tr key={entry.id}><td style={td}>{entry.kind}</td><td style={td}>{entry.amount}</td><td style={td}>{entry.reference || "—"}</td><td style={td}>{new Date(entry.created_at).toLocaleString("hi-IN")}</td></tr>)}</tbody>
      </table></div>}
    </section>
  </main>;
}

const th: React.CSSProperties = { padding: 10, borderBottom: "1px solid #40516d", color: "#f4c45d", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: 10, borderBottom: "1px solid #2c3d58", verticalAlign: "top" };
