"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/utils/supabase/client";

type Account = { id: string; page_name: string; page_id: string; instagram_username: string | null; instagram_user_id: string | null; token_expires_at: string | null };

export default function MetaAccounts() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [notice, setNotice] = useState("Meta App credentials सेट होने के बाद Connect बटन काम करेगा।");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("meta") === "connected") setNotice("Meta अकाउंट कनेक्ट हो गया।");
    if (params.get("meta") === "error") setNotice("Meta कनेक्शन में समस्या: " + (params.get("reason") || "कृपया फिर प्रयास करें।"));
    const supabase = createSupabaseBrowserClient();
    supabase.from("meta_connected_accounts")
      .select("id,page_name,page_id,instagram_username,instagram_user_id,token_expires_at")
      .order("page_name")
      .then(({ data, error }) => {
        if (error) setNotice("Meta account table नहीं मिली। पहले Supabase की नई migration लागू करें।");
        else setAccounts((data || []) as Account[]);
      });
  }, []);

  return (
    <div className="meta-connect-panel">
      <div className="social-setup-box"><b>Meta अकाउंट जोड़ें</b><p>Facebook Page के एडमिन से लॉगिन करें। Instagram Professional अकाउंट उसी Page से लिंक होना चाहिए। ऐप आपसे Facebook/Instagram पासवर्ड नहीं माँगेगा।</p><a className="social-primary meta-connect-link" href="/api/meta/connect">Facebook से सुरक्षित कनेक्ट करें ↗</a></div>
      {accounts.length > 0 && <div className="meta-connected-list"><b>कनेक्टेड Pages</b>{accounts.map(account => <div className="social-account-row" key={account.id}><span className="social-account-logo face">f</span><div><b>{account.page_name}</b><small>{account.instagram_username ? "Instagram @" + account.instagram_username : "Instagram Professional अकाउंट लिंक नहीं"}</small></div><span className="social-status">{account.instagram_user_id ? "दोनों उपलब्ध" : "Facebook"}</span></div>)}</div>}
      <p className="social-small-note" role="status">{notice}</p>
    </div>
  );
}
