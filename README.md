# YouTube AI Studio

A YouTube creator workspace built with Next.js 15. The first implementation focuses on secure channel connection, resumable direct video uploads, video metadata, visibility settings and scheduled publishing. The previous Newspaper Studio source remains in Git history and is not deleted.

## Current features

- Responsive Hindi-first YouTube dashboard
- Google OAuth connection for YouTube channel access
- Encrypted, HttpOnly browser session cookie for OAuth tokens
- Channel name, subscriber, view and video-count overview
- Resumable video upload directly from the browser to YouTube
- Title, description, tags and public/unlisted/private visibility
- Scheduled publishing and disconnect control
- Template-based Hindi, Urdu and English script drafts (not AI-generated)
- Browser-side 1280 × 720 PNG thumbnail maker
- Basic browser video trimming with WebM export (browser support and memory limits apply)
- Modular structure for later Facebook and Instagram integrations

## Not implemented yet

Actual AI script generation, AI voice, advanced multi-clip editing/rendering, captions, music mixing, unattended topic research and recurring background auto-publishing are not active. The script tool is a fill-in template, not an AI model. The free auto-video maker renders a five-scene text slideshow in the browser and exports WebM using MediaRecorder; it uses the editable script draft as slide text when present, and includes a browser speech preview that is not embedded in the exported video. It does not generate AI images, AI narration audio files, or factual research. Browser codec support and memory vary by device. The thumbnail maker is a local canvas tool, and the trimmer uses browser MediaRecorder to export WebM. Upload and scheduling require the user to review the result and confirm publishing.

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
   - `NEXT_PUBLIC_APP_URL` (your deployed app origin)
7. Redeploy after setting environment variables.
8. Open the app and choose **Google से YouTube कनेक्ट करें**.

Never commit OAuth client secrets or the token encryption key. The session cookie is HttpOnly and stores encrypted token data. Use HTTPS in production.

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
