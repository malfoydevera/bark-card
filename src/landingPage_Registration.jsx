/* --------------------------------------------------------------------------
   Registration page using React-Bootstrap + Firebase Auth/Firestore + EmailJS OTP
   Updates per request:
   - Removed Username field
   - Moved Email, Student ID, Password, Confirm Password into "Basic Information"
   - Names accept letters only
   - Student ID accepts digits only
   - BACKGROUND: added wrapper + CSS import; NO logic/functions changed
---------------------------------------------------------------------------- */

import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Container, Row, Col, Form, Button, Modal } from "react-bootstrap";

import { createUserWithEmailAndPassword } from "firebase/auth";
import { auth, db } from "./firebase";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";

import emailjs from "@emailjs/browser";
import "./passwordToggle.css";

/* NEW: background styles import (adds full-page image) */
import "./landingPage_Registration.css";

// ---------------- EmailJS Configuration ----------------
const EMAILJS_SERVICE_ID = "Barkadmin";            // EmailJS Service ID
const EMAILJS_TEMPLATE_ID = "template_trwsw0w";    // EmailJS Template ID
const EMAILJS_PUBLIC_KEY = "Q3ll4NUTEK5S3dxZG";    // EmailJS Public Key
const EMAILJS_USER_ID = "Q3ll4NUTEK5S3dxZG";       // EmailJS User ID (same as public key)

// Firestore collection name (must match console exactly)
const USERS_COL = "tbl_User";

const OTP_ENABLED = true;
const OTP_COOLDOWN_SECONDS = 30;
// ---------------- Helpers (same as Landing.jsx) ----------------
const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const generateOtp = () => {
  const otp = Math.floor(100000 + Math.random() * 900000).toString().padStart(6, '0');
  console.log('Generated OTP:', otp); // For debugging
  return otp;
};
const prettyTime = (s) => `${s}s`;

const mapFirebaseAuthError = (err) => {
  const code = err?.code || err;
  switch (code) {
    case "auth/invalid-email":
      return "The email format is invalid";
    case "auth/user-disabled":
      return "This account has been disabled";
    case "auth/user-not-found":
      return "No account found with that email";
    case "auth/wrong-password":
      return "Incorrect password";
    case "auth/too-many-requests":
      return "Too many attempts. Try again later";
    case "auth/network-request-failed":
      return "Network error. Please check your connection";
    case "auth/invalid-credential":
      return "Invalid email/password";
    case "auth/email-already-in-use":
      return "Student already registered";
    default:
      return typeof err === "string" ? err : err?.message || "Registration failed";
  }
};

