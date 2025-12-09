/* eslint-disable no-unused-vars */
/* eslint-disable no-undef */

// ✅ functions/index.js
const functions = require("firebase-functions");
const admin = require("firebase-admin");
const crypto = require("crypto");

// Initialize Firebase Admin
admin.initializeApp();
const db = admin.firestore();

/**
 * 🔐 Generate Reset Token Function
 * Creates a secure reset token, saves it in Firestore, and returns the reset link.
 */
exports.generateResetToken = functions.https.onCall(async (data) => {
  const { email } = data;

  if (!email) {
    throw new functions.https.HttpsError("invalid-argument", "Email is required.");
  }

  // 1️⃣ Lookup user by email
  let user;
  try {
    user = await admin.auth().getUserByEmail(email);
  } catch {
    throw new functions.https.HttpsError("not-found", "User not found.");
  }

  // 2️⃣ Generate secure random token
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = Date.now() + 1000 * 60 * 15; // expires in 15 minutes

  // 3️⃣ Store token in Firestore
  await db.collection("passwordResetTokens").doc(user.uid).set({
    email,
    token,
    expiresAt,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  // 4️⃣ Construct your frontend reset link
  const resetLink = `https://your-frontend-domain/reset-password?token=${token}`;

  // (Optional) Send reset link via EmailJS or SMTP
  console.log("✅ Password reset link generated:", resetLink);

  return { message: "Reset link generated successfully", resetLink };
});
