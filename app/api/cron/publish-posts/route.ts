import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { decryptMetaToken } from "@/lib/meta/token-crypto";

export const runtime = "nodejs";
export const maxDuration = 10;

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

async function waitForInstagramContainer(containerId: string, token: string) {
  // Instagram processes uploaded media asynchronously. Poll briefly instead of
  // assuming that a fixed five-second delay means the media is ready.
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = new URL("https://graph.facebook.com/v27.0/" + containerId);
    url.searchParams.set("fields", "status_code,status");
    url.searchParams.set("access_token", token);
    const response = await fetch(url);
    const result = await response.json() as {
      status_code?: string; status?: string; error?: { message?: string };
    };
    if (!response.ok || result.error) {
      throw new Error(result.error?.message || "Instagram media status check failed.");
    }
    if (result.status_code === "FINISHED") return;
    if (result.status_code === "ERROR" || result.status_code === "EXPIRED") {
      throw new Error(result.status || "Instagram media processing failed.");
    }
    if (result.status_code !== "IN_PROGRESS" && result.status_code !== "PUBLISHED") {
      throw new Error("Instagram returned an unknown media status.");
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error("Instagram media is still processing. Please retry this post.");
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
  await waitForInstagramContainer(containerId, token);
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
      .limit(1);
    if (error) throw error;

    const results: Array<{ id: string; status: string; message?: string }> = [];
    for (const post of (due || []) as DuePost[]) {
      const { data: locked, error: lockError } = await supabase.from("scheduled_posts")
        .update({ status: "publishing", updated_at: new Date().toISOString() })
        .eq("id", post.id).eq("status", "pending").select("id").maybeSingle();
      if (lockError) throw lockError;
      if (!locked) continue;

      try {
        const { data: account, error: accountError } = await supabase.from("meta_connected_accounts")
          .select("page_id,instagram_user_id,encrypted_access_token")
          .eq("id", post.account_id).eq("user_id", post.user_id).single();
        if (accountError || !account) throw new Error("Connected Meta account not found.");
        const publishedId = await publish(post, account);
        const { error: updateError } = await supabase.from("scheduled_posts").update({
          status: "published", published_id: publishedId, last_error: null,
          updated_at: new Date().toISOString(),
        }).eq("id", post.id);
        if (updateError) throw updateError;
        results.push({ id: post.id, status: "published" });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown publishing error";
        const { error: updateError } = await supabase.from("scheduled_posts").update({
          status: "failed", last_error: message.slice(0, 1000),
          updated_at: new Date().toISOString(),
        }).eq("id", post.id);
        if (updateError) throw updateError;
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
