import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { freshAccessToken, openTokens, setTokenCookie } from "@/utils/youtube/token";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ connected: false }, { status: 401 });
  const value = request.cookies.get("youtube_session")?.value;
  if (!value) return NextResponse.json({ connected: false });
  try {
    const storedTokens = openTokens(value);
    if (storedTokens.user_id !== user.id) {
      const response = NextResponse.json({ connected: false, error: "यह YouTube कनेक्शन दूसरे अकाउंट का है। कृपया अपना चैनल दोबारा जोड़ें।" }, { status: 403 });
      response.cookies.delete("youtube_session");
      return response;
    }
    const tokens = await freshAccessToken(storedTokens);
    const channelResponse = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true", {
      headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: "no-store",
    });
    const data = await channelResponse.json();
    if (!channelResponse.ok) throw new Error(data.error?.message || "Could not read YouTube channel.");
    const channel = data.items?.[0];
    const response = NextResponse.json({ connected: Boolean(channel), channel: channel ? {
      id: channel.id, title: channel.snippet?.title, description: channel.snippet?.description,
      thumbnail: channel.snippet?.thumbnails?.default?.url, subscribers: channel.statistics?.subscriberCount,
      views: channel.statistics?.viewCount, videos: channel.statistics?.videoCount,
    } : null });
    setTokenCookie(response, tokens);
    return response;
  } catch (error) {
    const response = NextResponse.json({ connected: false, error: error instanceof Error ? error.message : "YouTube connection needs attention." }, { status: 401 });
    response.cookies.delete("youtube_session");
    return response;
  }
}
