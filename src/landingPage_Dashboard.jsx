/* eslint-disable no-unused-vars */
/* ==========================================================================
   landingPage_Dashboard.jsx
   --------------------------------------------------------------------------
   Bark Card • Auth + OTP + Forgot Password
   - EmailJS for OTP send
   - Firebase Auth for Forgot Password (sendPasswordResetEmail)
   - Firebase Auth (login)
   - Firestore profile sync to tbl_User
   - Domain validation + admin-only route
   - Confirmed: Tight input guards helpers retained (in case you re-use)
   ========================================================================== */

import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "bootstrap/dist/js/bootstrap.bundle.min.js"; // needed for transitions
import "./landingPage_Dashboard.css";
import "./passwordToggle.css";
import "./styles/cardMockup.css";

import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";

import { auth, db } from "./firebase";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";

import emailjs from "@emailjs/browser";

/* --------------------------------------------------------------------------
   EmailJS constants (OTP only)
   -------------------------------------------------------------------------- */
const EMAILJS_PUBLIC_KEY = "Q3ll4NUTEK5S3dxZG";
const EMAILJS_SERVICE_ID = "Barkadmin";
const EMAILJS_TEMPLATE_ID = "template_trwsw0w";

/* --------------------------------------------------------------------------
   Firestore collections (match Console exactly, case-sensitive!)
   -------------------------------------------------------------------------- */
const USERS_COL = "tbl_User";
const OTP_ENABLED = true;
const OTP_COOLDOWN_SECONDS = 30;

/* ---------- Domain / Role rules ---------- */
const ADMIN_EMAIL = "barkcard.adm1n@gmail.com";
const STUDENT_DOMAIN = "@student-nudasma.online";

const isAdminEmail = (e = "") => e.toLowerCase() === ADMIN_EMAIL.toLowerCase();
const isStudentEmail = (e = "") => e.toLowerCase().endsWith(STUDENT_DOMAIN);

/* --------------------------------------------------------------------------
   EmailJS init
   -------------------------------------------------------------------------- */
try {
  emailjs.init({
  publicKey: "Q3ll4NUTEK5S3dxZG", // your new public key
});
} catch {
  try {
    emailjs.init(EMAILJS_PUBLIC_KEY);
  } catch (e) {
    console.warn("[EmailJS] init failed:", e);
  }
}

/* ---------------- Helpers ---------------- */
const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const generateOtp = () => {
  const otp = Math.floor(100000 + Math.random() * 900000).toString().padStart(6, '0');
  console.log('[OTP] Generated:', otp); // Debug log
  return otp;
};
const prettyTime = (s) => `${s}s`;

const mapFirebaseAuthError = (err) => {
  const code = err?.code || err;
  switch (code) {
    case "auth/invalid-email":
      return "The email format is invalid.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/user-not-found":
      return "No account found with that email.";
    case "auth/wrong-password":
      return "Incorrect password.";
    case "auth/too-many-requests":
      return "Too many attempts. Try again later.";
    case "auth/network-request-failed":
      return "Network error. Please check your connection.";
    case "auth/invalid-credential":
      return "Invalid email/password.";
    default:
      return typeof err === "string" ? err : err?.message || "Authentication failed.";
  }
};

/* --------------------------------------------------------------------------
   Tight input guards (not used by the current UI but kept for reuse)
   -------------------------------------------------------------------------- */
// Letters-only for names
const lettersBeforeInput = (e) => {
  const ne = e.nativeEvent;
  if (!ne || (ne.inputType && ne.inputType !== "insertText")) return;
  const data = ne.data;
  if (!data) return;
  if (/[^A-Za-z]/.test(data)) e.preventDefault();
};
const lettersOnKeyDown = (e) => {
  const k = e.key;
  if (k.length === 1 && /[^A-Za-z]/.test(k)) e.preventDefault();
};
const lettersOnInputSanitize = (e) => {
  const clean = e.target.value.replace(/[^A-Za-z]/g, "");
  if (e.target.value !== clean) e.target.value = clean;
};

