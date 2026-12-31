import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const uid = process.argv[2];
if (!uid) {
  console.error("Usage: node scripts/set-admin.mjs FIREBASE_AUTH_UID");
  process.exit(1);
}

initializeApp({
  credential: applicationDefault(),
  projectId: "newspaper-studio",
});

const auth = getAuth();
const user = await auth.getUser(uid);
await auth.setCustomUserClaims(uid, { ...user.customClaims, admin: true });
console.log(`Admin access enabled for ${user.email || user.uid}. Sign out and sign in again to refresh the claim.`);
