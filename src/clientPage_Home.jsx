// clientPage_Dashboard.jsx
// Client dashboard/home with Deactivate Account via OTP
// - Student card + Quick Actions combined in ONE card (visually separated inside)
// - Bootstrap 5.3 utilities/components (offcanvas, dropdown, cards, grid)

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "bootstrap/dist/js/bootstrap.bundle.min.js"; // ✅ Needed for offcanvas/dropdown
import "./clientPage_Home.css";

import { signOut, onAuthStateChanged } from "firebase/auth";
import { auth, db } from "./firebase";
import {
  doc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  getDoc,
  getDocs,
  limit,
  updateDoc,
} from "firebase/firestore";
import { toast } from "react-toastify";
import emailjs from "@emailjs/browser";
import SidebarCard from "./components/SidebarCard";
import PropTypes from 'prop-types';

/* ---------------- EmailJS (edit these to your own) ---------------- */
const EMAILJS_PUBLIC_KEY = "Q3ll4NUTEK5S3dxZG";
const EMAILJS_SERVICE_ID = "Barkadmin";
const EMAILJS_TEMPLATE_ID = "template_trwsw0w";
emailjs.init(EMAILJS_PUBLIC_KEY);

/* ---------------- Firestore collections ---------------- */
const USERS_COL = "tbl_User";        // profiles source of truth
const TX_COL = "tbl_Transactions";   // your transactions collection

/* ---------------- Helpers ---------------- */
const generateOtp = () => Math.floor(100000 + Math.random() * 900000).toString();
const sendOtpEmail = (toEmail, otp) =>
  emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, { to_email: toEmail, otp });

/* ---------------- Main Component ---------------- */