// Student ID: numbers + hyphen only
const studentIdBeforeInput = (e) => {
  const ne = e.nativeEvent;
  if (!ne || (ne.inputType && ne.inputType !== "insertText")) return;
  const data = ne.data;
  if (!data) return;
  if (/[^0-9-]/.test(data)) e.preventDefault();
};
const studentIdOnKeyDown = (e) => {
  const k = e.key;
  if (k.length === 1 && /[^0-9-]/.test(k)) e.preventDefault();
};
const studentIdOnInputSanitize = (e) => {
  const clean = e.target.value.replace(/[^0-9-]/g, "");
  if (e.target.value !== clean) e.target.value = clean;
};

/* Import utility components */
import { EyeIcon, EyeOffIcon, LoadingButton } from './components/ButtonComponents';

/* Custom Styles */
const styles = {
  container: 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8',
  card: 'bg-white rounded-xl shadow-lg p-6 hover:shadow-xl transition-shadow duration-300',
  input: 'w-full px-4 py-2 rounded-lg border focus:ring-2 focus:ring-blue-500 focus:border-transparent',
  button: 'bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition-colors duration-200',
};

/* ==========================================================================
   Component
   ========================================================================== */
const LandingPage_Dashboard = () => {
  const navigate = useNavigate();

  // Modals (Bootstrap look, controlled in React)
  const [activeModal, setActiveModal] = useState(null); // 'login' | 'forgotPassword'
  const [otpModal, setOtpModal] = useState(false);

  // Login
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginEmailError, setLoginEmailError] = useState("");
  const [loginPasswordError, setLoginPasswordError] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Forgot password
  const [resetEmail, setResetEmail] = useState("");
  const [resetMessage, setResetMessage] = useState("");

  // OTP
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [otpMessage, setOtpMessage] = useState("");

  // Misc
  const [isLoading, setIsLoading] = useState(false);
  const loginEmailRef = useRef(null);
  const otpInputRef = useRef(null);

  // pending credentials while OTP flow is active
  const pendingAuthRef = useRef({ email: "", password: "" });

  // Debug project info
  const [debugProjectInfo, setDebugProjectInfo] = useState(null);

  /* ---------------- Effects ---------------- */
  useEffect(() => {
    try {
      const app = auth.app;
      const options = app?.options || {};
      setDebugProjectInfo({
        name: app?.name,
        projectId: options.projectId,
        authDomain: options.authDomain,
        appId: options.appId,
      });
      console.log(
        "%c[Firebase App]",
        "color:#1e40af;font-weight:bold",
        { name: app?.name, projectId: options.projectId, authDomain: options.authDomain }
      );
    } catch (e) {
      console.warn("Could not read Firebase app options:", e);
    }
  }, []);

  // Lock body scroll when any modal is open
  useEffect(() => {
    document.body.style.overflow = activeModal || otpModal ? "hidden" : "auto";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [activeModal, otpModal]);

  // OTP cooldown
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Autofocus
  useEffect(() => {
    if (activeModal === "login" && loginEmailRef.current) loginEmailRef.current.focus();
  }, [activeModal]);
  useEffect(() => {
    if (otpModal && otpInputRef.current) otpInputRef.current.focus();
  }, [otpModal]);

  // Watch auth state (debug)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) {
        console.log("%c[AuthStateChanged] User signed in:", "color:#065f46", { uid: u.uid, email: u.email });
      } else {
        console.log("%c[AuthStateChanged] User signed out (may be temporary for OTP verification)", "color:#065f46");
      }
    });
    return () => unsub();
  }, []);

  /* ---------------- Modal helpers ---------------- */
  const openModal = (id) => setActiveModal(id);
  const closeModal = () => {
    setActiveModal(null);
    setLoginEmailError("");
    setLoginPasswordError("");
    setResetMessage("");
    setIsLoading(false);
  };
  const switchModal = (id) => {
    closeModal();
    setTimeout(() => setActiveModal(id), 200);
  };
  const handleModalClick = (e) => {
    if (e.target.classList.contains("modal")) closeModal();
  };

  const sendOtpEmail = async (email, otp) => {
    const templateParams = {
      to_email: email,
      to_name: (email || "").split("@")[0] || "Student",
      message: `Your OTP code is: ${otp}`, // Added for compatibility
      otp_code: otp,
      user_email: email // Added for template compatibility
    };

    console.log('[EmailJS] Sending OTP email with params:', {
      ...templateParams,
      otp_code: '******' // Mask OTP in logs
    });

    await emailjs.send(
      EMAILJS_SERVICE_ID,
      EMAILJS_TEMPLATE_ID,
      templateParams
    );

  };

  /* ------------------------------------------------------------------------
     LOGIN (+ OTP + v_Status) with domain rules
     Flow:
       1) Validate domain and credentials
       2) Sign in (to access user + profile)
       3) Ensure profile doc (tbl_User) exists; check v_Status
       4) If OTP enabled: signOut -> send OTP -> show OTP modal
          (Final sign-in occurs after OTP verification)
          Else: route based on role
     ------------------------------------------------------------------------ */
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setLoginEmailError("");
    setLoginPasswordError("");
    
    // Clear any existing auth state first
    try {
      const currentUser = auth.currentUser;
      if (currentUser) {
        await signOut(auth);
        console.log("[Login] Cleaned up existing auth state");
      }
    } catch (err) {
      console.warn("[Login] Cleanup error:", err);
    }

    const email = loginEmail.trim().toLowerCase();
    const pass = loginPassword.trim();

    if (!validateEmail(email)) {
      setLoginEmailError("Please enter a valid email address.");
      setIsLoading(false);
      return;
    }
    if (!pass) {
      setLoginPasswordError("Please enter your password.");
      setIsLoading(false);
      return;
    }

    // Domain rules
    if (!isAdminEmail(email) && !isStudentEmail(email)) {
      setLoginEmailError(`Access denied. Only ${STUDENT_DOMAIN} accounts are allowed. Gmail or other email providers are not permitted.`);
      setIsLoading(false);
      return;
    }

    try {
      console.log("[Login] Attempting sign in...");
      // Temporary sign-in to check profile + status
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      if (!cred?.user?.uid) {
        throw new Error("No user ID after sign in");
      }
      const user = cred.user;
      console.log("[Login] Sign in successful for:", user.email);

      // For admin login, check the admin document first
      if (isAdminEmail(email)) {
        console.log("[Admin Login] Checking admin document...");
        const adminRef = doc(db, USERS_COL, 'admin');
        const adminSnap = await getDoc(adminRef);
        
        if (!adminSnap.exists()) {
          console.error("[Admin Login] Admin document not found in tbl_User/admin");
          setLoginPasswordError("Admin account not configured. Please contact system administrator.");
          await signOut(auth);
          setIsLoading(false);
          return;
        }

        const adminData = adminSnap.data();
        console.log("[Admin Login] Admin document found:", {
          storedEmail: adminData?.v_UserEmail,
          loginEmail: email,
          isMatch: adminData?.v_UserEmail?.toLowerCase() === email.toLowerCase()
        });

        // Allow admin login if either:
        // 1. The email matches exactly
        // 2. The admin document doesn't have an email set (fallback to Firebase auth)
        if (adminData?.v_UserEmail && adminData.v_UserEmail?.toLowerCase() !== email.toLowerCase()) {
          console.error("[Admin Login] Email mismatch", {
            expected: adminData.v_UserEmail,
            received: email
          });
          setLoginPasswordError("Invalid admin credentials");
          await signOut(auth);
          setIsLoading(false);
          return;
        }
      } else {
        // For regular users, use their UID
        const userRef = doc(db, USERS_COL, user.uid);
        let snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(
            userRef,
            {
              v_UserID: user.uid,
              v_FirstName: null,
              v_LastName: null,
              v_UserEmail: user.email || email,
              v_PhoneNum: null,
              v_DateofBirth: null,
              v_CreatedAt: serverTimestamp(),
              v_Status: "active",
            },
            { merge: true }
          );
          snap = await getDoc(userRef);
        }
      }

      // Check account status
      let userStatus;
      if (isAdminEmail(email)) {
        const adminRef = doc(db, USERS_COL, 'admin');
        const adminSnap = await getDoc(adminRef);
        userStatus = adminSnap.data()?.v_Status || "active";
      } else {
        const userRef = doc(db, USERS_COL, user.uid);
        const userSnap = await getDoc(userRef);
        userStatus = userSnap.data()?.v_Status || "active";
      }
      
      if (userStatus !== "active") {
        await signOut(auth);
        setLoginPasswordError(`Your account status is '${userStatus}'. Please contact admin.`);
        setIsLoading(false);
        return;
      }

      // Store creds for post-OTP final sign-in
      pendingAuthRef.current = { email, password: pass };

      if (OTP_ENABLED) {
        // Sign out before OTP verification step (temporary sign-out)
        console.log("[Login] Signing out temporarily for OTP verification...");
        await signOut(auth);

        // Send OTP
        const otp = generateOtp();
        setGeneratedOtp(otp);
        try {
          await sendOtpEmail(email, otp);
        } catch (mailErr) {
          console.error("[EmailJS] OTP send failed:", mailErr);
          const msg =
            typeof mailErr?.text === "string"
              ? mailErr.text
              : mailErr?.message || "Failed to send OTP email. Check EmailJS setup.";
          setLoginPasswordError(msg);
          setIsLoading(false);
          return;
        }

        setCooldown(OTP_COOLDOWN_SECONDS);
        setOtpMessage("");
        setOtpModal(true);
        setIsLoading(false);
        return;
      }

      // No-OTP path
      if (isAdminEmail(email)) {
        navigate("/adminPage_Dashboard");
      } else {
        navigate("/clientPage_Home");
      }
    } catch (err) {
      console.error("[Login] error:", err);
      const msg = mapFirebaseAuthError(err);
      if (err?.code === "auth/invalid-email" || err?.code === "auth/user-not-found") {
        setLoginEmailError(msg);
      } else {
        setLoginPasswordError(msg);
      }
      setIsLoading(false);
    }
  };

  /* ------------------------------------------------------------------------
     FORGOT PASSWORD — Firebase
     (Uses HashRouter-friendly actionCodeSettings)
     ------------------------------------------------------------------------ */
  const handleForgotPasswordSubmit = (e) => {
    e.preventDefault();
    const email = resetEmail.trim().toLowerCase();

    if (!validateEmail(email)) {
      setResetMessage("❌ Please enter a valid email address.");
      return;
    }

    if (!isAdminEmail(email) && !isStudentEmail(email)) {
      setResetMessage(`❌ Only ${STUDENT_DOMAIN} accounts (or the admin email) can reset here.`);
      return;
    }

    setIsLoading(true);

    const actionCodeSettings = {
      url: `${window.location.origin}/#/reset-password`,
      handleCodeInApp: true,
    };

    sendPasswordResetEmail(auth, email, actionCodeSettings)
      .then(() => {
        setResetMessage(`✅ A password reset link has been sent to ${email}.`);
        setTimeout(() => {
          setResetMessage("");
          switchModal("login");
        }, 2500);
      })
      .catch((err) => {
        console.error("[ResetPassword send] error:", err);
        let msg = "Failed to send reset email.";
        if (err?.code === "auth/user-not-found") msg = "❌ No account found with that email address.";
        else if (err?.code === "auth/invalid-email") msg = "❌ Invalid email address.";
        else if (err?.message) msg = `❌ ${err.message}`;
        setResetMessage(msg);
      })
      .finally(() => setIsLoading(false));
  };

  /* ------------------------------------------------------------------------
     OTP Verify (route admin vs student)
     ------------------------------------------------------------------------ */
  const handleOtpSubmit = async (e) => {
    e.preventDefault();

    if (!enteredOtp || enteredOtp.length !== 6) {
      setOtpMessage("❌ Please enter the 6-digit OTP.");
      return;
    }
    if (enteredOtp !== generatedOtp) {
      setOtpMessage("❌ Invalid OTP. Please try again.");
      return;
    }

    const pending = pendingAuthRef.current || {};
    const emailToUse = (pending.email || loginEmail.trim()).toLowerCase();
    const passToUse = pending.password || loginPassword.trim();

    if (!validateEmail(emailToUse) || !passToUse) {
      setOtpMessage("❌ Missing credentials to finish login. Please re-enter credentials and try again.");
      return;
    }

    try {
      // Final sign-in
      await signInWithEmailAndPassword(auth, emailToUse, passToUse);

      // Ensure profile exists (defensive)
      try {
        const user = auth.currentUser;
        if (user) {
          const userRef = doc(db, USERS_COL, user.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              v_UserID: user.uid,
              v_UserEmail: user.email || emailToUse,
              v_Status: "active",
              v_CreatedAt: serverTimestamp(),
            });
          }
        }
      } catch (profileErr) {
        console.warn("[OTP] profile check/create failed:", profileErr);
      }

      setOtpMessage("✅ OTP verified! Signing you in…");

      // Decide target BEFORE clearing pending ref
      const targetRoute = isAdminEmail(emailToUse) ? "/adminPage_Dashboard" : "/clientPage_Home";

      // clear pending creds after success
      pendingAuthRef.current = { email: "", password: "" };

      setTimeout(() => {
        setOtpModal(false);
        setEnteredOtp("");
        setGeneratedOtp("");
        navigate(targetRoute);
      }, 700);
    } catch (err) {
      console.error("[OTP -> Final SignIn] error:", err);
      const friendly = mapFirebaseAuthError(err);
      setOtpMessage(`❌ ${friendly}`);
    }
  };

  /* ---------------- OTP Resend ---------------- */
  const handleResendOtp = async () => {
    if (cooldown > 0 || isResending) return;

    const pending = pendingAuthRef.current || {};
    const email = (pending.email || loginEmail).trim();

    if (!validateEmail(email)) {
      setOtpMessage("❌ Your email looks invalid. Close this and try logging in again.");
      return;
    }

    setIsResending(true);
    try {
      const otp = generateOtp();
      setGeneratedOtp(otp);
      await sendOtpEmail(email, otp);
      setCooldown(OTP_COOLDOWN_SECONDS);
      setOtpMessage("✅ A new OTP has been sent to your email.");
    } catch (err) {
      console.error("[OTP Resend] error:", err);
      setOtpMessage("❌ Failed to resend OTP. Please try again later.");
    } finally {
      setIsResending(false);
    }
  };

  /* ---------------- Render ---------------- */
  return (
    <div className="landing-page">
      {/* Navbar */}
      <nav className="navbar" role="navigation" aria-label="Main navigation">
  <div className="nav-container">
    <span className="logo" aria-label="Bark Card">
      <span role="img" aria-label="building">🏛️</span>
      Bark Card
    </span>
    <div className="auth-buttons">
      <button
        className="btn btn-outline"
        onClick={() => openModal("login")}
        aria-haspopup="dialog"
        aria-controls="loginModal"
      >
        Sign In
      </button>
      <Link className="btn btn-primary" to="/register">Sign Up</Link>
    </div>
  </div>
</nav>

      {/* Hero */}
      <header className="hero-section">
  <div className="container">
    <div className="row align-items-center g-4">
      <div className="col-lg-6">
        <h1 className="display-5 fw-bold text-white">
          Smart <span className="text-warning">Student</span> Payment Solutions
        </h1>
        <p className="lead text-white-50">
          Experience the future of campus transactions with secure, fast, and convenient digital
          payments designed specifically for students.
        </p>
        <div className="d-flex gap-2">
          <Link className="btn btn-light" to="/register">
            Get Started
          </Link>
        </div>
        
      </div>

      <div className="col-lg-6 d-none d-lg-block">
        <div className="hero-visual">
          <div className="card-mockup">
            <div className="card-chip" />
            <div className="card-number">**** **** **** 1234</div>
            <div className="card-name">STUDENT NAME</div>
            <div className="card-validity">
              <div>VALID</div>
              <div>12/28</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</header>

      {/* Features */}
      <section id="features" className="features" aria-label="Why Choose Bark Card?">
  <div className="features-container">
    <h2>Why Choose Bark Card?</h2>
    <div className="features-grid">
      {[
        ["💳", "Cashless Payments", "Make quick and secure payments across campus with contactless technology and instant transactions."],
        ["🎓", "Student ID Integration", "Use your student ID to access buildings and campus services, fully integrated."],
        ["🔐", "Secure Transactions", "Bank-level encryption and security protocols keep your data safe."],
        ["📱", "Mobile First", "Check balance, history, and manage your account right from your phone."],
      ].map(([icon, title, desc], i) => (
        <div className="feature-card" key={i}>
          <span className="feature-icon" role="img" aria-hidden>{icon}</span>
          <h3>{title}</h3>
          <p>{desc}</p>
        </div>
      ))}
    </div>
  </div>
</section>

      {/* ---------- Modals (Bootstrap look, React-controlled) ---------- */}

      {/* Login Modal */}
      {activeModal === "login" && (
        <div
          id="loginModal"
          className="modal fade show d-block"
          role="dialog"
          aria-modal="true"
          aria-labelledby="loginTitle"
          onClick={handleModalClick}
        >
          <div className="modal-backdrop fade show" />
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title" id="loginTitle">Welcome Back</h5>
                <button type="button" className="btn-close" onClick={closeModal} aria-label="Close login modal" />
              </div>

              <form onSubmit={handleLoginSubmit}>
                <div className="modal-body">
                  <div className="mb-3">
                    <label htmlFor="loginEmail" className="form-label">Email Address</label>
                    <input
                      ref={loginEmailRef}
                      type="email"
                      id="loginEmail"
                      className={`form-control ${loginEmailError ? "is-invalid" : ""}`}
                      placeholder="studentnumber@student-nudasma.online"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      disabled={isLoading}
                      required
                      autoComplete="username"
                      inputMode="email"
                    />
                    {!!loginEmailError && <div className="invalid-feedback">{loginEmailError}</div>}
                  </div>

                  <div className="mb-2">
                    <label htmlFor="loginPassword" className="form-label">Password</label>
                    <div className="pwd-wrap">
                      <input
                        type={showLoginPassword ? "text" : "password"}
                        id="loginPassword"
                        className={`form-control ${loginPasswordError ? "is-invalid" : ""}`}
                        placeholder="••••••••"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        disabled={isLoading}
                        required
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        className="pwd-toggle"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        aria-label={showLoginPassword ? "Hide password" : "Show password"}
                      >
                        {showLoginPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                    {!!loginPasswordError && <div className="invalid-feedback">{loginPasswordError}</div>}
                  </div>

                  <div className="text-end">
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-decoration-none"
                      onClick={() => switchModal("forgotPassword")}
                    >
                      Forgot Password?
                    </button>
                  </div>
                </div>

                <div className="modal-footer">
                  <LoadingButton type="submit" className="btn btn-primary" isLoading={isLoading}>
                    Sign In
                  </LoadingButton>
                  <button type="button" className="btn btn-outline-secondary" onClick={closeModal}>
                    Cancel
                  </button>
                </div>
              </form>

              <div className="text-center pb-3">
                <small className="text-body-secondary">
                  Don’t have an account?{" "}
                  <Link to="/register" className="link-primary" onClick={closeModal}>
                    Sign up here
                  </Link>
                </small>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {activeModal === "forgotPassword" && (
        <div
          id="forgotModal"
          className="modal fade show d-block"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgotTitle"
          onClick={handleModalClick}
        >
          <div className="modal-backdrop fade show" />
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title" id="forgotTitle">Reset Your Password</h5>
                <button type="button" className="btn-close" onClick={closeModal} aria-label="Close forgot modal" />
              </div>

              <form onSubmit={handleForgotPasswordSubmit}>
                <div className="modal-body">
                  <p className="text-body-secondary">
                    Enter your email and we’ll send a link to reset your password.
                  </p>

                  <div className="mb-3">
                    <label htmlFor="resetEmail" className="form-label">Email Address</label>
                    <input
                      type="email"
                      id="resetEmail"
                      className="form-control"
                      placeholder="studentnumber@student-nudasma.online"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      disabled={isLoading}
                      required
                      autoComplete="email"
                      inputMode="email"
                    />
                  </div>

                  {!!resetMessage && (
                    <div
                      className={`alert ${resetMessage.startsWith("❌") ? "alert-danger" : "alert-success"}`}
                      role="status"
                    >
                      {resetMessage}
                    </div>
                  )}
                </div>

                <div className="modal-footer">
                  <LoadingButton type="submit" className="btn btn-primary" isLoading={isLoading}>
                    Send Reset Link
                  </LoadingButton>
                  <button type="button" className="btn btn-outline-secondary" onClick={() => switchModal("login")}>
                    Back to Login
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* OTP Modal */}
      {otpModal && (
        <div
          className="modal fade show d-block"
          role="dialog"
          aria-modal="true"
          aria-labelledby="otpTitle"
          onClick={(e) => {
            if (e.target.classList.contains("modal")) setOtpModal(false);
          }}
        >
          <div className="modal-backdrop fade show" />
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <div className="modal-header">
                <h5 id="otpTitle" className="modal-title">Enter OTP</h5>
                <button type="button" className="btn-close" onClick={() => setOtpModal(false)} aria-label="Close OTP modal" />
              </div>

              <form onSubmit={handleOtpSubmit}>
                <div className="modal-body">
                  <p className="text-body-secondary">
                    We’ve sent a 6-digit OTP to your email. Please enter it below:
                  </p>

                  <div className="mb-3">
                    <label htmlFor="otpInput" className="form-label">OTP Code</label>
                    <input
                      ref={otpInputRef}
                      id="otpInput"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      className="form-control text-center"
                      placeholder="______"
                      maxLength={6}
                      value={enteredOtp}
                      onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      required
                      autoComplete="one-time-code"
                    />
                  </div>

                  {!!otpMessage && (
                    <div
                      className={`alert ${otpMessage.startsWith("❌") ? "alert-danger" : "alert-success"}`}
                      role="status"
                    >
                      {otpMessage}
                    </div>
                  )}

                  <div className="text-center">
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm"
                      onClick={handleResendOtp}
                      disabled={isResending || cooldown > 0}
                    >
                      {cooldown > 0 ? `Resend OTP (${prettyTime(cooldown)})` : "Resend OTP"}
                    </button>
                  </div>
                </div>

                <div className="modal-footer">
                  <button type="submit" className="btn btn-primary">Verify</button>
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setOtpModal(false)}>
                    Close
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Inline spinner keyframes */}
      <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};

export default LandingPage_Dashboard;
