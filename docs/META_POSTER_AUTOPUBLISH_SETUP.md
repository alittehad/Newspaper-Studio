# ZARA AI STUDIO: Meta poster auto-publishing setup (free-tier-first)

## Important limits
- The app code does not make Meta approval automatic. A Meta Developer app, Facebook Page admin access, Instagram Professional account linked to that Page, OAuth permissions and any required App Review are controlled by Meta.
- The scheduler uses a public-repository GitHub Actions cron (every 5 minutes) to call the Vercel endpoint. GitHub may delay scheduled runs; it is not an exact-time guarantee.
- Vercel and Supabase free tiers have quotas. This design must stay within those quotas; never upgrade or enable billing without the owner's explicit approval.
- Poster drafting can use the Gemini Developer API through Google AI Studio's Free Tier. It reads the poster image directly and generates the extracted text, title, caption and hashtags. Free-tier model access and rate limits vary and can change; when the quota is exhausted the app stops and does not fall back to paid usage. The unpaid service may use prompts and outputs to improve Google products, so do not upload confidential or sensitive material. Review all names, dates, places and claims before scheduling. No paid API or billing account is required for the free tier.

## 1. Apply Supabase SQL
Run `supabase/migrations/20270102020000_meta_poster_scheduler.sql` in the Supabase SQL Editor. Do not skip the earlier project migrations.

## 2. Create a Meta Developer app
Create an app at https://developers.facebook.com/apps/ and add the Facebook Login product. Configure the valid OAuth redirect URI exactly as:
`https://YOUR-VERCEL-DOMAIN/api/meta/callback`

For a production rollout, configure the app's privacy policy, data deletion instructions, allowed domains and permissions as required by Meta. Request/review the permissions needed for Page publishing and Instagram content publishing. Start in Development mode with app-role test accounts only.

## 3. Add Vercel environment variables (Production, Preview only as needed)
- `META_APP_ID`: Meta app ID.
- `META_APP_SECRET`: Meta app secret (server only; never prefix with NEXT_PUBLIC_).
- `META_REDIRECT_URI`: exact callback URL above.
- `META_TOKEN_ENCRYPTION_KEY`: 64 hexadecimal characters (32 random bytes); generate locally with `openssl rand -hex 32`.
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase service-role key; server-only, never expose in browser.
- `SCHEDULER_SECRET`: a long random secret; server-only.
- `NEXT_PUBLIC_SITE_URL`: production origin, e.g. `https://YOUR-VERCEL-DOMAIN`.

Redeploy after adding environment variables. Do not paste secrets into chat, source files, or public GitHub commits.

## 4. Add GitHub Actions repository secrets
In GitHub > Settings > Secrets and variables > Actions > New repository secret:
- `ZARA_PUBLISHER_URL` = `https://YOUR-VERCEL-DOMAIN/api/cron/publish-posts`
- `ZARA_SCHEDULER_SECRET` = the exact same value as Vercel `SCHEDULER_SECRET`.

## 5. Connect and test
Log into ZARA AI STUDIO, open Account Connection and connect a Facebook user who manages a Page. The Page should have a linked Instagram Business/Creator account for Instagram publishing. Test with a non-sensitive image and a near-future time. Confirm status in the scheduler before relying on it.

## Security
- OAuth tokens are encrypted with AES-256-GCM before storage.
- Tokens and the service role key are server-only.
- User-facing rows are protected by Supabase RLS.
- Publishing requires the cron bearer secret.
- Never commit secrets or use personal Facebook/Instagram passwords in the app.


## 6. Configure Gemini poster understanding (free tier only)
1. Open https://aistudio.google.com/ and sign in with a Google account.
2. Create a Gemini API key for a project on the Free Tier. Do not link a billing account, choose a paid tier, or enable paid usage.
3. In Vercel > Project > Settings > Environment Variables, add:
   - `GEMINI_API_KEY` = the key from AI Studio (server-side only; do not use a `NEXT_PUBLIC_` name).
   - `GEMINI_MODEL` = `gemini-3.8-flash` (optional; default in code).
4. Redeploy after adding the variable. Keep the project on Free Tier. Never paste the key into chat or commit it to GitHub.

The app sends the uploaded poster image to Gemini for multimodal understanding. Google may process content sent through the unpaid service to improve its products; do not upload confidential personal data. Free-tier quotas are limited and may change. HTTP 429 means the limit was reached; the app will stop without attempting paid usage. If the model is unavailable for the user's project, check the current model and quota shown in AI Studio.
