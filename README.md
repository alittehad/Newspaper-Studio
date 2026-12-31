# Newspaper Studio

A multilingual newspaper layout and publishing workspace built with Next.js, Fabric.js, PDF.js, pdf-lib and Firebase.

## Features in this repository

- Hindi, English, Marathi and Gujarati newspaper layouts
- Broadsheet, Berliner, Tabloid and A4 page sizes
- Multi-page editable newspaper layouts, reusable templates and PDF export
- Local story-to-newspaper-page builder with seven visual styles; it lays out only the text supplied by the user and does not invent facts or quotes
- PDF reference import, editable text extraction and OCR-assisted text recognition
- Google sign-in, private per-user projects and Firestore draft saving

## Admin template library

See [ADMIN_SETUP.md](ADMIN_SETUP.md) for the one-time Firebase Admin custom-claim setup and template publishing steps.

## Firebase setup

The app is already configured with the Firebase project `newspaper-studio`. The browser config can be overridden with the `NEXT_PUBLIC_FIREBASE_*` variables in `.env.local` or Vercel Project Settings. These are Firebase web-app configuration values, not server credentials.

In Firebase Console for the `newspaper-studio` project:

1. Authentication → Sign-in method → enable Google.
2. Authentication → Settings → Authorized domains → add `newspaper-studio.vercel.app` and any custom domain you use.
3. Firestore Database → create the database if it does not exist.
4. Storage → Get started / create the default bucket.
5. Deploy the included rules from the repository root:

```bash
firebase deploy --only firestore:rules
```

Use the Firebase CLI while signed in to the same project owner account. Do not switch the app to a different Firebase project unless its web-app config, Firestore rules and Storage bucket are also configured.

Photos and PDF page images are stored inside the saved Firestore design document as compressed data. Firestore documents are limited to 1 MiB; the editor enforces an 850 KB design limit. Keep images small and use fewer photos per page. This avoids enabling Cloud Storage or switching to a paid billing plan.

## Free-tier note

Firebase Spark and Vercel Hobby have quotas and storage/traffic limits. This project does not enable billing or paid APIs. If the free quota is exceeded, uploads or reads may be throttled until the quota resets or the owner chooses a plan.

## Local development

```bash
npm install
npm run dev
``

Open `http://localhost:3000`.
