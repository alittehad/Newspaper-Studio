import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { NextResponse } from "next/server";

export type YouTubeTokens = {
  user_id: string;
  access_token: string;
  refresh_token?: string;
  expires_at: number;
};

function key() {
  const secret = process.env.YOUTUBE_TOKEN_ENCRYPTION_KEY;
  if (!secret) throw new Error("YOUTUBE_TOKEN_ENCRYPTION_KEY is not configured.");
  return createHash("sha256").update(secret).digest();
}

export function sealTokens(tokens: YouTubeTokens) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function openTokens(value: string): YouTubeTokens {
  const raw = Buffer.from(value, "base64url");
  if (raw.length < 29) throw new Error("Invalid YouTube session.");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const encrypted = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  return JSON.parse(plain) as YouTubeTokens;
}

export function setTokenCookie(response: NextResponse, tokens: YouTubeTokens) {
  response.cookies.set("youtube_session", sealTokens(tokens), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function getRedirectUri() {
  const explicit = process.env.YOUTUBE_REDIRECT_URI;
  if (explicit) return explicit;
  const base = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);
  if (!base) throw new Error("Set NEXT_PUBLIC_APP_URL or YOUTUBE_REDIRECT_URI.");
  return new URL("/api/youtube/callback", base).toString();
}

export async function freshAccessToken(tokens: YouTubeTokens): Promise<YouTubeTokens> {
  if (tokens.expires_at > Date.now() + 60_000) return tokens;
  if (!tokens.refresh_token) throw new Error("YouTube login expired. Please connect your channel again.");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("Google OAuth credentials are not configured.");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: tokens.refresh_token,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.error_description || "Could not refresh YouTube access.");
  return { ...tokens, access_token: data.access_token, expires_at: Date.now() + Number(data.expires_in || 3600) * 1000 };
}
