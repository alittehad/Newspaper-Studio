import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "पहले लॉगिन करें।" }, { status: 401 });
  const response = NextResponse.json({ disconnected: true });
  response.cookies.delete("youtube_session");
  return response;
}
