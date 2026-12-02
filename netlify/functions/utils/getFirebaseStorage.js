import admin from "firebase-admin";

export const initializeFirebaseStorage = () => {
  return admin.storage().bucket();
};
