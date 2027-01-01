import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { decryptMetaToken } from "@/lib/meta/token-crypto";

export const runtime = "nodejs";
export const maxDuration = 60;

type DuePost = {
  id: string; user_id: string; account_id: string; platform: "instagram" | "facebook";
  image_url: string; caption: string; scheduled_at: string;
};

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Server-side Supabase service role settings are missing.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function graphPost(path: string, token: string, fields: Record<string, string>) {
  const body = new URLSearchParams({ ...fields, access_token: token });
  const response = await fetch("https://graph.facebook.com/v27.0/" + path, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body,
  });
  const result = await response.json() as { id?: string; error?: { message?: string } };
  if (!response.ok || result.error || !result.id) throw new Error(result.error?.message || "Meta publish request failed.");
  return result.id;
}

async function publish(post: DuePost, account: { page_id: string; instagram_user_id: string | null; encrypted_access_token: string }) {
  const token = decryptMetaToken(account.encrypted_access_token);
  if (post.platform === "facebook") {
    return graphPost(account.page_id + "/photos", token, {
      url: post.image_url, caption: post.caption,
    });
  }
  if (!account.instagram_user_id) throw new Error("इस Facebook Page से Instagram Professional अकाउंट लिंक नहीं है।");
  const containerId = await graphPost(account.instagram_user_id + "/media", token, {
    image_url: post.image_url, caption: post.caption,
  });
  // Instagram may need a short processing interval before publish.
  await new Promise(resolve => setTimeout(resolve, 5000));
  return graphPost(account.instagram_user_id + "/media_publish", token, { creation_id: containerId });
}

async function runPublisher(request: Request) {
  const secret = process.env.SCHEDULER_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = serviceClient();
    const { data: due, error } = await supabase.from("scheduled_posts")
      .select("id,user_id,account_id,platform,image_url,caption,scheduled_at")
      .eq("status", "pending")
      .lte("scheduled_at", new Date().toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(10);
    if (error) throw error;

    const results: Array<{ id: string; status: string; message?: string }> = [];
    for (const post of (due || []) as DuePost[]) {
      const { data: locked, error: lockError } = await supabase.from("scheduled_posts")
        .update({ status: "publishing", updated_at: new Date().toISOString() })
        .eq("id", post.id).eq("status", "pending").select("id").maybeSingle();
      if (lockError || !locked) continue;

      try {
        const { data: account, error: accountError } = await supabase.from("meta_connected_accounts")
          .select("page_id,instagram_user_id,encrypted_access_token")
          .eq("id", post.account_id).eq("user_id", post.user_id).single();
        if (accountError || !account) throw new Error("Connected Meta account not found.");
        const publishedId = await publish(post, account);
        await supabase.from("scheduled_posts").update({
          status: "published", published_id: publishedId, last_error: null,
          updated_at: new Date().toISOString(),
        }).eq("id", post.id);
        results.push({ id: post.id, status: "published" });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown publishing error";
        await supabase.from("scheduled_posts").update({
          status: "failed", last_error: message.slice(0, 1000),
          updated_at: new Date().toISOString(),
        }).eq("id", post.id);
        results.push({ id: post.id, status: "failed", message });
      }
    }
    return NextResponse.json({ processed: results.length, results });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Publisher failed" }, { status: 500 });
  }
}

export async function GET(request: Request) { return runPublisher(request); }
export async function POST(request: Request) { return runPublisher(request); }
