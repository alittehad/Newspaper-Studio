"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function BrandSettings({userId,initialChoice}:{userId:string;initialChoice:string}){
  const [choice,setChoice]=useState(initialChoice||"choice");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function save(){
    setBusy(true);setMessage("");
    const {error}=await createClient().from("profiles").update({branding_choice:choice,updated_at:new Date().toISOString()}).eq("id",userId);
    setMessage(error?"पहले Supabase SQL सेटअप पूरा करें: "+error.message:"ब्रांडिंग पसंद सेव हो गई।");
    setBusy(false);
  }
  return <div style={{marginTop:16}}>
    <label style={{display:"block",marginBottom:8,color:"#d8e1ef"}}>वीडियो पर ब्रांडिंग चुनें</label>
    <select value={choice} onChange={e=>setChoice(e.target.value)} style={{width:"100%",padding:12,borderRadius:9,background:"#0b1424",color:"#fff",border:"1px solid #40516d"}}>
      <option value="choice">हर वीडियो बनाते समय चुनूँगा</option>
      <option value="own">मेरा अपना लोगो</option>
      <option value="zara">ZARA NEWS REEL STUDIO लोगो</option>
    </select>
    <button onClick={save} disabled={busy} style={{marginTop:10,padding:"10px 14px",border:0,borderRadius:9,background:"#e7b340",fontWeight:800,cursor:"pointer"}}>{busy?"सेव हो रहा है…":"पसंद सेव करें"}</button>
    {message&&<p style={{color:"#9ee6b2",fontSize:13}}>{message}</p>}
  </div>;
}
