/* eslint-disable react-hooks/rules-of-hooks */
// ForgotPassword.jsx
import React, { useState } from "react";
import emailjs from "@emailjs/browser";
import { addDoc, collection } from "firebase/firestore";
import { db } from "./firebase";

// Optional: init once in app entry (e.g., index.js). If not, keep 4th arg below.
emailjs.init(import.meta.env.VITE_EMAILJS_PUBLIC_KEY);

export default function landingPage_ResetPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(""); setMessage("");

    if (!email) return setError("Please enter your email.");
    setLoading(true);

    try {
      // Generate a 6-digit OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      
      // Store the OTP in Firestore with expiration
      const otpDoc = {
        email: email.toLowerCase(),
        otp: otp,
        created: new Date(),
        expires: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes expiry
        used: false
      };
      
      await addDoc(collection(db, 'password_reset_otp'), otpDoc);

      const res = await emailjs.send(
        import.meta.env.VITE_EMAILJS_SERVICE_ID,
        import.meta.env.VITE_EMAILJS_TEMPLATE_ID,
        {
          to_email: email,
          otp: otp,  // Send the OTP instead of reset link
        },
        import.meta.env.VITE_EMAILJS_PUBLIC_KEY   // or rely on emailjs.init()
      );

      if (res?.status !== 200) throw new Error("EmailJS send failed");
      setMessage("✅ Reset email sent! Check your inbox.");
      setEmail("");
    } catch (err) {
      console.error("EmailJS error:", err);
      setError(err?.text || err?.message || "Failed to send reset email.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mt-5" style={{ maxWidth: 480 }}>
      <h2 style={{ color: "#1e3a8a" }}>Bark Card - Forgot Password</h2>
      <p>Enter your registered email to receive a password reset link.</p>
      <form onSubmit={handleSubmit}>
        <div className="mb-3">
          <label htmlFor="email">Email Address</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="form-control"
            placeholder="you@example.com"
            required
          />
        </div>
        <button type="submit" className="btn btn-primary w-100" disabled={loading}>
          {loading ? "Sending..." : "Send Reset Link"}
        </button>
      </form>
      {message && <div className="alert alert-success mt-3" aria-live="polite">{message}</div>}
      {error && <div className="alert alert-danger mt-3" aria-live="polite">{error}</div>}
    </div>
  );
}
