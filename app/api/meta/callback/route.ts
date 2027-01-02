import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/utils/supabase/server";
import { createClient } from "@supabase/supabase-js";
import { encryptMetaToken } from "@/lib/meta/token-crypto";

export const runtime = "nodejs";

type MetaPage = {
  id: string;
  name: string;
  access_token: string;
  instagram_business_account?: { id: string; username?: string };
};

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const state = requestUrl.searchParams.get("state");
  const storedState = request.headers.get("cookie")?.split(";").map(v => v.trim()).find(v => v.startsWith("zara_meta_oauth_state="))?.split("=").slice(1).join("=");
  const redirect = new URL("/?meta=connected", requestUrl.origin);
  const fail = (reason: string) => {
    const url = new URL("/?meta=error", requestUrl.origin);
    url.searchParams.set("reason", reason);
    const response = NextResponse.redirect(url);
    response.cookies.delete("zara_meta_oauth_state");
    return response;
  };

  if (!code || !state || !storedState || state !== decodeURIComponent(storedState)) return fail("OAuth state जाँच विफल हुई।");
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  const redirectUri = process.env.META_REDIRECT_URI;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!appId || !appSecret || !redirectUri) return fail("Meta App की environment settings अधूरी हैं।");
  if (!supabaseUrl || !serviceRoleKey) return fail("Supabase server settings अधूरी हैं।");

  try {
    // Verify the signed-in user with their normal session before using the
    // service-role client. The service-role key is only used on this server.
    const sessionClient = await createSupabaseServerClient();
    const { data: { user }, error: userError } = await sessionClient.auth.getUser();
    if (userError || !user) return fail("लॉगिन सत्र समाप्त हो गया। फिर से लॉगिन करके जोड़ें।");

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const tokenUrl = new URL("https://graph.facebook.com/v27.0/oauth/access_token");
    tokenUrl.searchParams.set("client_id", appId);
    tokenUrl.searchParams.set("client_secret", appSecret);
    tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);
    const shortResponse = await fetch(tokenUrl);
    const shortData = await shortResponse.json() as { access_token?: string; error?: { message?: string } };
    if (!shortResponse.ok || !shortData.access_token) throw new Error(shortData.error?.message || "Meta token exchange failed.");

    const longUrl = new URL("https://graph.facebook.com/v27.0/oauth/access_token");
    longUrl.searchParams.set("grant_type", "fb_exchange_token");
    longUrl.searchParams.set("client_id", appId);
    longUrl.searchParams.set("client_secret", appSecret);
    longUrl.searchParams.set("fb_exchange_token", shortData.access_token);
    const longResponse = await fetch(longUrl);
    const longData = await longResponse.json() as { access_token?: string; expires_in?: number; error?: { message?: string } };
    if (!longResponse.ok || !longData.access_token) throw new Error(longData.error?.message || "Long-lived token exchange failed.");

    const pagesUrl = new URL("https://graph.facebook.com/v27.0/me/accounts");
    pagesUrl.searchParams.set("fields", "id,name,access_token,instagram_business_account{id,username}");
    pagesUrl.searchParams.set("access_token", longData.access_token);
    const pagesResponse = await fetch(pagesUrl);
    const pagesData = await pagesResponse.json() as { data?: MetaPage[]; error?: { message?: string } };
    if (!pagesResponse.ok || !pagesData.data?.length) throw new Error(pagesData.error?.message || "कोई प्रबंधित Facebook Page नहीं मिला।");

    for (const page of pagesData.data) {
      const { error } = await admin.from("meta_connected_accounts").upsert({
        user_id: user.id,
        page_id: page.id,
        page_name: page.name,
        instagram_user_id: page.instagram_business_account?.id || null,
        instagram_username: page.instagram_business_account?.username || null,
        encrypted_access_token: encryptMetaToken(page.access_token),
        token_expires_at: new Date(Date.now() + (longData.expires_in || 5184000) * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id,page_id" });
      if (error) throw error;
    }

    const response = NextResponse.redirect(redirect);
    response.cookies.delete("zara_meta_oauth_state");
    return response;
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Meta अकाउंट कनेक्ट नहीं हो पाया।");
  }
}
