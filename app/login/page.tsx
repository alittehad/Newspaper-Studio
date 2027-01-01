"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://newspaper-studio.vercel.app";

export default function LoginPage() {
  const router = useRouter();
  const [nextPath, setNextPath] = useState("/dashboard");
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { const q = new URLSearchParams(window.location.search); const requestedNext = q.get("next") || ""; setNextPath(requestedNext.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\") ? requestedNext : "/dashboard"); if (q.get("error")) setMessage("ईमेल पुष्टि पूरी नहीं हुई। लिंक दोबारा खोलें या फिर प्रयास करें।"); }, []);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const supabase = createClient();
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email, password, options: { data: { full_name: name }, emailRedirectTo: SITE_URL + "/auth/callback" },
        });
        if (authError) throw authError;
        if (data.session) router.push("/dashboard");
        else setMessage("आपका अकाउंट बनाया गया है। ईमेल में आए पुष्टि लिंक पर क्लिक करें, फिर लॉगिन करें।");
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: SITE_URL + "/auth/callback?next=/reset-password" });
        if (authError) throw authError;
        setMessage("पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        router.push(nextPath);
        router.refresh();
      }
    } catch (err) { setError(err instanceof Error ? err.message : "लॉगिन नहीं हो पाया।"); }
    finally { setBusy(false); }
  }

  return <main style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:20,background:"radial-gradient(circle at top,#243b66,#080d18 65%)",color:"#fff"}}>
    <section style={{width:"100%",maxWidth:460,background:"#111b2e",border:"1px solid #2d3d58",borderRadius:22,padding:28,boxShadow:"0 24px 80px #0008"}}>
      <Link href="/" style={{color:"#f6c453",textDecoration:"none",fontWeight:800}}>ZARA NEWS REEL STUDIO</Link>
      <h1 style={{fontSize:30,margin:"22px 0 8px"}}>{mode==="signup"?"नया अकाउंट बनाएँ":mode==="reset"?"पासवर्ड रीसेट करें":"लॉगिन करें"}</h1>
      <p style={{color:"#aebbd0",marginBottom:22}}>अपना न्यूज़ स्टूडियो और प्रोजेक्ट सुरक्षित रखें।</p>
      <form onSubmit={submit} style={{display:"grid",gap:14}}>
        {mode==="signup"&&<label>आपका नाम<input required value={name} onChange={e=>setName(e.target.value)} style={fieldStyle} placeholder="पूरा नाम"/></label>}
        <label>ईमेल<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} style={fieldStyle} placeholder="name@example.com"/></label>
        {mode!=="reset"&&<label>पासवर्ड<input required minLength={8} type="password" value={password} onChange={e=>setPassword(e.target.value)} style={fieldStyle} placeholder="कम-से-कम 8 अक्षर"/></label>}
        {error&&<p style={{color:"#ff8b8b"}}>{error}</p>}
        {message&&<p style={{color:"#9ee6b2"}}>{message}</p>}
        <button disabled={busy} style={buttonStyle}>{busy?"कृपया प्रतीक्षा करें…":mode==="signup"?"अकाउंट बनाएँ":mode==="reset"?"रीसेट लिंक भेजें":"लॉगिन करें"}</button>
      </form>
      <div style={{display:"flex",justifyContent:"space-between",flexWrap:"wrap",gap:10,marginTop:20,fontSize:14}}>
        <button onClick={()=>{setMode(mode==="signup"?"login":"signup");setMessage("");setError("");}} style={linkButton}>{mode==="signup"?"पहले से अकाउंट है? लॉगिन":"नया अकाउंट बनाएँ"}</button>
        <button onClick={()=>{setMode(mode==="reset"?"login":"reset");setMessage("");setError("");}} style={linkButton}>{mode==="reset"?"लॉगिन पर वापस":"पासवर्ड भूल गए?"}</button>
      </div>
      <p style={{color:"#8090a9",fontSize:12,marginTop:24}}>ईमेल/पासवर्ड लॉगिन • यूजर डेटा अलग-अलग सुरक्षित रखने के लिए Supabase RLS</p>
    </section>
  </main>;
}

const fieldStyle: React.CSSProperties = {display:"block",width:"100%",marginTop:7,padding:"13px 14px",borderRadius:10,border:"1px solid #40516d",background:"#0b1424",color:"#fff",boxSizing:"border-box"};
const buttonStyle: React.CSSProperties = {padding:14,border:0,borderRadius:10,background:"#e7ad38",color:"#1b2433",fontWeight:800,cursor:"pointer"};
const linkButton: React.CSSProperties = {border:0,background:"none",color:"#f4c45d",cursor:"pointer",padding:0};
