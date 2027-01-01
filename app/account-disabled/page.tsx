import Link from "next/link";

export default function AccountDisabledPage() {
  return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#0a1220", color: "#fff" }}>
    <section style={{ maxWidth: 520, textAlign: "center", background: "#17243b", border: "1px solid #34445e", borderRadius: 18, padding: 30 }}>
      <h1 style={{ fontSize: 28 }}>अकाउंट अस्थायी रूप से निष्क्रिय है</h1>
      <p style={{ color: "#aebbd0", lineHeight: 1.7 }}>इस अकाउंट की वेबसाइट एक्सेस Admin ने बंद की है। दोबारा एक्सेस पाने के लिए वेबसाइट Admin से संपर्क करें।</p>
      <Link href="/login" style={{ display: "inline-block", marginTop: 12, background: "#f4c45d", color: "#172033", padding: "10px 18px", borderRadius: 9, fontWeight: 800, textDecoration: "none" }}>लॉगिन पेज</Link>
    </section>
  </main>;
}
