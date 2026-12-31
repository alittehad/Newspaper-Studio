import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ disconnected: true });
  response.cookies.delete("youtube_session");
  return response;
}
