import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

type RequestBody = {
  topic?: string;
  language?: string;
  tone?: string;
  context?: string;
};

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "AI स्क्रिप्ट बनाने के लिए पहले लॉगिन करें।" }, { status: 401 });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI अभी कनेक्ट नहीं है। Vercel में GROQ_API_KEY जोड़ें और फिर redeploy करें।" },
      { status: 503 },
    );
  }

  let body: RequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "अनुरोध सही नहीं है।" }, { status: 400 });
  }

  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 500) : "";
  const context = typeof body.context === "string" ? body.context.trim().slice(0, 5000) : "";
  const language = ["Hindi", "Urdu", "English"].includes(body.language || "") ? body.language! : "Hindi";
  const tone = ["समाचार", "व्याख्यात्मक", "दोस्ताना"].includes(body.tone || "") ? body.tone! : "समाचार";

  if (topic.length < 3) {
    return NextResponse.json({ error: "वीडियो का विषय कम-से-कम 3 अक्षरों में लिखें।" }, { status: 400 });
  }

  const systemPrompt = `You are a careful newsroom scriptwriter. Return ONLY valid JSON with these keys:
script (string), title (string, max 100 characters), description (string), tags (array of 5-10 short strings), thumbnailHeadline (string, max 55 characters), thumbnailSubline (string, max 55 characters).
Write in ${language}. Style: ${tone}. Make a clear, engaging 60-90 second presenter script with opening, main story, context, public impact and closing. Use natural spoken language and short paragraphs.
CRITICAL FACT RULES: Do not invent dates, names, statistics, quotes, locations, official statements or breaking-news facts. If supplied context does not establish a fact, use cautious wording or mark it as needing verification. Do not present the topic itself as verified evidence. Add a short verification reminder in the script when relevant. Do not claim you researched the internet. Keep the output suitable for a responsible local news channel.`;

  const userPrompt = `Topic: ${topic}\n\nUser-provided background / facts (may be empty):\n${context || "No additional facts supplied. Keep claims general and clearly indicate what must be verified before publishing."}`;

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        temperature: 0.55,
        max_completion_tokens: 2200,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });

    const data = await response.json();
    if (!response.ok) {
      const providerMessage = data?.error?.message;
      if (response.status === 429) {
        return NextResponse.json({ error: "AI की मुफ्त सीमा अभी पूरी हो गई है। कुछ देर बाद फिर कोशिश करें।" }, { status: 429 });
      }
      console.error("Groq API error:", response.status, providerMessage || "Unknown provider error");
      return NextResponse.json({ error: "AI सेवा से जवाब नहीं मिला। API key और मॉडल सेटिंग जाँचें।" }, { status: 502 });
    }

    const raw = data?.choices?.[0]?.message?.content;
    if (typeof raw !== "string") throw new Error("AI response was empty");
    const result = JSON.parse(raw);
    if (typeof result.script !== "string" || !result.script.trim()) throw new Error("AI script missing");

    return NextResponse.json({
      script: result.script.slice(0, 12000),
      title: typeof result.title === "string" ? result.title.slice(0, 100) : topic.slice(0, 100),
      description: typeof result.description === "string" ? result.description.slice(0, 5000) : "",
      tags: Array.isArray(result.tags) ? result.tags.filter((tag: unknown): tag is string => typeof tag === "string").slice(0, 10) : [],
      thumbnailHeadline: typeof result.thumbnailHeadline === "string" ? result.thumbnailHeadline.slice(0, 55) : topic.slice(0, 55),
      thumbnailSubline: typeof result.thumbnailSubline === "string" ? result.thumbnailSubline.slice(0, 55) : "पूरी खबर देखें",
    });
  } catch (error) {
    console.error("AI script generation failed:", error);
    return NextResponse.json({ error: "AI से स्क्रिप्ट बनाते समय समस्या आई। थोड़ी देर बाद फिर कोशिश करें।" }, { status: 502 });
  }
}
