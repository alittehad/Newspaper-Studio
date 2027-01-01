import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "./signout-button";
import BrandSettings from "./brand-settings";
import PaymentRequest from "./payment-request";

export default async function DashboardPage(){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:profile}=await supabase.from("profiles").select("plan,credits_balance,branding_choice,role").eq("id",user.id).maybeSingle();
  const {data:announcementSetting}=await supabase.from("site_settings").select("value").eq("key","announcement").maybeSingle();
  const announcement=typeof announcementSetting?.value==="string"?announcementSetting.value:"";
  return <main style={{minHeight:"100vh",background:"#0a1220",color:"#fff",padding:"32px max(20px,calc((100vw - 1100px)/2))"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><Link href="/" style={{color:"#f2c15b",textDecoration:"none",fontWeight:800}}>ZARA NEWS REEL STUDIO</Link><p style={{color:"#9eabc0"}}>आपका क्रिएटर डैशबोर्ड</p></div><div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>{profile?.role === "admin" && <Link href="/admin" style={{padding:"10px 14px",borderRadius:9,background:"#f4c45d",color:"#172033",fontWeight:800,textDecoration:"none"}}>Admin Panel →</Link>}<SignOutButton/></div></header>
    {announcement.trim() && <aside style={{marginTop:24,padding:16,borderRadius:12,background:"#3a2d14",border:"1px solid #80612b",color:"#ffe3a3"}}><strong>Admin सूचना:</strong> {announcement}</aside>}
    <h1 style={{fontSize:34,marginTop:42}}>नमस्ते{user.user_metadata?.full_name?" "+user.user_metadata.full_name:""}!</h1>
    <p style={{color:"#aebbd0"}}>लॉगिन ईमेल: {user.email}</p>
    <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16,marginTop:28}}>
      <article style={card}><h2>अखबार बनाने का स्टूडियो</h2><p style={muted}>असली अखबार जैसा पेज बनाएँ, कॉलम और फोटो लगाएँ, अलग आकार चुनें और PDF निकालें।</p><Link href="/newspaper-editor" style={cta}>अखबार एडिटर खोलें →</Link></article>\n      <article style={card}><h2>मेरा न्यूज़ स्टूडियो</h2><p style={muted}>न्यूज़ स्क्रिप्ट, कैमरा, वीडियो और YouTube टूल।</p><Link href="/studio" style={cta}>स्टूडियो खोलें →</Link></article>
      {profile?.role === "admin" && <article style={card}><h2>LIVE NEWS VIRTUAL STUDIO</h2><p style={muted}>केवल Admin के लिए: कैमरा, वर्चुअल बैकग्राउंड, न्यूज़ ग्राफिक्स और रिकॉर्डिंग।</p><Link href="/live-studio" style={cta}>लाइव स्टूडियो खोलें →</Link></article>}
      <article style={card}><h2>मेरा प्लान</h2><p style={muted}>आपका प्लान: {profile?.plan??"free"} · उपलब्ध वीडियो क्रेडिट: {profile?.credits_balance??"SQL सेटअप बाकी"}</p><span style={tag}>{(profile?.plan??"free").toUpperCase()}</span></article>
      <article style={card}><h2>वीडियो ब्रांडिंग</h2><p style={muted}>अपने लोगो, ZARA लोगो या हर वीडियो पर अलग चयन की सेटिंग सेव करें।</p><BrandSettings userId={user.id} initialChoice={profile?.branding_choice??"choice"}/></article>
    </section>
    <section style={{ marginTop: 18 }}><PaymentRequest /></section>
    <p style={{color:"#71819a",marginTop:36,fontSize:13}}>आपके प्रोजेक्ट और बिलिंग रिकॉर्ड को अलग-अलग यूजर ID से सुरक्षित रखने के लिए डेटाबेस सुरक्षा नियम लागू करना आवश्यक है।</p>
  </main>;
}
const card:React.CSSProperties={background:"#15223a",border:"1px solid #2b3d5c",borderRadius:16,padding:22};
const muted:React.CSSProperties={color:"#aebbd0",lineHeight:1.6,minHeight:54};
const cta:React.CSSProperties={display:"inline-block",marginTop:10,padding:"11px 14px",borderRadius:9,background:"#e5ae3e",color:"#172033",fontWeight:800,textDecoration:"none"};
const tag:React.CSSProperties={display:"inline-block",padding:"6px 10px",borderRadius:30,background:"#253754",color:"#f5c65e",fontSize:12,fontWeight:800};