/* ---------------- Main Component ---------------- */
function ClientPage_Dashboard() {
  const navigate = useNavigate();

  // UI
  const [isLoadingAction, setIsLoadingAction] = useState(false);
  const [booting, setBooting] = useState(true);
  const [fetchingData, setFetchingData] = useState(true);

  // Data
  const [uid, setUid] = useState(null);
  const [userData, setUserData] = useState(null);
  const [transactions, setTransactions] = useState([]);

  // Realtime aggregates
  const [totalIncome, setTotalIncome] = useState(0);
  const [totalExpenses, setTotalExpenses] = useState(0);

  // Debug
  const [profileNotFound, setProfileNotFound] = useState(false);

  // Deactivate (OTP) modal state
  const [showDeactivate, setShowDeactivate] = useState(false);
  const [deactOtp, setDeactOtp] = useState("");
  const [generatedDeactOtp, setGeneratedDeactOtp] = useState("");
  const [deactMsg, setDeactMsg] = useState("");
  const [sendingDeact, setSendingDeact] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // mount guard
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const safeSet = (setter) => (...args) => mountedRef.current && setter(...args);

  const setBootingSafe = safeSet(setBooting);
  const setFetchingDataSafe = safeSet(setFetchingData);
  const setUserDataSafe = safeSet(setUserData);
  const setUidSafe = safeSet(setUid);
  const setIsLoadingActionSafe = safeSet(setIsLoadingAction);
  const setTransactionsSafe = safeSet(setTransactions);
  const setTotalIncomeSafe = safeSet(setTotalIncome);
  const setTotalExpensesSafe = safeSet(setTotalExpenses);
  const setProfileNotFoundSafe = safeSet(setProfileNotFound);

  SidebarCard.propTypes = {
  initials: PropTypes.string,
  fullName: PropTypes.string,
  course: PropTypes.string,
  studentId: PropTypes.string,
  startDeactivate: PropTypes.func.isRequired,
  sendingDeact: PropTypes.bool,
  showAllTransactions: PropTypes.bool,
  setShowAllTransactions: PropTypes.func
};
//mobile view for All Transactions
const [isMobile, setIsMobile] = useState(window.innerWidth < 992); // 992px is Bootstrap's lg breakpoint
  
useEffect(() => {
  const handleResize = () => {
    setIsMobile(window.innerWidth < 992);
  };
  
  window.addEventListener('resize', handleResize);
  return () => window.removeEventListener('resize', handleResize);
}, []);

// PHP formatter
  const formatPeso = useMemo(
    () => new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }),
    []
  );

  // OTP cooldown tick
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // AUTH -> get uid
  useEffect(() => {
    let unsub = () => {};
    
    try {
      unsub = onAuthStateChanged(auth, async (user) => {
        try {
          if (!user) {
            // Check if this is triggered by manual logout
            const isManualLogout = sessionStorage.getItem("manual_logout") === "true";
            if (isManualLogout) {
              // Clear the flag
              sessionStorage.removeItem("manual_logout");
              // Navigation is already handled in handleLogout
              return;
            }
            
            // Only navigate if this wasn't a manual logout
            console.log("[Auth] User not authenticated, redirecting to landing page");
            navigate("/");
            return;
          }
          setUidSafe(user.uid);
          setBootingSafe(false);
        } catch (innerError) {
          console.error("[Auth State Change] Inner error:", innerError);
          // Try to navigate home safely
          navigate("/");
        }
      });
    } catch (outerError) {
      console.error("[Auth State Setup] Outer error:", outerError);
    }
    
    return () => {
      try {
        unsub();
      } catch (cleanupError) {
        console.error("[Auth State Cleanup] Error:", cleanupError);
      }
    };
  }, [navigate, setUidSafe, setBootingSafe]);

  // Helper: subscribe to a specific user document and keep UI updated
  const subscribeToUserDoc = (userDocRef) => {
    return onSnapshot(
      userDocRef,
      async (snap) => {
        if (!snap.exists()) {
          setProfileNotFoundSafe(true);
          setFetchingDataSafe(false);
          return;
        }
        const data = snap.data();

        // Guard inactive/blocked
        if (data?.v_Status && data.v_Status !== "active") {
          toast.error("Your account is inactive. Contact admin.");
          
          // Set manual logout flag
          sessionStorage.setItem("manual_logout", "true");
          // Navigate first, then sign out
          navigate("/");
          // Small delay to ensure navigation completes
          setTimeout(async () => {
            await signOut(auth);
          }, 100);
          return;
        }

        setUserDataSafe(data);
        setProfileNotFoundSafe(false);
        setFetchingDataSafe(false);
      },
      (err) => {
        console.error("User onSnapshot error:", err);
        toast.error("Failed to load your account.");
        setFetchingDataSafe(false);
      }
    );
  };

  // REALTIME: find & subscribe to the user's profile doc in tbl_User
  useEffect(() => {
    if (!uid) return;

    let unsubUser = null;
    let isCancelled = false;

    (async () => {
      try {
        setFetchingDataSafe(true);
        const cur = auth.currentUser;
        const email = cur?.email || "";

        // 1) Try tbl_User/{uid}
        const userRef = doc(db, USERS_COL, uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          if (isCancelled) return;
          unsubUser = subscribeToUserDoc(userRef);
          return;
        }

        // 2) Fallback: tbl_User where v_UserEmail == auth.email
        if (email) {
          const q1 = query(
            collection(db, USERS_COL),
            where("v_UserEmail", "==", email),
            limit(1)
          );
          const r1 = await getDocs(q1);
          if (!r1.empty) {
            const d = r1.docs[0];
            if (isCancelled) return;
            unsubUser = subscribeToUserDoc(doc(db, USERS_COL, d.id));
            return;
          }
        }

        // Not found
        setProfileNotFoundSafe(true);
        setFetchingDataSafe(false);
        console.warn("[Profile Lookup] No profile found for", { uid, email });
        toast.error("We couldn't find your profile. Please contact admin.");
      } catch (e) {
        console.error("Profile resolution error:", e);
        toast.error("Error loading your profile.");
        setFetchingDataSafe(false);
      }
    })();

    return () => {
      isCancelled = true;
      if (typeof unsubUser === "function") unsubUser();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // Track reload count
  const [reloadCount, setReloadCount] = useState(0);
  // Control showing all transactions
  const [showAllTransactions, setShowAllTransactions] = useState(false);
  
  // REALTIME: transactions for this uid (latest first)
  useEffect(() => {
    if (!uid) return;

    let isMounted = true;
    let updateTimeout = null;

    const txRef = collection(db, TX_COL);
    const qTx = query(txRef, where("v_UserId", "==", uid), orderBy("v_CreatedAt", "desc"));

    const unsubTx = onSnapshot(
      qTx,
      async (snap) => {
        // Don't process updates if component is unmounted
        if (!isMounted) return;
        const items = snap.docs.map((d) => {
          const data = d.data();
          const createdAt = data.v_CreatedAt?.toDate
            ? data.v_CreatedAt.toDate()
            : data.v_CreatedAt || null;

        return {
            id: d.id,
            merchant: data.v_Merchant || data.v_Vendor || "—",
            category: data.v_Category || "—",
            type: data.v_Type || (Number(data.v_Amount) >= 0 ? "income" : "expense"),
            isReload: data.v_Category === "reload" || data.v_Type === "reload",
            amount: Number(data.v_Amount) || 0,
            createdAt,
          };
        });

        setTransactionsSafe(items);

        // Count number of reload transactions
        const reloads = items.filter(t => 
          t.type === "income" && 
          (t.isReload || t.category?.toLowerCase() === "reload")
        ).length;
        
        setReloadCount(reloads);

        const income = items
          .filter((t) => t.type === "income")
          .reduce((s, t) => s + Math.max(0, t.amount), 0);
        const expenses = items
          .filter((t) => t.type === "expense")
          .reduce((s, t) => s + Math.abs(t.amount), 0);

        // Only update state and Firebase if the values have changed
        if (income !== totalIncome || expenses !== totalExpenses) {
          setTotalIncomeSafe(income);
          setTotalExpensesSafe(expenses);

          // Clear any existing timeout
          if (updateTimeout) {
            clearTimeout(updateTimeout);
          }

          // Debounce the Firebase update
          updateTimeout = setTimeout(async () => {
            if (isMounted && userData?._docId) {
              try {
                const userDocRef = doc(db, USERS_COL, userData._docId);
                await updateDoc(userDocRef, {
                  v_StudentTotalIncome: income,
                  v_StudentTotalExpenses: expenses
                });
              } catch (err) {
                console.error("Failed to update totals in Firebase:", err);
              }
            }
          }, 1000); // Wait 1 second before updating Firebase
        }
      },
      (err) => {
        console.error("Transactions onSnapshot error:", err);
      }
    );

    return () => {
      isMounted = false;
      if (updateTimeout) {
        clearTimeout(updateTimeout);
      }
      unsubTx();
    };
  }, [uid, setTransactionsSafe, setTotalIncomeSafe, setTotalExpensesSafe, setReloadCount, userData, totalIncome, totalExpenses]);

  // actions
  const handleLogout = async () => {
    try {
      setIsLoadingActionSafe(true);
      
      // First set the manual logout flag to prevent navigation loops
      sessionStorage.setItem("manual_logout", "true");
      
      // Navigate first to ensure the user sees the landing page
      navigate("/");
      
      // Small delay to ensure navigation completes
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Then sign out
      await signOut(auth);
      
      // Clear any sensitive data from session storage
      sessionStorage.clear();
      
      // Show success message
      toast.success("You've been logged out 👋");
      
    } catch (error) {
      console.error("Logout failed:", error);
      toast.error("Logout failed: " + (error?.message || "Unknown error"));
      // Clear the flag if logout failed
      sessionStorage.removeItem("manual_logout");
    } finally {
      setIsLoadingActionSafe(false);
    }
  };

  // ===== Deactivate Account (OTP) =====
  const startDeactivate = async () => {
    try {
      if (!auth.currentUser?.email) {
        toast.error("No email on file for OTP.");
        return;
      }
      setSendingDeact(true);
      const otp = generateOtp();
      setGeneratedDeactOtp(otp);
      await sendOtpEmail(auth.currentUser.email, otp);
      setCooldown(30);
      setDeactMsg("");
      setShowDeactivate(true);
      toast.info("We emailed you an OTP to confirm deactivation.");
    } catch (err) {
      console.error("[Deactivate] send OTP failed:", err);
      toast.error("Failed to send OTP. Please try again.");
    } finally {
      setSendingDeact(false);
    }
  };

  const verifyDeactivate = async (e) => {
    e.preventDefault();
    if (deactOtp.length !== 6) {
      setDeactMsg("❌ Please enter the 6-digit OTP.");
      return;
    }
    if (deactOtp !== generatedDeactOtp) {
      setDeactMsg("❌ Invalid OTP. Please try again.");
      return;
    }

    try {
      await updateDoc(doc(db, USERS_COL, uid), { v_Status: "inactive" });
      setShowDeactivate(false);
      toast.success("Your account has been deactivated.");
      
      // Set manual logout flag
      sessionStorage.setItem("manual_logout", "true");
      // Navigate first, then sign out
      navigate("/");
      // Small delay to ensure navigation completes
      setTimeout(async () => {
        await signOut(auth);
      }, 100);
    } catch (err) {
      console.error("[Deactivate] update status failed:", err);
      setDeactMsg("❌ Failed to deactivate account. Please try again.");
    }
  };

  const resendDeactivateOtp = async () => {
    if (cooldown > 0) return;
    try {
      const email = auth.currentUser?.email;
      if (!email) {
        toast.error("No email on file for OTP.");
        return;
      }
      setSendingDeact(true);
      const otp = generateOtp();
      setGeneratedDeactOtp(otp);
      await sendOtpEmail(email, otp);
      setCooldown(30);
      setDeactMsg("✅ New OTP sent.");
    } catch (err) {
      console.error("[Deactivate] resend failed:", err);
      setDeactMsg("❌ Could not resend OTP.");
    } finally {
      setSendingDeact(false);
    }
  };

  // ========= derived (name/id display) =========
  const authDisplayName = auth.currentUser?.displayName || "";
  const [authFirst = "", authLast = ""] = authDisplayName.split(" ");

  const email =
    userData?.v_UserEmail ??
    userData?.email ??
    auth.currentUser?.email ??
    "";

  const emailLocal = email ? email.split("@")[0] : "";

  const firstName =
    userData?.v_FirstName ??
    userData?.firstName ??
    (authFirst || emailLocal);

  const lastName =
    userData?.v_LastName ??
    userData?.lastName ??
    (authLast || "");

  const fullName = `${firstName} ${lastName}`.trim() || "Student User";
  const initials = (firstName?.[0] || fullName?.[0] || "?").toUpperCase();

  const studentId =
    userData?.v_StudentId ??
    userData?.v_UserID ??
    userData?.v_StudentID ??
    userData?.studentId ??
    userData?.idNumber ??
    "—";

  const course = userData?.v_Course ?? userData?.course ?? "Course";
  const balance = Number(userData?.v_StudentBalance ?? userData?.balance ?? 0);

  if (booting || fetchingData) {
    return (
      <div style={{ textAlign: "center", marginTop: "5rem" }}>
        <p>Loading your account…</p>
      </div>
    );
  }

  const showDebugRibbon = profileNotFound;

  return (
    <>
      {/* Optional debug ribbon */}
      {showDebugRibbon && (
        <div className="bg-warning-subtle border-bottom text-dark small py-2 px-3">
          <strong>Profile not found.</strong> Checked: {USERS_COL}/{uid} and by v_UserEmail.
          <span className="ms-3">UID: <code>{uid}</code></span>
          <span className="ms-3">Email: <code>{email || "(none)"}</code></span>
        </div>
      )}

      {/* Header (Navbar) */}
<nav className="navbar navbar-expand-lg custom-navbar shadow-sm">
  <div className="container-fluid">
    {/* Left group: MENU button + logo + titles */}
    <div className="d-flex align-items-center">
      {/* Mobile sidebar toggle — hamburger on the far left */}
      <button
        className="btn btn-outline-secondary d-lg-none me-2"
        type="button"
        data-bs-toggle="offcanvas"
        data-bs-target="#sidebarOffcanvas"
        aria-controls="sidebarOffcanvas"
        aria-label="Open menu"
      >
        {/* Inline SVG hamburger (no extra deps) */}
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>

      {/* Logo + brand */}
      <span className="me-2 fs-3">🏛️</span>
      <div className="d-flex flex-column">
        <span className="fw-bold fs-4">Bark Card</span>
        <small className="text-white-50">Student Financial Portal</small>
      </div>
    </div>

    {/* Right group: notifications + avatar */}
    <div className="d-flex align-items-center gap-3">
     

      {/* Avatar dropdown */}
      <div className="dropdown">
        <button
          className="rounded-circle fw-bold d-flex justify-content-center align-items-center border-0"
          style={{ width: 40, height: 40, background: "#0d6efd", color: "#fff" }}
          data-bs-toggle="dropdown"
          aria-expanded="false"
        >
          {initials}
        </button>

        <ul className="dropdown-menu dropdown-menu-end shadow">
          <li className="px-3 py-2">
            <div className="fw-semibold text-truncate">{fullName}</div>
            <small className="text-body-secondary text-truncate">{email}</small>
          </li>
          <li><hr className="dropdown-divider" /></li>
          <li>
           <button
  className="btn btn-danger w-100 fw-semibold"
  onClick={handleLogout}
  disabled={isLoadingAction}
>
  {isLoadingAction ? "Signing out…" : "Sign Out"}
</button>


          </li>
        </ul>
      </div>
    </div>
  </div>
</nav>


      {/* Offcanvas Sidebar (mobile) */}
      <div
        className="offcanvas offcanvas-start"
        tabIndex="-1"
        id="sidebarOffcanvas"
        aria-labelledby="sidebarOffcanvasLabel"
      >
        <div className="offcanvas-header">
          <h5 className="offcanvas-title" id="sidebarOffcanvasLabel">Bark Card</h5>
          <button
            type="button"
            className="btn-close"
            data-bs-dismiss="offcanvas"
            aria-label="Close"
          />
        </div>
        <div className="offcanvas-body">
          <SidebarCard
            initials={initials}
            fullName={fullName}
            course={course}
            studentId={studentId}
            startDeactivate={startDeactivate}
            sendingDeact={sendingDeact}
             showAllTransactions={showAllTransactions}
    setShowAllTransactions={setShowAllTransactions}
          />
        </div>
      </div>

      {/* Main Grid */}
      <div className="container-fluid py-4">
        <div className="row g-4">
          {/* Sidebar (desktop) */}
          <div className="col-lg-3 d-none d-lg-block">
           {/* Update both instances of SidebarCard (mobile and desktop) */}
<SidebarCard
  initials={initials}
  fullName={fullName}
  course={course}
  studentId={studentId}
  startDeactivate={startDeactivate}
  sendingDeact={sendingDeact}
  showAllTransactions={showAllTransactions}
  setShowAllTransactions={setShowAllTransactions}
/>
          </div>

          {/* Main */}
          <div className="col-lg-6">
            {/* Account Overview */}
            <div className="card bg-primary text-white border-0 shadow-sm mb-4">
              <div className="card-body">
                <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center">
                  <div className="mb-3 mb-lg-0 me-lg-3">
                    <h1 className="h3 fw-bold mb-1">Hi, {firstName || "there"} 👋</h1>
                    <p className="mb-3 text-white-50">Here’s your account overview today!</p>
                    <div className="rounded-3 border border-light-subtle p-3 bg-white bg-opacity-10">
                      <div className="fs-3 fw-bold text-warning mb-1">💰 {formatPeso.format(balance || 0)}</div>
                      <div className="text-white-50">Current Balance</div>
                    </div>
                  </div>
                  <div
  className="d-none d-lg-flex align-items-center justify-content-center rounded-circle border border-white border-opacity-25"
  style={{ width: 120, height: 120, opacity: 0.9, overflow: "hidden" }}
>
  <img
    src="/NUDasma_Background.jpg"
    alt="Bark Card"
    style={{ width: "80%", height: "80%", objectFit: "cover", borderRadius: "50%" }}
  />
</div>

                </div>
              </div>
            </div>

            {/* Stats */}
            <div className="row g-3">
              <div className="col-12 col-md-4">
                <div className="card shadow-sm">
                  <div className="card-body">
                    <p className="text-body-secondary mb-1">Total Income</p>
                    <h5 className="fw-bold mb-0">{formatPeso.format(userData?.v_StudentTotalIncome || totalIncome)}</h5>
                    <div className="d-flex justify-content-between align-items-center mt-2">
                      <span className="badge text-bg-success">Live</span>
                      <span className="badge bg-info text-white" title="Number of times card has been reloaded">Reloads: {reloadCount}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="col-12 col-md-4">
                <div className="card shadow-sm">
                  <div className="card-body">
                    <p className="text-body-secondary mb-1">Total Expenses</p>
                    <h5 className="fw-bold mb-0">{formatPeso.format(userData?.v_StudentTotalExpenses || totalExpenses)}</h5>
                    <div className="mt-2">
                      <span className="badge text-bg-danger">Live</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="col-12 col-md-4">
                <div className="card shadow-sm">
                  <div className="card-body">
                    <p className="text-body-secondary mb-1">Transactions</p>
                    <h5 className="fw-bold mb-0">{transactions.length}</h5>
                    <div className="mt-2">
                      <span className="badge text-bg-secondary">Live count</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Activity / Transactions */}
          <div className="col-lg-3">
            <div className="card h-100 shadow-sm">
              <div className="card-header bg-body-tertiary d-flex justify-content-between align-items-center">
                <div className="d-flex align-items-center gap-2">
                  <span className="rounded-2 px-2 py-1 bg-primary-subtle">🪪</span>
                  <h6 className="mb-0">Recent Transactions</h6>
                </div>
              </div>

              <div className="card-body p-0">
                {transactions.length === 0 ? (
                  <div className="p-4 text-center text-body-secondary">
                    <div>No transactions yet</div>
                    <small>Your purchases, reloads, and fees will appear here in real time.</small>
                  </div>
                ) : (
                  <ul className="list-group list-group-flush">
                    {/* Show only 5 most recent transactions when not expanded */}
                    {(showAllTransactions ? transactions.slice(0, 5) : transactions.slice(0, 5)).map((t) => {
                      const isExpense = t.type === "expense";
                      const when =
                        t.createdAt instanceof Date
                          ? t.createdAt.toLocaleString()
                          : "—";
                      return (
                        <li key={t.id} className="list-group-item">
                          <div className="d-flex justify-content-between align-items-start">
                            <div className="d-flex">
                              <div
                                className="me-3 d-flex align-items-center justify-content-center rounded"
                                style={{
                                  minWidth: 40,
                                  minHeight: 40,
                                  background: isExpense ? "#fff1f0" : t.isReload ? "#e0f7fa" : "#ecfdf5",
                                  fontSize: 18,
                                }}
                              >
                                {isExpense ? "🧾" : t.isReload ? "💰" : "🔄"}
                              </div>
                              <div>
                                <div className="fw-semibold">
                                  {t.isReload ? "Card Reload" : t.merchant || t.category || (isExpense ? "Expense" : "Income")}
                                </div>
                                <small className="text-body-secondary">{when}</small>
                              </div>
                            </div>
                            <div className={`fw-bold ${isExpense ? "text-danger" : "text-success"}`}>
                              {isExpense ? "− " : "+ "}
                              {formatPeso.format(Math.abs(t.amount))}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* All Transactions (Full Width) - Only shown when expanded */}
     {showAllTransactions && (
  <div className={isMobile ? "modal fade show d-block" : "container-fluid mt-4"} tabIndex="-1">
    {isMobile && <div className="modal-backdrop fade show" onClick={() => setShowAllTransactions(false)} />}
    <div className={isMobile ? "modal-dialog modal-fullscreen" : "row"}>
      <div className={isMobile ? "modal-content" : "col-12"}>
        <div className="card shadow-sm">
          <div className="card-header bg-body-tertiary d-flex justify-content-between align-items-center">
            <div className="d-flex align-items-center gap-2">
              <span className="rounded-2 px-2 py-1 bg-primary-subtle">📊</span>
              <h6 className="mb-0">All Transactions for {firstName} {lastName} <span className="text-muted">({studentId})</span></h6>
            </div>
            <button 
              className="btn-close" 
              onClick={() => setShowAllTransactions(false)}
              aria-label="Close"
            />
          </div>
                <div className="card-body">
                  <div className="row mb-3">
                    <div className="col-md-4">
                      <div className="card bg-light">
                        <div className="card-body p-3">
                          <h6 className="card-title mb-1">Transaction Summary</h6>
                          <p className="mb-0">Total Transactions: <strong>{transactions.length}</strong></p>
                          <p className="mb-0">Income Transactions: <strong>{transactions.filter(t => t.type === 'income').length}</strong></p>
                          <p className="mb-0">Expense Transactions: <strong>{transactions.filter(t => t.type === 'expense').length}</strong></p>
                          <p className="mb-0">Card Reloads: <strong>{reloadCount}</strong></p>
                        </div>
                      </div>
                    </div>
                    <div className="col-md-8">
                      <div className="alert alert-info mb-0">
                        <h6 className="alert-heading mb-3">Student Information</h6>
                        {isMobile ? (
                          // Mobile view - stacked vertically
                          <div className="d-flex flex-column gap-2">
                            <div>
                              <small className="text-muted d-block">Student Name</small>
                              <span className="text-break fw-bold">{fullName}</span>
                            </div>
                            <div>
                              <small className="text-muted d-block">Student ID</small>
                              <span className="text-break fw-bold">{studentId}</span>
                            </div>
                            <div>
                              <small className="text-muted d-block">Email</small>
                              <span className="text-break">{email}</span>
                            </div>
                            <div>
                              <small className="text-muted d-block">Current Balance</small>
                              <span className="text-break fw-bold text-primary">
                                {formatPeso.format(balance || 0)}
                              </span>
                            </div>
                          </div>
                        ) : (
                          // Desktop view - grid layout
                          <div className="row g-3">
                            <div className="col-12">
                              <div className="d-flex flex-column">
                                <small className="text-muted mb-1">Student Name</small>
                                <span className="text-break h5 mb-0">{fullName}</span>
                              </div>
                            </div>
                            <div className="col-md-6">
                              <div className="d-flex flex-column">
                                <small className="text-muted mb-1">Student ID</small>
                                <span className="text-break fw-bold">{studentId}</span>
                              </div>
                            </div>
                            <div className="col-md-6">
                              <div className="d-flex flex-column">
                                <small className="text-muted mb-1">Email</small>
                                <span className="text-break">{email}</span>
                              </div>
                            </div>
                            <div className="col-12">
                              <div className="d-flex flex-column">
                                <small className="text-muted mb-1">Current Balance</small>
                                <span className="text-break fw-bold text-primary h5 mb-0">
                                  {formatPeso.format(balance || 0)}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-hover table-striped mb-0">
                      <thead>
                        <tr>
                          <th>Date & Time</th>
                          <th>Type</th>
                          <th>Description</th>
                          <th>Category</th>
                          <th className="text-end">Amount</th>
                          <th className="text-end">Running Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.length === 0 ? (
                          <tr>
                            <td colSpan="6" className="text-center py-4">No transactions found</td>
                          </tr>
                        ) : (
                          // Calculate running balance and display transactions
                          transactions.map((t, index) => {
                            const isExpense = t.type === "expense";
                            const when = t.createdAt instanceof Date
                              ? t.createdAt.toLocaleString()
                              : "—";
                              
                            // Show current balance for the most recent transaction only
                            const displayBalance = index === 0 ? formatPeso.format(balance) : "—";
                              
                            return (
                              <tr key={t.id}>
                                <td>{when}</td>
                                <td>
                                  <span className={`badge ${t.isReload ? "bg-info" : isExpense ? "bg-danger" : "bg-success"}`}>
                                    {t.isReload ? "Reload" : isExpense ? "Expense" : "Income"}
                                  </span>
                                </td>
                                <td>{t.isReload ? "Card Reload" : t.merchant || "—"}</td>
                                <td>{t.category || "—"}</td>
                                <td className={`text-end fw-bold ${isExpense ? "text-danger" : "text-success"}`}>
                                  {isExpense ? "− " : "+ "}
                                  {formatPeso.format(Math.abs(t.amount))}
                                </td>
                                <td className="text-end">{displayBalance}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Deactivate Modal */}
      {showDeactivate && (
        <div
          className="modal fade show d-block"
          tabIndex="-1"
          role="dialog"
          aria-labelledby="deactivateTitle"
          aria-modal="true"
          onClick={(e) => {
            if (e.target.classList.contains("modal")) setShowDeactivate(false);
          }}
        >
          <div className="modal-backdrop fade show" />
          <div className="modal-dialog modal-dialog-centered" role="document">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title" id="deactivateTitle">Confirm Deactivation</h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowDeactivate(false)}
                  aria-label="Close"
                />
              </div>

              <div className="modal-body">
                <p>
                  We sent a 6-digit OTP to <strong>{email}</strong>. Enter it below to confirm you want to deactivate your account.
                </p>

                <form onSubmit={verifyDeactivate}>
                  <div className="mb-3">
                    <label htmlFor="deactOtp" className="form-label">OTP Code</label>
                    <input
                      id="deactOtp"
                      type="text"
                      className="form-control text-center"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      placeholder="______"
                      value={deactOtp}
                      onChange={(e) => setDeactOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-danger w-100">
                    Deactivate My Account
                  </button>
                </form>

                <div className="text-center mt-3">
                  <button
                    className="btn btn-outline-primary btn-sm"
                    disabled={sendingDeact || cooldown > 0}
                    onClick={resendDeactivateOtp}
                  >
                    {cooldown > 0 ? `Resend OTP (${cooldown}s)` : "Resend OTP"}
                  </button>
                </div>

                {!!deactMsg && (
                  <p
                    className={`mt-3 ${deactMsg.startsWith("❌") ? "text-danger" : "text-success"} text-center`}
                    role="status"
                  >
                    {deactMsg}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default ClientPage_Dashboard;