export default function LandingPage_Registration() {
  const navigate = useNavigate();

  // Initialize EmailJS and inject Bootstrap Icons CSS
  useEffect(() => {
    // Initialize EmailJS
    try {
      emailjs.init(EMAILJS_USER_ID);
      console.log('EmailJS initialized with config:', {
        serviceId: EMAILJS_SERVICE_ID,
        templateId: EMAILJS_TEMPLATE_ID,
        userId: EMAILJS_USER_ID
      });
    } catch (error) {
      console.error('Failed to initialize EmailJS:', error);
    }

    // Inject Bootstrap Icons CSS via CDN
    const id = "bootstrap-icons-cdn";
    if (!document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href = "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css";
      document.head.appendChild(link);
    }
  }, []);

  // Form state (controlled inputs)
  const [studentId, setStudentId] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [gender, setGender] = useState("");

  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [country, setCountry] = useState("Philippines");
  const [zipcode, setZipcode] = useState("");
  const [telephone, setTelephone] = useState("");

  // UI / process
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState("");

  // OTP modal state (same behavior as in Landing.jsx)
  const [otpModal, setOtpModal] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [otpMessage, setOtpMessage] = useState("");
  const otpInputRef = useRef(null);

  // Pending credentials to re-auth after OTP
  const pendingAuthRef = useRef({ email: "", password: "" });

  // Focus OTP input when modal opens
  useEffect(() => {
    if (otpModal && otpInputRef.current) otpInputRef.current.focus();
  }, [otpModal]);

  // OTP cooldown tick
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // ---------------- EmailJS sender (same logic) ----------------
  const sendOtpEmail = async (toEmail, otp) => {
    try {
      console.log('[EmailJS] Preparing to send OTP email...');
      
      // Template parameters matching the EmailJS template variables
      const templateParams = {
        to_name: toEmail.split('@')[0],
        to_email: toEmail,
        otp_code: otp,
        subject: "Your BarkCard Registration OTP",
        from_name: "BarkCard System"
      };

      console.log('[EmailJS] Sending email with config:', {
        serviceId: EMAILJS_SERVICE_ID,
        templateId: EMAILJS_TEMPLATE_ID,
        recipient: toEmail,
        userId: EMAILJS_USER_ID
      });
      
      if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_USER_ID) {
        throw new Error('EmailJS configuration is missing. Please check your service, template, and user IDs.');
      }

      // Double check template parameters are correct
      if (!templateParams.to_email || !templateParams.otp_code) {
        throw new Error('Missing required template parameters');
      }
      
      const response = await emailjs.send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        templateParams,
        EMAILJS_USER_ID
      );

      if (!response) {
        throw new Error('No response received from EmailJS');
      }

      console.log('EmailJS Response:', {
        status: response.status,
        text: response.text
      });

      if (response.status !== 200) {
        throw new Error(`EmailJS returned status ${response.status}: ${response.text || 'No error details provided'}`);
      }

      return response;
    } catch (error) {
      console.error('EmailJS Error Details:', {
        message: error.message,
        text: error.text,
        stack: error.stack,
        name: error.name,
        code: error.code
      });
      
      // Ensure we always have a meaningful error message
      const errorMessage = error.text || error.message || 'Failed to send email. Please try again later.';
      throw new Error(errorMessage);
    }
  };

  // Sanitizers for inputs per requirements
  const lettersOnly = (val) => val.replace(/[^A-Za-z]/g, ""); // strictly letters
  const digitsOnly = (val) => val.replace(/\D/g, ""); // strictly digits

  // ---------------- Validations (adjusted for new rules) ----------------
  const validateRegistration = () => {
    // Required
    if (!firstName || !lastName || !studentId || !email || !pass) {
      return "Please fill in all required fields.";
    }

    // Names: letters only
    if (!/^[A-Za-z]+$/.test(firstName)) return "First name must contain letters only.";
    if (!/^[A-Za-z]+$/.test(lastName)) return "Last name must contain letters only.";
    if (middleName && !/^[A-Za-z]+$/.test(middleName))
      return "Middle name must contain letters only.";

    // Student ID: digits only
    if (!/^\d+$/.test(studentId)) {
      return "Student ID must contain digits only.";
    }

    // Email
    if (!validateEmail(email.trim())) {
      return "Please enter a valid email address.";
    }
    // Check for student domain
    if (!email.trim().toLowerCase().endsWith("@student-nudasma.online")) {
      return "Only @student-nudasma.online email addresses are allowed for registration.";
    }

    // Password strength
    const p = pass;
    if (
      p.length < 8 ||
      !/[A-Z]/.test(p) ||
      !/[a-z]/.test(p) ||
      !/[0-9]/.test(p) ||
      !/[^\w\s]/.test(p)
    ) {
      return "Password must be ≥8 characters and include uppercase, lowercase, number, and special character.";
    }

    // Confirm password
    if (pass !== confirmPass) {
      return "Passwords do not match.";
    }

    // Basic address required (match Landing behavior)
    if (!city || !province || !country) {
      return "Please fill in City/Municipality, State/Province, and Country.";
    }

    return ""; // ok
  };

  // ---------------- Submit (with enhanced error handling) ----------------
  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    console.log('[Registration] Starting registration process...');

    // Validate form data
    const err = validateRegistration();
    if (err) {
      console.log('[Registration] Validation failed:', err);
      setFormError(`❌ ${err}`);
      return;
    }

    setIsLoading(true);
    try {
      console.log('[Registration] Storing form data...');
      // Store form data for after OTP verification
      pendingAuthRef.current = {
        email: email.trim(),
        password: pass.trim(),
        formData: {
          studentId: studentId.trim(),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          middleName: middleName?.trim() || null,
          gender: gender || null,
          telephone: telephone?.trim() || null,
          address: {
            street: street?.trim() || null,
            city: city?.trim() || null,
            province: province?.trim() || null,
            country: country || null,
            zipcode: zipcode?.trim() || null,
          }
        }
      };

      if (OTP_ENABLED) {
        const otp = generateOtp();
        setGeneratedOtp(otp);

        try {
          console.log('[Registration] Sending verification OTP...');
          await sendOtpEmail(email.trim(), otp);
          console.log('[Registration] OTP sent successfully');
          
          setCooldown(OTP_COOLDOWN_SECONDS);
          setOtpMessage("");
          setOtpModal(true);
        } catch (sendErr) {
          console.error('[Registration] OTP send failed:', sendErr);
          throw new Error(`Failed to send verification email: ${sendErr.message}`);
        }
      } else {
        navigate("/clientPage_Home");
      }
    } catch (err) {
      console.error("[Registration] Error details:", {
        code: err?.code,
        message: err?.message,
        stack: err?.stack
      });
      
      let errorMessage;
      if (err?.code === "auth/email-already-in-use") {
        errorMessage = "❌ Student already registered";
      } else if (err?.message?.includes("EmailJS")) {
        errorMessage = `❌ Failed to send verification email: ${err.message}`;
      } else {
        const msg = mapFirebaseAuthError(err);
        errorMessage = `❌ ${msg}`;
      }
      
      setFormError(errorMessage);
      console.error("[Registration] Final error message:", errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // ---------------- OTP handlers (same as Landing.jsx, adapted) ----------------
  const handleOtpVerify = async (e) => {
    e.preventDefault();
    console.log('[OTP Verify] Starting verification...');

    if (!enteredOtp || enteredOtp.length !== 6) {
      setOtpMessage("❌ Please enter the 6-digit OTP.");
      return;
    }
    if (enteredOtp !== generatedOtp) {
      setOtpMessage("❌ Invalid OTP. Please try again.");
      return;
    }

    const pending = pendingAuthRef.current || {};
    const emailToUse = pending.email;
    const passToUse = pending.password;
    const formData = pending.formData;

    console.log('[OTP Verify] Checking registration data...');
    if (!validateEmail(emailToUse) || !passToUse || !formData) {
      console.error('[OTP Verify] Missing registration data:', { 
        hasEmail: !!emailToUse, 
        hasPassword: !!passToUse, 
        hasFormData: !!formData 
      });
      setOtpMessage("❌ Registration data is missing. Please try registering again.");
      return;
    }

    try {
      console.log('[OTP Verify] Creating user account...');
      setOtpMessage("✅ Creating your account...");

      // Create Auth user now that OTP is verified
      const cred = await createUserWithEmailAndPassword(auth, emailToUse, passToUse);
      const user = cred.user;
      console.log('[OTP Verify] Auth account created successfully');

      // Prepare Firestore data
      const userData = {
        v_StudentId: formData.studentId,
        v_FirstName: formData.firstName,
        v_LastName: formData.lastName,
        v_UserEmail: user.email || emailToUse,
        v_StudentBalance: 0,
        v_UserRole: "Student",
        v_Status: "active",
        v_PhoneNum: formData.telephone,
        v_DateofBirth: null,
        v_CreatedAt: serverTimestamp(),
        v_MiddleName: formData.middleName,
        v_Gender: formData.gender,
        v_Address: formData.address
      };

      console.log('[OTP Verify] Creating Firestore profile...');
      await setDoc(doc(db, USERS_COL, user.uid), userData);
      console.log('[OTP Verify] Firestore profile created successfully');

      setOtpMessage("✅ Account created successfully! Redirecting...");
      pendingAuthRef.current = { email: "", password: "", formData: null };

      setTimeout(() => {
        setOtpModal(false);
        setEnteredOtp("");
        setGeneratedOtp("");
        navigate("/clientPage_Home");
      }, 1000);
    } catch (err) {
      console.error("[OTP -> Final SignIn] error:", err);
      const friendly = mapFirebaseAuthError(err);
      setOtpMessage(`❌ ${friendly}`);
    }
  };

  const handleResendOtp = async () => {
    if (cooldown > 0 || isResending) return;

    const pending = pendingAuthRef.current || {};
    const emailToUse = pending.email || email.trim();

    if (!validateEmail(emailToUse)) {
      setOtpMessage("❌ Your email looks invalid. Please restart the signup.");
      return;
    }

    setIsResending(true);
    try {
      const otp = generateOtp();
      setGeneratedOtp(otp);
      await sendOtpEmail(emailToUse, otp);
      setCooldown(OTP_COOLDOWN_SECONDS);
      setOtpMessage("✅ A new OTP has been sent to your email.");
    } catch (err) {
      console.error("[OTP Resend] error:", err);
      setOtpMessage("❌ Failed to resend OTP. Please try again later.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="registration-bg">
      {/* Header */}
      <div
        className="registration-surface"
        style={{
          backgroundColor: "#2c2f85",
          color: "#fff",
          padding: "1rem",
          fontWeight: "bold",
          display: "flex",
          alignItems: "center",
        }}
      >
        {/* Bootstrap Icon (no install) */}
        <i className="bi bi-person-fill me-2" />
        Account Registration
      </div>

      <Container className="registration-surface" style={{ marginTop: 20, maxWidth: 1200 }}>
        <Form onSubmit={handleSubmit}>
          {/* Top-level form errors */}
          {!!formError && (
            <div className="alert alert-danger" role="alert">
              {formError}
            </div>
          )}

          {/* Basic Information (now also includes Email, Student ID, Passwords) */}
          <section style={{ marginBottom: 25 }}>
            <div style={{ fontSize: "1.2rem", fontWeight: "bold", marginTop: 20, marginBottom: 15 }}>
              <i className="bi bi-info-circle me-2" />
              Basic Information
            </div>

            <Row className="g-3">
              {/* Names (letters only) */}
              <Col md={4}>
                <Form.Group controlId="lastName">
                  <Form.Label>Last Name:*</Form.Label>
                  <Form.Control
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(lettersOnly(e.target.value))}
                    required
                    disabled={isLoading}
                    inputMode="text"
                    pattern="[A-Za-z]+"
                    title="Letters only"
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="firstName">
                  <Form.Label>First Name:*</Form.Label>
                  <Form.Control
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(lettersOnly(e.target.value))}
                    required
                    disabled={isLoading}
                    inputMode="text"
                    pattern="[A-Za-z]+"
                    title="Letters only"
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="middleName">
                  <Form.Label>Middle Name:</Form.Label>
                  <Form.Control
                    type="text"
                    value={middleName}
                    onChange={(e) => setMiddleName(lettersOnly(e.target.value))}
                    disabled={isLoading}
                    inputMode="text"
                    pattern="[A-Za-z]*"
                    title="Letters only"
                  />
                </Form.Group>
              </Col>

              {/* Email & Student ID (moved here) */}
              <Col md={6}>
                <Form.Group controlId="email">
                  <Form.Label>Email Address:*</Form.Label>
                  <Form.Control
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={isLoading}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="studentId">
                  <Form.Label>Student ID:*</Form.Label>
                  <Form.Control
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(digitsOnly(e.target.value))}
                    placeholder="digits only"
                    required
                    disabled={isLoading}
                    inputMode="numeric"
                    pattern="[0-9]+"
                    title="Digits only"
                  />
                </Form.Group>
              </Col>

              {/* Passwords (moved here) */}
              <Col md={6}>
                <Form.Group controlId="password">
                  <Form.Label>Password:*</Form.Label>
                  <div className="pwd-wrap">
                    <Form.Control
                      type={showPassword ? "text" : "password"}
                      value={pass}
                      onChange={(e) => setPass(e.target.value)}
                      required
                      disabled={isLoading}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="pwd-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  <Form.Text muted>
                    ≥8 chars, with uppercase, lowercase, number, and special character.
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="confirmPassword">
                  <Form.Label>Confirm Password:*</Form.Label>
                  <div className="pwd-wrap">
                    <Form.Control
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPass}
                      onChange={(e) => setConfirmPass(e.target.value)}
                      required
                      disabled={isLoading}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="pwd-toggle"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    >
                      {showConfirmPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </Form.Group>
              </Col>

              {/* Gender/Nationality */}
              <Col md={4}>
                <Form.Group controlId="gender">
                  <Form.Label>Gender:*</Form.Label>
                  <Form.Select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    required
                    disabled={isLoading}
                  >
                    <option value="">Select…</option>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </Form.Select>
                </Form.Group>
              </Col>
            </Row>
          </section>

          {/* Address and Contacts */}
          <section style={{ marginBottom: 25 }}>
            <div style={{ fontSize: "1.2rem", fontWeight: "bold", marginTop: 20, marginBottom: 15 }}>
              <i className="bi bi-geo-alt-fill me-2" />
              Address and Contacts
            </div>

            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="street">
                  <Form.Label>Street/Barangay:</Form.Label>
                  <Form.Control
                    type="text"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    disabled={isLoading}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="city">
                  <Form.Label>City/Municipality:*</Form.Label>
                  <Form.Control
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    required
                    disabled={isLoading}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="province">
                  <Form.Label>State/Province:*</Form.Label>
                  <Form.Control
                    type="text"
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    required
                    disabled={isLoading}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="country">
                  <Form.Label>Country:*</Form.Label>
                  <Form.Select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    required
                    disabled={isLoading}
                  >
                    <option>Philippines</option>
                    <option>Other</option>
                  </Form.Select>
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="zipcode">
                  <Form.Label>Zipcode:</Form.Label>
                  <Form.Control
                    type="text"
                    value={zipcode}
                    onChange={(e) => setZipcode(e.target.value)}
                    disabled={isLoading}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="telephone">
                  <Form.Label>Telephone No.:</Form.Label>
                  <Form.Control
                    type="text"
                    value={telephone}
                    onChange={(e) => setTelephone(e.target.value)}
                    disabled={isLoading}
                  />
                </Form.Group>
              </Col>
            </Row>
          </section>

          {/* Submit */}
          <div className="text-end">
            <Button type="submit" variant="primary" disabled={isLoading}>
              {isLoading ? "Processing…" : "Register"}
            </Button>
          </div>
        </Form>
      </Container>

      {/* OTP Modal (React-Bootstrap) */}
      <Modal show={otpModal} onHide={() => setOtpModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Enter OTP</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p>We’ve sent a 6-digit OTP to your email. Please enter it below:</p>
          <Form onSubmit={handleOtpVerify}>
            <Form.Group controlId="otpInput" className="mb-3">
              <Form.Label>OTP Code</Form.Label>
              <Form.Control
                ref={otpInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="______"
                maxLength={6}
                value={enteredOtp}
                onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                autoComplete="one-time-code"
              />
            </Form.Group>
            <div className="d-flex align-items-center gap-2">
              <Button type="submit" variant="primary">Verify</Button>
              <Button
                type="button"
                variant="outline-primary"
                onClick={handleResendOtp}
                disabled={isResending || cooldown > 0}
              >
                {cooldown > 0 ? `Resend OTP (${prettyTime(cooldown)})` : "Resend OTP"}
              </Button>
            </div>
          </Form>
          {!!otpMessage && (
            <div
              className={`mt-3 alert ${otpMessage.startsWith("❌") ? "alert-danger" : "alert-success"}`}
              role="status"
            >
              {otpMessage}
            </div>
          )}
        </Modal.Body>
      </Modal>
    </div>
  );
}
