# YouTube AI Studio

ZARA NEWS STUDIO is an AI news video creator workspace built with Next.js 15. The first implementation focuses on secure channel connection, resumable direct video uploads, video metadata, visibility settings and scheduled publishing. The previous Newspaper Studio source remains in Git history and is not deleted.

## Current features

- Responsive Hindi-first YouTube dashboard
- Google OAuth connection for YouTube channel access
- Encrypted, HttpOnly browser session cookie for OAuth tokens
- Channel name, subscriber, view and video-count overview
- Resumable video upload directly from the browser to YouTube
- Title, description, tags and public/unlisted/private visibility
- Scheduled publishing and disconnect control
- AI-generated Hindi, Urdu and English news scripts, titles, descriptions, tags and thumbnail text through Groq API (requires user-supplied free-tier API key)
- Browser-side 1280 × 720 PNG thumbnail maker
- Basic browser video trimming with WebM export (browser support and memory limits apply)
- Modular structure for later Facebook and Instagram integrations

## Not implemented yet

AI voice audio embedded in videos, advanced multi-clip editing/rendering, captions, music mixing, verified live-news research and recurring background auto-publishing are not active. AI scripts are generated from the topic and any background facts the user supplies; the model does not independently verify breaking-news facts. The free auto-video maker renders a five-scene text slideshow in the browser and exports WebM using MediaRecorder; it uses the editable script draft as slide text when present, and includes a browser speech preview that is not embedded in the exported video. It does not generate AI images, AI narration audio files, or factual research. Browser codec support and memory vary by device. The thumbnail maker is a local canvas tool, and the trimmer uses browser MediaRecorder to export WebM. Upload and scheduling require the user to review the result and confirm publishing.

## Google / YouTube setup

1. Open Google Cloud Console and select or create a project.
2. Enable **YouTube Data API v3**.
3. Configure the OAuth consent screen. Add your Google account as a test user while the app is in Testing.
4. Create an OAuth Client ID with application type **Web application**.
5. Add this exact redirect URI to Authorized redirect URIs: your deployed app URL + `/api/youtube/callback`.
6. Add these environment variables in Vercel Project Settings → Environment Variables (and locally in `.env.local`):
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `YOUTUBE_REDIRECT_URI` (exactly the URI registered above)
   - `YOUTUBE_TOKEN_ENCRYPTION_KEY` (generate with `openssl rand -base64 32`)
   - `NEXT_PUBLIC_APP_URL` (your deployed app origin)\n   - `GROQ_API_KEY` (optional; create a free-tier key at https://console.groq.com/keys)\n   - `GROQ_MODEL` (optional; defaults to `openai/gpt-oss-20b`)
7. Redeploy after setting environment variables.
8. Open the app and choose **Google से YouTube कनेक्ट करें**.

Never commit OAuth client secrets, the token encryption key, or the Groq API key. Keep `GROQ_API_KEY` server-side in Vercel Environment Variables; never put it in a `NEXT_PUBLIC_` variable. Groq's free tier has request/token limits and may return rate-limit errors. Do not upgrade to a paid plan unless you explicitly choose to. The session cookie is HttpOnly and stores encrypted token data. Use HTTPS in production.

## API quota and Google verification notes

YouTube Data API has quota limits. Upload operations consume quota, and Google OAuth apps using YouTube scopes may need verification before broad public use. While the OAuth consent screen is in Testing, refresh tokens can expire after a limited period; add the account as a test user and plan for production verification before offering the service to other users. A newly created Google Cloud project may also need YouTube API quota access configured.

## Free-tier note

The app is designed to start with free/open-source tools and existing free tiers. Vercel Hobby, Firebase Spark (if used later), Google APIs and future AI/video providers have quotas and restrictions. Unlimited video rendering or unlimited AI generation at ₹0 cannot be guaranteed. This code does not enable billing or paid plans.

## Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. For local OAuth, register `http://localhost:3000/api/youtube/callback` in Google Cloud and set the same value in `YOUTUBE_REDIRECT_URI`.

## Future expansion

Facebook and Instagram agents can be added later without replacing the YouTube dashboard.


## ZARA NEWS STUDIO multi-user foundation

- Public landing page at `/`; email/password sign-up and login at `/login`.
- Supabase SSR session handling protects `/dashboard`, `/studio`, and `/admin`.
- User dashboard at `/dashboard`; admin overview at `/admin`.
- Run `supabase/schema.sql` once in the existing Supabase project's SQL Editor before enabling sign-ups. It creates user profiles, private studio projects, credit ledger, subscription records and row-level security.
- New accounts receive 3 starter credits. A database function consumes one credit per video; it is not yet wired to video rendering.
- Admin setup: after registering your own account, run the commented SQL statement at the bottom of `supabase/schema.sql` with your own email address.
- Payment collection, recurring billing, paid credit top-ups, and final branding selector are not activated yet. They require payment provider credentials and a verified server-side payment webhook. No money is collected by this release.
- Supabase email/password auth is used; configure the Supabase Auth Site URL and Redirect URLs to include the deployed site origin and `/auth/callback`.
