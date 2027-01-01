"use client";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
export default function SignOutButton(){const router=useRouter();return <button onClick={async()=>{await createClient().auth.signOut();router.push("/login");router.refresh();}} style={{padding:"10px 14px",borderRadius:9,border:"1px solid #465673",background:"transparent",color:"#fff",cursor:"pointer"}}>लॉगआउट</button>;}
