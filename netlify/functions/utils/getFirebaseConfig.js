import admin from "firebase-admin";
import fs from "fs";
import path from "path";

export const getFirebaseConfig = (isDevEnv = false) => {
  if (!admin.apps.length) {
    if (isDevEnv) {
      console.debug("Running in developmental instance. ");
      const serviceAccountPath = path.resolve("./dev/account.json");
      const serviceAccount = JSON.parse(
        fs.readFileSync(serviceAccountPath, "utf8"),
      );

      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        storageBucket: process.env["FIREBASE_ADMIN_STORAGE_BUCKET"],
      });
    } else {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env["FIREBASE_ADMIN_PROJECT_ID"],
          clientEmail: process.env["FIREBASE_ADMIN_CLIENT_EMAIL"],
          privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(
            /\\n/gm,
            "\n",
          ).replace(/\\\\n/gm, "\n"),
        }),
        storageBucket: process.env["FIREBASE_ADMIN_STORAGE_BUCKET"],
      });
    }
  }

  return admin.firestore();
};
