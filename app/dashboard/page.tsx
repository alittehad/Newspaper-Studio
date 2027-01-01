import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "./signout-button";

export default async function DashboardPage(){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  return <main style={{minHeight:"100vh",background:"#0a1220",color:"#fff",padding:"32px max(20px,calc((100vw - 1100px)/2))"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}><div><Link href="/" style={{color:"#f2c15b",textDecoration:"none",fontWeight:800}}>ZARA NEWS REEL STUDIO</Link><p style={{color:"#9eabc0"}}>आपका क्रिएटर डैशबोर्ड</p></div><SignOutButton/></header>
    <h1 style={{fontSize:34,marginTop:42}}>नमस्ते{user.user_metadata?.full_name?" "+user.user_metadata.full_name:""}!</h1>
    <p style={{color:"#aebbd0"}}>लॉगिन ईमेल: {user.email}</p>
    <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16,marginTop:28}}>
      <article style={card}><h2>मेरा न्यूज़ स्टूडियो</h2><p style={muted}>न्यूज़ स्क्रिप्ट, कैमरा, वीडियो और YouTube टूल।</p><Link href="/studio" style={cta}>स्टूडियो खोलें →</Link></article>
      <article style={card}><h2>मेरा प्लान</h2><p style={muted}>शुरुआत में Free अकाउंट। भुगतान और क्रेडिट सुविधा भुगतान गेटवे जोड़ने के बाद सक्रिय होगी।</p><span style={tag}>FREE</span></article>
      <article style={card}><h2>वीडियो ब्रांडिंग</h2><p style={muted}>अपने लोगो या ZARA NEWS REEL STUDIO ब्रांडिंग का विकल्प अगले स्टूडियो अपडेट में जोड़ा जाएगा।</p><span style={tag}>आपकी पसंद</span></article>
    </section>
    <p style={{color:"#71819a",marginTop:36,fontSize:13}}>आपके प्रोजेक्ट और बिलिंग रिकॉर्ड को अलग-अलग यूजर ID से सुरक्षित रखने के लिए डेटाबेस सुरक्षा नियम लागू करना आवश्यक है।</p>
  </main>;
}
const card:React.CSSProperties={background:"#15223a",border:"1px solid #2b3d5c",borderRadius:16,padding:22};
const muted:React.CSSProperties={color:"#aebbd0",lineHeight:1.6,minHeight:54};
const cta:React.CSSProperties={display:"inline-block",marginTop:10,padding:"11px 14px",borderRadius:9,background:"#e5ae3e",color:"#172033",fontWeight:800,textDecoration:"none"};
const tag:React.CSSProperties={display:"inline-block",padding:"6px 10px",borderRadius:30,background:"#253754",color:"#f5c65e",fontSize:12,fontWeight:800};
