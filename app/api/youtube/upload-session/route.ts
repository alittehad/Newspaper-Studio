import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { freshAccessToken, openTokens, setTokenCookie } from "@/utils/youtube/token";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "YouTube पर अपलोड करने के लिए पहले लॉगिन करें।" }, { status: 401 });
  const value = request.cookies.get("youtube_session")?.value;
  if (!value) return NextResponse.json({ error: "पहले YouTube चैनल कनेक्ट करें।" }, { status: 401 });
  try {
    const body = await request.json() as {
      title?: string; description?: string; tags?: string[]; privacyStatus?: "public" | "private" | "unlisted";
      publishAt?: string; mimeType?: string; fileSize?: number;
    };
    const title = body.title?.trim();
    if (!title || title.length > 100) return NextResponse.json({ error: "वीडियो का शीर्षक 1 से 100 अक्षरों का होना चाहिए।" }, { status: 400 });
    const allowedMimeTypes = new Set(["video/mp4", "video/webm", "video/quicktime", "video/mpeg", "video/3gpp", "video/x-msvideo"]);
    if (!body.mimeType || !allowedMimeTypes.has(body.mimeType) || !Number.isSafeInteger(body.fileSize) || !body.fileSize || body.fileSize <= 0) {
      return NextResponse.json({ error: "मान्य MP4, WebM, MOV, MPEG, 3GP या AVI वीडियो फाइल चुनें।" }, { status: 400 });
    }
    if (body.fileSize > 256 * 1024 * 1024 * 1024) return NextResponse.json({ error: "वीडियो YouTube की अधिकतम 256 GB सीमा से बड़ा है।" }, { status: 400 });
    if (body.privacyStatus && !["public", "private", "unlisted"].includes(body.privacyStatus)) {
      return NextResponse.json({ error: "वीडियो की privacy setting मान्य नहीं है।" }, { status: 400 });
    }
    if (body.description !== undefined && typeof body.description !== "string") {
      return NextResponse.json({ error: "वीडियो विवरण सही नहीं है।" }, { status: 400 });
    }
    const cleanTags = Array.isArray(body.tags)
      ? body.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean).slice(0, 50)
      : [];
    const tagList: string[] = [];
    let tagLength = 0;
    for (const tag of cleanTags) {
      const safeTag = tag.slice(0, 100);
      if (tagLength + safeTag.length > 500) break;
      tagList.push(safeTag);
      tagLength += safeTag.length;
    }
    const privacyStatus = body.publishAt ? "private" : (body.privacyStatus || "public");
    const status: Record<string, unknown> = { privacyStatus };
    if (body.publishAt) {
      const publishDate = new Date(body.publishAt);
      if (!Number.isFinite(publishDate.getTime()) || publishDate.getTime() < Date.now() + 2 * 60_000) {
        return NextResponse.json({ error: "शेड्यूल समय भविष्य का होना चाहिए (कम-से-कम 2 मिनट बाद)।" }, { status: 400 });
      }
      status.publishAt = publishDate.toISOString();
    }
    const storedTokens = openTokens(value);
    if (storedTokens.user_id !== user.id) {
      const response = NextResponse.json({ error: "यह YouTube कनेक्शन दूसरे अकाउंट का है। कृपया अपना चैनल दोबारा जोड़ें।" }, { status: 403 });
      response.cookies.delete("youtube_session");
      return response;
    }
    const tokens = await freshAccessToken(storedTokens);
    const metadata = {
      snippet: { title, description: (body.description || "").slice(0, 5000), tags: tagList, categoryId: "25" },
      status,
    };
    const uploadResponse = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.access_token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": body.mimeType,
        "X-Upload-Content-Length": String(body.fileSize),
      },
      body: JSON.stringify(metadata),
      cache: "no-store",
    });
    if (!uploadResponse.ok) {
      const error = await uploadResponse.json().catch(() => ({}));
      return NextResponse.json({ error: error.error?.message || "YouTube upload session could not be created." }, { status: uploadResponse.status });
    }
    const uploadUrl = uploadResponse.headers.get("location");
    if (!uploadUrl) return NextResponse.json({ error: "YouTube ने upload URL नहीं दिया।" }, { status: 502 });
    const response = NextResponse.json({ uploadUrl });
    setTokenCookie(response, tokens);
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "अपलोड शुरू नहीं हो पाया।" }, { status: 500 });
  }
}
