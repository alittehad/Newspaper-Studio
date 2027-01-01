import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getRedirectUri, setTokenCookie } from "@/utils/youtube/token";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login?error=youtube_session", request.url));
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const savedState = request.cookies.get("youtube_oauth_state")?.value;
  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(new URL("/studio?youtube_error=oauth_state", request.url));
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return NextResponse.redirect(new URL("/studio?youtube_error=oauth_config", request.url));
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: getRedirectUri(), grant_type: "authorization_code" }),
      cache: "no-store",
    });
    const data = await tokenResponse.json();
    if (!tokenResponse.ok || !data.access_token) throw new Error(data.error_description || "Google token exchange failed.");
    const tokens = {
      user_id: user.id,
      access_token: data.access_token as string,
      refresh_token: data.refresh_token as string | undefined,
      expires_at: Date.now() + Number(data.expires_in || 3600) * 1000,
    };
    const response = NextResponse.redirect(new URL("/studio?youtube_connected=1", request.url));
    setTokenCookie(response, tokens);
    response.cookies.delete("youtube_oauth_state");
    return response;
  } catch {
    return NextResponse.redirect(new URL("/studio?youtube_error=oauth_failed", request.url));
  }
}
