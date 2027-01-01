export default function MaintenancePage() {
  return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#0a1220", color: "#fff" }}>
    <section style={{ maxWidth: 560, textAlign: "center", background: "#17243b", border: "1px solid #34445e", borderRadius: 18, padding: 32 }}>
      <div style={{ fontSize: 42 }}>🛠️</div>
      <h1 style={{ fontSize: 30 }}>वेबसाइट पर रखरखाव जारी है</h1>
      <p style={{ color: "#aebbd0", lineHeight: 1.8 }}>हम वेबसाइट को बेहतर बना रहे हैं। कृपया कुछ समय बाद दोबारा आएँ। Admin लॉगिन करके वेबसाइट का रखरखाव मोड बंद कर सकता है।</p>
      <a href="/login" style={{ display: "inline-block", marginTop: 12, background: "#f4c45d", color: "#172033", padding: "10px 18px", borderRadius: 9, fontWeight: 800, textDecoration: "none" }}>Admin लॉगिन</a>
    </section>
  </main>;
}
