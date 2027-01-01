import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import PaymentQrSettings from "./payment-qr-settings";

export default async function AdminPage(){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:profile}=await supabase.from("profiles").select("role").eq("id",user.id).maybeSingle();
  if(profile?.role!=="admin") redirect("/dashboard");
  const [users,projects,subs,credits]=await Promise.all([
    supabase.from("profiles").select("id",{count:"exact",head:true}),
    supabase.from("studio_projects").select("id",{count:"exact",head:true}),
    supabase.from("subscriptions").select("id",{count:"exact",head:true}),
    supabase.from("credit_transactions").select("id,amount,kind,created_at").order("created_at",{ascending:false}).limit(12)
  ]);
  return <main style={{minHeight:"100vh",background:"#0a1220",color:"#fff",padding:30}}><Link href="/dashboard" style={{color:"#f4c45d"}}>← डैशबोर्ड</Link><h1 style={{fontSize:34}}>ZARA Admin Panel</h1><p style={{color:"#aebbd0"}}>यूजर और प्लेटफॉर्म गतिविधि। भुगतान गेटवे सक्रिय होने तक वास्तविक कमाई यहाँ नहीं दिखाई जाएगी।</p><section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:14,marginTop:24}}>{[["यूजर",users.count],["प्रोजेक्ट",projects.count],["सब्सक्रिप्शन",subs.count]].map(([k,v])=><article key={String(k)} style={{padding:20,background:"#17243b",borderRadius:14}}><p style={{color:"#aebbd0"}}>{k}</p><strong style={{fontSize:30}}>{v??"—"}</strong></article>)}</section><PaymentQrSettings /><h2 style={{marginTop:34}}>हाल के क्रेडिट रिकॉर्ड</h2><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}><thead><tr><th style={{padding:10}}>प्रकार</th><th>क्रेडिट</th><th>तारीख</th></tr></thead><tbody>{(credits.data??[]).map((x)=> <tr key={x.id}><td style={{padding:10,borderTop:"1px solid #34445e"}}>{x.kind}</td><td style={{borderTop:"1px solid #34445e"}}>{x.amount}</td><td style={{borderTop:"1px solid #34445e"}}>{new Date(x.created_at).toLocaleString("hi-IN")}</td></tr>)}</tbody></table></div></main>;
}
