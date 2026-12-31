# Newspaper Studio Admin Setup

The shared template library is protected by Firebase Authentication custom claims. Do not make an admin check based only on a browser-side email or a public environment variable.

## 1. Give your account the admin claim (one time)

1. Open Firebase Console → Authentication → Users and copy the UID for your own account.
2. Create a service-account key for the `newspaper-studio` Firebase project. Keep the JSON file private; never commit or upload it to GitHub.
3. On a trusted computer with this repository checked out, install dependencies with `npm install`.
4. Set Application Default Credentials and run the helper:

   **macOS / Linux**
   ```bash
   export GOOGLE_APPLICATION_CREDENTIALS="/secure/path/service-account.json"
   node scripts/set-admin.mjs YOUR_FIREBASE_AUTH_UID
   ```

   **Windows PowerShell**
   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS="C:\secure\service-account.json"
   node scripts/set-admin.mjs YOUR_FIREBASE_AUTH_UID
   ```

5. Sign out of Newspaper Studio and sign in again so Firebase refreshes the custom claim.

The Admin panel appears only when the signed-in account has the `admin: true` claim.

## 2. Publish Firestore rules

The repository's `firestore.rules` protects the `newspaperTemplates` collection. Publish these rules to the Firebase project before using the shared library:

```bash
firebase deploy --only firestore:rules --project newspaper-studio
```

Alternatively, copy the rules from `firestore.rules` into Firebase Console → Firestore Database → Rules and publish them. Do not replace the existing per-user project rules; the repository file includes both.

## 3. Use the library

- Build or open a newspaper design in the editor.
- Admins can name it, choose a category, and publish it to the shared Template Library.
- Signed-in users can open published templates and edit their own copy.
- OCR runs in the browser with the open-source Tesseract.js engine and downloads language data when first used. It can take time on phones; verify every recognized headline and article before publishing.

Template documents are limited to 850 KB each to stay below Firestore document limits. Keep photos compressed and avoid storing large full-page scans inside published templates.
