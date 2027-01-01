import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/utils/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "पहले लॉगिन करें।" }, { status: 401 });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        error: "Gemini AI अभी सेटअप नहीं है। Google AI Studio से Free Tier API key बनाकर Vercel में GEMINI_API_KEY नाम से जोड़ें।"
      }, { status: 503 });
    }

    const form = await request.formData();
    const poster = form.get("poster");
    const business = String(form.get("business") || "").slice(0, 160);
    const context = String(form.get("context") || "").slice(0, 5000);
    if (!(poster instanceof File)) {
      return NextResponse.json({ error: "पोस्टर इमेज अपलोड करें।" }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(poster.type)) {
      return NextResponse.json({ error: "केवल JPG, PNG या WEBP पोस्टर स्वीकार हैं।" }, { status: 400 });
    }
    if (poster.size === 0 || poster.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "पोस्टर खाली है या 5 MB से बड़ा है।" }, { status: 400 });
    }

    const bytes = Buffer.from(await poster.arrayBuffer());
    const imageBase64 = bytes.toString("base64");
    const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    const prompt = `आप ZARA AI STUDIO के सोशल मीडिया कॉपीराइटर हैं। दिए गए पोस्टर को ध्यान से देखकर हिंदी में पोस्ट तैयार करें।
पेज/संस्था का नाम: ${business || "नहीं दिया गया"}
यूज़र का अतिरिक्त संदर्भ: ${context || "नहीं दिया गया"}

नियम:
- पोस्टर में जो तथ्य, तारीख, समय, स्थान, नाम और संपर्क साफ दिखाई दें, केवल वही लिखें।
- पोस्टर में न होने वाली जानकारी, दावा, फोन नंबर या तारीख बिल्कुल न गढ़ें।
- अस्पष्ट टेक्स्ट को अनुमान से भरने के बजाय छोड़ दें।
- भाषा साफ, आकर्षक, सम्मानजनक और स्थानीय दर्शकों के अनुकूल रखें।
- शीर्षक छोटा रखें; विवरण में पोस्टर की मुख्य जानकारी स्वाभाविक ढंग से समझाएँ।
- 5 से 10 प्रासंगिक hashtags दें; Hindi और English दोनों चलेंगे।
- केवल वैध JSON लौटाएँ, Markdown code fence या अतिरिक्त टिप्पणी नहीं।
JSON का आकार:
{"extractedText":"पोस्टर पर दिखने वाले मुख्य शब्द/तथ्य","title":"छोटा शीर्षक","caption":"सोशल मीडिया विवरण","hashtags":"#tag1 #tag2"} `;

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [
          { text: prompt },
          { inline_data: { mime_type: poster.type, data: imageBase64 } }
        ] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 1200,
          responseMimeType: "application/json"
        }
      }),
      signal: AbortSignal.timeout(25000)
    });

    if (!response.ok) {
      const providerError = await response.json().catch(() => ({}));
      const status = response.status;
      if (status === 429) {
        return NextResponse.json({ error: "Gemini की मुफ्त उपयोग सीमा अभी पूरी हो गई है। सीमा रीसेट होने पर फिर कोशिश करें; कोई भुगतान नहीं किया जाएगा।" }, { status: 429 });
      }
      if (status === 401 || status === 403) {
        return NextResponse.json({ error: "Gemini API key गलत है या इस मॉडल की अनुमति उपलब्ध नहीं है। Vercel में GEMINI_API_KEY जाँचें।" }, { status: 502 });
      }
      console.error("Gemini poster generation failed", status, providerError?.error?.status || "provider_error");
      return NextResponse.json({ error: "Gemini AI से जवाब नहीं मिला। API key, मॉडल की उपलब्धता और Free Tier quota जाँचें।" }, { status: 502 });
    }

    const payload = await response.json();
    const text = payload?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("").trim();
    if (!text) return NextResponse.json({ error: "AI ने खाली जवाब दिया। दूसरा पोस्टर आज़माएँ।" }, { status: 502 });

    let draft: { extractedText?: string; title?: string; caption?: string; hashtags?: string };
    try {
      draft = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: "AI का जवाब सही JSON में नहीं आया। फिर से कोशिश करें।" }, { status: 502 });
    }

    return NextResponse.json({
      extractedText: String(draft.extractedText || "").slice(0, 5000),
      title: String(draft.title || "").slice(0, 180),
      caption: String(draft.caption || "").slice(0, 3000),
      hashtags: String(draft.hashtags || "").slice(0, 1000)
    });
  } catch (error) {
    console.error("Poster AI route error", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "पोस्टर AI सेवा से संपर्क नहीं हो पाया। थोड़ी देर बाद फिर कोशिश करें।" }, { status: 500 });
  }
}
