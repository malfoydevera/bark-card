// ResetPassword.jsx
import React, { useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { db } from "./firebase";
import { doc, updateDoc } from "firebase/firestore";
import { verifyResetToken, markTokenUsed } from "./generateResetToken";

export default function ResetPassword() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();

  // Firebase adds these
  const token = sp.get("token");

  // UI state
  const [loading, setLoading] = useState(true);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [show1, setShow1] = useState(false);
  const [show2, setShow2] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [tokenInfo, setTokenInfo] = useState(null);

  // Same strength rule you used on signup (upper, lower, number, ≥8)
  const validatePwd = (p) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(p);

  useEffect(() => {
    async function init() {
      setError("");
      if (!token) {
        setError("Invalid or expired link.");
        setLoading(false);
        return;
      }
      try {
        // Validate the reset token
        const info = await verifyResetToken(token);
        
        // Verify it's a student account
        if (!info.email.toLowerCase().endsWith('@student-nudasma.online')) {
          setError("Password reset is only available for student accounts.");
          setLoading(false);
          return;
        }

        setTokenInfo(info);
        setEmail(info.email);
      } catch (err) {
        console.error("Token verification error:", err);
        setError("Invalid or expired link.");
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [token]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!validatePwd(pwd)) {
      setError("Password must be at least 8 characters and include uppercase, lowercase, and a number.");
      return;
    }
    if (pwd !== pwd2) {
      setError("Passwords do not match.");
      return;
    }
    if (!tokenInfo) {
      setError("Invalid or expired link.");
      return;
    }

    setSubmitLoading(true);
    try {
      // Get user document reference
      const userRef = doc(db, "tbl_User", tokenInfo.studentId);

      // Update password in Firestore (you should hash this in a real app)
      await updateDoc(userRef, {
        v_Password: pwd, // In production, use proper password hashing
        v_LastPasswordReset: new Date()
      });

      // Mark token as used
      await markTokenUsed(tokenInfo.tokenId);

      setMessage("✅ Password reset successfully! Redirecting to login…");
      setTimeout(() => navigate("/"), 1500); // back to landing page
    } catch (err) {
      console.error("Password reset error:", err);
      setError("❌ Failed to reset password. Please try again.");
    } finally {
      setSubmitLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="container mt-5">
        <h2 style={{ color: "#1e3a8a" }}>Validating link…</h2>
      </div>
    );
  }

  return (
    <div className="container mt-5">
      <div className="row justify-content-center">
        <div className="col-md-6">
          <div className="card shadow p-4">
            <h2 className="text-primary mb-2 text-center">Set New Password</h2>
            {email && <p className="text-muted text-center mb-3">Account: {email}</p>}
            <p className="text-muted text-center mb-4">Enter a new password for your account.</p>

            <form onSubmit={onSubmit}>
              <div className="mb-3">
                <label className="form-label">New Password</label>
                <div className="pwd-wrap">
                  <input
                    type={show1 ? "text" : "password"}
                    className="form-control"
                    placeholder="Enter new password"
                    value={pwd}
                    onChange={(e) => setPwd(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="pwd-toggle"
                    onClick={() => setShow1((s) => !s)}
                    aria-label={show1 ? "Hide password" : "Show password"}
                  >
                    {show1 ? "Hide" : "Show"}
                  </button>
                </div>
                <small className="text-muted">
                  Must be ≥8 chars and include uppercase, lowercase, and a number.
                </small>
              </div>

              <div className="mb-3">
                <label className="form-label">Confirm Password</label>
                <div className="pwd-wrap">
                  <input
                    type={show2 ? "text" : "password"}
                    className="form-control"
                    placeholder="Confirm new password"
                    value={pwd2}
                    onChange={(e) => setPwd2(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="pwd-toggle"
                    onClick={() => setShow2((s) => !s)}
                    aria-label={show2 ? "Hide password" : "Show password"}
                  >
                    {show2 ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-primary w-100" disabled={submitLoading}>
                {submitLoading ? "Saving…" : "Reset Password"}
              </button>
              <button type="button" className="btn btn-link w-100 mt-2" onClick={() => navigate("/")}>
                Back to Home
              </button>
            </form>

            {message && <div className="alert alert-success mt-3 text-center">{message}</div>}
            {error && <div className="alert alert-danger mt-3 text-center">{error}</div>}
          </div>
        </div>
      </div>

      {/* inline styles for the toggle button inside inputs */}
      <style>{`
        .pwd-wrap { position: relative; }
        .pwd-wrap .pwd-toggle {
          position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
          border: 0; background: transparent; padding: 6px 8px; cursor: pointer; opacity: .8;
        }
        .pwd-wrap .pwd-toggle:hover { opacity: 1; }
      `}</style>
    </div>
  );
}
