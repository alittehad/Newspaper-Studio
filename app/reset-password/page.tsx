"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password,setPassword]=useState(""); const [message,setMessage]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false); const router=useRouter();
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");setMessage("");try{const {error}=await createClient().auth.updateUser({password});if(error)throw error;setMessage("पासवर्ड बदल गया। अब लॉगिन करें।");setTimeout(()=>router.push("/login"),1200);}catch(err){setError(err instanceof Error?err.message:"पासवर्ड नहीं बदला।");}finally{setBusy(false);}}
  return <main style={{minHeight:"100vh",display:"grid",placeItems:"center",background:"#0b1220",color:"#fff",padding:20}}><form onSubmit={submit} style={{maxWidth:420,width:"100%",padding:28,background:"#172238",borderRadius:18}}><h1>नया पासवर्ड बनाएँ</h1><label>नया पासवर्ड<input type="password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} style={{display:"block",width:"100%",padding:12,marginTop:8,marginBottom:16}}/></label>{error&&<p style={{color:"#ff9999"}}>{error}</p>}{message&&<p style={{color:"#9ee6b2"}}>{message}</p>}<button disabled={busy} style={{padding:12,width:"100%"}}>{busy?"सेव हो रहा है…":"पासवर्ड बदलें"}</button></form></main>;
}
