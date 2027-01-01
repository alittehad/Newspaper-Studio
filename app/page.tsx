import Link from "next/link";

export default function Home(){
  return <main style={{minHeight:"100vh",background:"radial-gradient(circle at 50% 0,#263d69,#080d18 65%)",color:"#fff",padding:"28px max(20px,calc((100vw - 1120px)/2))"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,flexWrap:"wrap"}}><strong style={{color:"#f4c45d",letterSpacing:1}}>ZARA NEWS STUDIO</strong><Link href="/login" style={{padding:"11px 18px",background:"#e7b340",color:"#1a2435",borderRadius:10,textDecoration:"none",fontWeight:800}}>लॉगिन / साइन अप</Link></header>
    <section style={{maxWidth:850,margin:"100px auto 70px",textAlign:"center"}}><span style={{color:"#f4c45d",fontWeight:800}}>CREATOR PLATFORM</span><h1 style={{fontSize:"clamp(38px,7vw,68px)",lineHeight:1.08,margin:"18px 0"}}>AI न्यूज़ वीडियो — एक ही स्टूडियो में</h1><p style={{fontSize:19,lineHeight:1.7,color:"#c0ccdf"}}>AI की मदद से न्यूज़ स्क्रिप्ट तैयार करें, वीडियो बनाएँ, आवाज़ रिकॉर्ड करें और अपने न्यूज़ वीडियो को YouTube पर अपलोड करें।</p><Link href="/login" style={{display:"inline-block",marginTop:25,padding:"15px 24px",borderRadius:11,background:"#e7b340",color:"#192335",fontWeight:900,textDecoration:"none"}}>मुफ्त अकाउंट बनाएँ →</Link></section>
    <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16}}>{[["AI न्यूज़ स्क्रिप्ट","विषय देकर हिंदी और दूसरी भाषाओं में न्यूज़ स्क्रिप्ट तैयार करें।"],["न्यूज़ वीडियो","स्क्रिप्ट, आवाज़ और न्यूज़ स्लाइड से वीडियो बनाएँ।"],["YouTube टूल","अपने चैनल से जुड़ें और वीडियो अपलोड करें।"]].map(([title,desc])=><article key={title} style={{padding:22,background:"#14213a",border:"1px solid #30415f",borderRadius:16}}><h2>{title}</h2><p style={{color:"#b7c4d8",lineHeight:1.6}}>{desc}</p></article>)}</section>
    <p style={{textAlign:"center",color:"#75849d",fontSize:13,marginTop:55}}>Free शुरुआत • उपयोग/स्टोरेज की सीमाएँ लागू • भुगतान सुविधाएँ चरणबद्ध तरीके से जोड़ी जाएँगी</p>
  </main>;
}
