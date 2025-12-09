// AdminPage_Dashboard.jsx (Bootstrap-first, same design/behavior)
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap/dist/js/bootstrap.bundle.min.js"; // for dropdowns
import { toast } from "react-toastify";

// 🔐 Admin guard + Firestore (uses your existing firebase.js)
import { auth, db } from "./firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  addDoc,
  updateDoc,
  getDocs,
  query,
  where,
  orderBy,
} from "firebase/firestore";

const ADMIN_EMAIL = "barkcard.adm1n@gmail.com";

// --- Small helpers ---
const statusBadgeClass = (status) => {
  const s = (status || "").toLowerCase();
  // Bootstrap badge variants to match original colors as closely as possible
  if (s === "active") return "badge text-bg-success"; // green
  if (s === "inactive") return "badge text-bg-secondary"; // gray
  if (s === "lost") return "badge text-bg-warning"; // amber
  if (s === "stolen") return "badge text-bg-danger"; // red
  if (s === "expired") return "badge text-bg-secondary";
  return "badge text-bg-light";
};

const money = (n) => `₱${Number(n ?? 0).toFixed(2)}`;

// --- Bootstrap Modal (controlled, no external CSS) ---
function BSModal({ show, onClose, title, children, footer, size = "" }) {
  if (!show) return null;
  return (
    <>
      <div className={`modal fade show`} style={{ display: "block" }} role="dialog" aria-modal="true">
        <div className={`modal-dialog ${size}`}>
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title d-flex align-items-center gap-2">{title}</h5>
              <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
            </div>
            <div className="modal-body">{children}</div>
            {footer ? <div className="modal-footer">{footer}</div> : null}
          </div>
        </div>
      </div>
      <div className="modal-backdrop fade show" onClick={onClose} />
    </>
  );
}

export default function AdminPage_Dashboard() {
  const navigate = useNavigate();

  // ✅ Auth gate state (top-level so hook order never changes)
  const [authState, setAuthState] = useState({ checked: false, ok: false, error: null });

  // UI state
  const [isLoadingAction, setIsLoadingAction] = useState(false);
  const [selectedRows, setSelectedRows] = useState([]); // array of studentIds

  // ---- Core state (live from Firestore) ----
  const [accounts, setAccounts] = useState([]);
  const [accountCount, setAccountCount] = useState(0); // LIVE count from Firestore (all docs)
  const [selectedId, setSelectedId] = useState(null); // this is v_StudentId (string)

  // Derived: currently selected account
  const selectedAccount = useMemo(
    () => accounts.find((a) => a.studentId === selectedId) || null,
    [accounts, selectedId]
  );

  // ---- Filters ----
  const [filterStatus, setFilterStatus] = useState("");
  const [filterStudentId, setFilterStudentId] = useState("");

  // Mobile: toggle filters visibility
const [filtersOpen, setFiltersOpen] = useState(false);

  const filteredAccounts = useMemo(() => {
    const status = filterStatus.trim().toLowerCase();
    const idq = filterStudentId.trim().toLowerCase();

    return accounts.filter((acc) => {
      const matchesStatus = status ? (acc.status || "").toLowerCase() === status : true;
      const matchesId = idq ? (acc.studentId || "").toLowerCase().includes(idq) : true;
      return matchesStatus && matchesId;
    });
  }, [accounts, filterStatus, filterStudentId]);

  // Inline status editor (per-row)
  const [openStatusEditor, setOpenStatusEditor] = useState(null);

  // ---- Modals ----
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showDeposit, setShowDeposit] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // ---- Forms ----
  const [createForm, setCreateForm] = useState({
    email: "",
    studentId: "",
    firstName: "",
    lastName: "",
    balance: "0.00",
    password: "",
    confirmPassword: "",
    role: "Student",
    status: "active",
  });

  // Password visibility toggles
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [editForm, setEditForm] = useState({
    email: "",
    studentId: "",
    firstName: "",
    lastName: "",
    balance: "0.00",
    status: "active",
    role: "Student",
    nfcId: "",
  });

  const [depositAmount, setDepositAmount] = useState("0.00");

  const [transactionHistory, setTransactionHistory] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // ---- Effects ----
  // Auth guard
  useEffect(() => {
    if (!auth || typeof onAuthStateChanged !== "function") {
      const msg = !auth
        ? "Firebase 'auth' object is undefined. Check your firebase export."
        : "onAuthStateChanged is not a function. Check Firebase import.";
      setAuthState({ checked: true, ok: false, error: msg });
      return;
    }

    let cancelled = false;
    const unsub = onAuthStateChanged(
      auth,
      (u) => {
        if (cancelled) return;
        const email = u?.email?.toLowerCase() || "";
        const ok = !!u && email === ADMIN_EMAIL.toLowerCase();
        setAuthState({ checked: true, ok, error: null });
      },
      (err) => {
        if (cancelled) return;
        setAuthState({ checked: true, ok: false, error: err?.message || String(err) });
      }
    );

    return () => {
      cancelled = true;
      if (typeof unsub === "function") unsub();
    };
  }, []);

  // 🔥 Real-time subscription to tbl_User (after admin verified)
  const handleLogout = async () => {
    try {
      setIsLoadingAction(true);
      sessionStorage.setItem("manual_logout", "true");
      navigate("/");
      await new Promise((resolve) => setTimeout(resolve, 100));
      await signOut(auth);
      sessionStorage.clear();
    } catch (error) {
      console.error("Logout failed:", error);
      sessionStorage.removeItem("manual_logout");
      alert("Logout failed: " + (error?.message || "Unknown error"));
    } finally {
      setIsLoadingAction(false);
    }
  };

  useEffect(() => {
    if (!authState.ok) return;

    const usersCol = collection(db, "tbl_User");
    // Create a query to get only student accounts (excluding admin)
    const studentsQuery = query(usersCol, where("v_UserRole", "==", "Student"));
    const unsub = onSnapshot(
      studentsQuery,
      (snap) => {
        const rows = snap.docs.map((d) => {
          const data = d.data() || {};
          const first = data.v_FirstName ?? "";
          const last = data.v_LastName ?? "";
          return {
            studentId: data.v_StudentId ?? "",
            email: data.v_UserEmail ?? "",
            name: `${first} ${last}`.trim(),
            balance:
              typeof data.v_StudentBalance === "number"
                ? data.v_StudentBalance
                : parseFloat(data.v_StudentBalance ?? 0) || 0,
            status: data.v_Status ?? "active",
            role: data.v_UserRole ?? "Student",
            _docId: d.id,
          };
        });

        setAccounts(rows);
        setAccountCount(snap.size);
        if (rows.every((r) => r.studentId !== selectedId)) setSelectedId(null);
      },
      (err) => {
        console.error("❗ Error loading users:", err);
      }
    );

    return () => unsub();
  }, [authState.ok]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Utilities: get docRef by v_StudentId ----
  const usersCol = collection(db, "tbl_User");

  const getUserDocRefByStudentId = async (studentId) => {
    const qy = query(
      usersCol, 
      where("v_StudentId", "==", studentId),
      where("v_UserRole", "==", "Student")
    );
    const qs = await getDocs(qy);
    if (qs.empty) throw new Error("Student not found for Student ID: " + studentId);
    const found = qs.docs[0];
    return doc(db, "tbl_User", found.id);
  };

  const studentIdExists = async (studentId) => {
    const qy = query(
      usersCol, 
      where("v_StudentId", "==", studentId),
      where("v_UserRole", "==", "Student")
    );
    const qs = await getDocs(qy);
    return !qs.empty;
  };

  // ---- Mapping to Firestore ----
  const toFirestoreUser = (form) => ({
    v_UserEmail: form.email.trim(),
    v_FirstName: form.firstName.trim(),
    v_LastName: form.lastName.trim(),
    v_StudentBalance: parseFloat(form.balance || "0") || 0,
    v_Status: form.status || "active",
    v_UserRole: form.role || "Student",
    v_StudentId: form.studentId.trim(),
    v_NFCId: form.nfcId?.trim() || null,
  });

  // ---- Openers for selected ----
  const openEditForSelected = () => {
    if (!selectedAccount) return;
    const [firstName, ...rest] = (selectedAccount.name || "").split(" ");
    setEditForm({
      email: selectedAccount.email || "",
      studentId: selectedAccount.studentId || "",
      firstName: firstName || "",
      lastName: rest.join(" "),
      balance: String(selectedAccount.balance ?? "0.00"),
      status: selectedAccount.status || "active",
      role: selectedAccount.role || "Student",
      nfcId: selectedAccount.v_NFCId || "",
    });
    setShowEdit(true);
  };

  const openDepositForSelected = () => {
    if (!selectedAccount) return;
    setDepositAmount("0.00");
    setShowDeposit(true);
  };

  // ---- Handlers (persisted) ----
  const onCreateAccount = async () => {
    if (createForm.password !== createForm.confirmPassword) {
      alert("Passwords do not match!");
      return;
    }

    if (!createForm.email.trim() || !createForm.studentId.trim() || !createForm.firstName.trim() || !createForm.lastName.trim()) {
      alert("Please fill in all required fields.");
      return;
    }

    try {
      if (await studentIdExists(createForm.studentId.trim())) {
        alert("A user with this Student ID already exists.");
        return;
      }

      await addDoc(usersCol, toFirestoreUser(createForm));

      setShowCreate(false);
      setCreateForm({
        email: "",
        studentId: "",
        firstName: "",
        lastName: "",
        balance: "0.00",
        password: "",
        confirmPassword: "",
        role: "Student",
        status: "active",
      });
    } catch (e) {
      console.error("Failed to create account:", e);
      alert("Failed to create account. Check console for details.");
    }
  };

  const onSaveEdit = async () => {
    if (!selectedAccount) return;

    const newStudentId = editForm.studentId.trim();
    if (!editForm.email.trim() || !newStudentId || !editForm.firstName.trim() || !editForm.lastName.trim()) {
      alert("Please fill in all required fields.");
      return;
    }

    try {
      const docRef = await getUserDocRefByStudentId(selectedAccount.studentId);

      if (newStudentId !== selectedAccount.studentId) {
        if (await studentIdExists(newStudentId)) {
          alert("Another account already uses that Student ID.");
          return;
        }
      }

      await updateDoc(docRef, toFirestoreUser(editForm));
      setSelectedId(newStudentId);
      setShowEdit(false);
    } catch (e) {
      console.error("Failed to save changes:", e);
      alert("Failed to save changes. Check console for details.");
    }
  };

  const onConfirmDeposit = async () => {
    if (!selectedAccount) return;
    const amt = parseFloat(depositAmount || "0");
    if (!(amt > 0)) return;

    try {
      // Use the direct document reference using _docId
      const docRef = doc(db, "tbl_User", selectedAccount._docId);
      const newBal = (selectedAccount.balance || 0) + amt;
      
      // Update the balance
      await updateDoc(docRef, { v_StudentBalance: newBal });

      // Add transaction record
      const transactionsCol = collection(db, "tbl_Transactions");
      await addDoc(transactionsCol, {
        v_UserId: selectedAccount._docId,
        v_Type: "income",
        v_Amount: amt,
        v_Balance: newBal,
        v_Timestamp: new Date(),
        v_Store: "Admin Deposit"
      });

      setShowDeposit(false);
      toast.success(`Successfully deposited ${money(amt)} to ${selectedAccount.name}'s account`);
    } catch (e) {
      console.error("Failed to deposit:", e);
      toast.error("Failed to deposit: " + e.message);
    }
  };

  // Inline status change persists immediately
  const onInlineStatusChange = async (acc, newStatus) => {
    try {
      const docRef = await getUserDocRefByStudentId(acc.studentId);
      await updateDoc(docRef, { v_Status: newStatus });
    } catch (e) {
      console.error("Failed to update status:", e);
      alert("Failed to update status. Check console for details.");
    }
  };

  // ---- Conditional rendering (after all hooks) ----
  if (!authState.checked) {
    return (
      <div className="container py-4">
        <h2>Checking admin access…</h2>
        <p className="text-secondary">If this never finishes, open DevTools → Console and share any red errors.</p>
      </div>
    );
  }

  if (authState.error && !authState.ok) {
    return (
      <div className="container py-4">
        <h2>Admin access unavailable</h2>
        <p className="text-danger">{authState.error}</p>
        <p>
          Make sure your <code>firebase.js</code> exports a valid <code>auth</code> and your Firebase
          project is initialized before rendering this page.
        </p>
        <p>
          When ready, try again from the{" "}
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              navigate("/", { replace: true });
            }}
          >
            home page
          </a>.
        </p>
      </div>
    );
  }

  if (!authState.ok) return <Navigate to="/" replace />;

  // ---- Render ----
  return (
    <>
      {/* Header (Navbar) */}
      <nav className="navbar navbar-expand-lg bg-white border-bottom shadow-sm mb-3">
        <div className="container-fluid">
          {/* Left group: Logo + titles */}
          <div className="d-flex align-items-center">
            <span className="me-2 fs-3">💳</span>
            <div className="d-flex flex-column">
              <span className="fw-bold fs-4">Bark Card Admin</span>
              <small className="text-body-secondary">System Management Portal</small>
            </div>
          </div>

          {/* Right group: notifications + admin avatar */}
          <div className="d-flex align-items-center gap-3">
            

            {/* Admin Avatar dropdown */}
            <div className="dropdown">
              <button
                className="rounded-circle fw-bold d-flex justify-content-center align-items-center border-0"
                style={{ width: 40, height: 40, background: "#dc3545", color: "#fff" }}
                data-bs-toggle="dropdown"
                aria-expanded="false"
              >
                A
              </button>

              <ul className="dropdown-menu dropdown-menu-end shadow">
                <li className="px-3 py-2">
                  <div className="fw-semibold text-truncate">Administrator</div>
                  <small className="text-body-secondary text-truncate">{ADMIN_EMAIL}</small>
                </li>
                <li><hr className="dropdown-divider" /></li>
                <li>
                  <button
                    className="dropdown-item fw-semibold text-danger"
                    onClick={handleLogout}
                    disabled={isLoadingAction}
                  >
                    {isLoadingAction ? "Logging out…" : "Log Out"}
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </nav>

      <div className="container">
        {/* Balance Management header */}
        <div className="card mb-3 shadow-sm">
          <div className="card-header d-flex align-items-center gap-2">
            <span>💳</span>
            <span className="fw-semibold">Balance Management</span>
            <span className="badge rounded-pill text-bg-primary ms-auto">Student Accounts: {accountCount}</span>
          </div>
          <div className="card-body">
  {/* Mobile search button */}
  <div className="d-md-none">
    <button
      className="btn btn-primary w-100"
      type="button"
      data-bs-toggle="collapse"
      data-bs-target="#filtersCollapse"
      aria-expanded={filtersOpen}
      aria-controls="filtersCollapse"
      onClick={() => setFiltersOpen(!filtersOpen)}
    >
      🔎 Search
    </button>
  </div>

  {/* Filters (always visible on md+, collapsible on mobile) */}
  <div
    id="filtersCollapse"
    className={`collapse ${filtersOpen ? "show" : ""} d-md-block mt-3 mt-md-0`}
  >
    <h5 className="mb-3 d-none d-md-block">🔎 Filter Users</h5>

    <div className="row g-3">
      <div className="col-md-6">
        <label className="form-label">Status</label>
        <select
          className="form-select"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">Any Status</option>
          <option value="active">Active (Enabled)</option>
          <option value="inactive">Inactive (Disabled)</option>
          <option value="stolen">Stolen Card</option>
          <option value="lost">Lost Card</option>
        </select>
      </div>
      <div className="col-md-6">
        <label className="form-label">Student ID</label>
        <input
          type="text"
          className="form-control"
          value={filterStudentId}
          onChange={(e) => setFilterStudentId(e.target.value)}
          placeholder="e.g., S001"
        />
      </div>
    </div>

    <div className="d-flex gap-2 mt-3">
      <button
        className="btn btn-primary"
        onClick={() => {
          /* filters apply instantly via state */
          /* keep for UX parity */
        }}
      >
        Apply Filters
      </button>
      <button
  className="btn btn-outline-primary btn-reset"
  onClick={() => {
    setFilterStatus("");
    setFilterStudentId("");
    setFiltersOpen(false);
  }}
>
  Reset
</button>

    </div>
  </div>
</div>
</div>

        {/* Accounts + Actions */}
        <div className="row g-3">
          <div className="col-lg-9">
            <div className="card shadow-sm h-100">
              <div className="card-header d-flex align-items-center gap-2">
                <h5 className="mb-0">👥 User Accounts</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: "40px" }}>
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={
                              filteredAccounts.length > 0 &&
                              filteredAccounts.every((acc) => selectedRows.includes(acc.studentId))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                const newSelected = [...selectedRows];
                                filteredAccounts.forEach((acc) => {
                                  if (!newSelected.includes(acc.studentId)) newSelected.push(acc.studentId);
                                });
                                setSelectedRows(newSelected);
                              } else {
                                setSelectedRows(selectedRows.filter((id) => !filteredAccounts.some((acc) => acc.studentId === id)));
                              }
                            }}
                          />
                        </th>
                        <th>Email</th>
                        <th>Student ID</th>
                        <th>Name</th>
                        <th className="text-end">Balance</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAccounts.length === 0 ? (
                        <tr key="no-accounts">
                          <td colSpan={6} className="text-muted text-center py-4">
                            No accounts match the filter criteria
                          </td>
                        </tr>
                      ) : (
                        filteredAccounts.map((acc) => {
                          const isEditingStatus = openStatusEditor === acc.studentId;
                          const rowKey = acc.studentId || acc._docId || `row-${Math.random()}`;
                          return (
                            <tr
                              key={rowKey}
                              onClick={(e) => {
                                if (!e.target.closest('input[type="checkbox"]')) {
                                  setSelectedId(acc.studentId);
                                  // Toggle the checkbox selection
                                  if (selectedRows.includes(acc.studentId)) {
                                    setSelectedRows(selectedRows.filter(id => id !== acc.studentId));
                                  } else {
                                    setSelectedRows([...selectedRows, acc.studentId]);
                                  }
                                }
                              }}
                              style={{ cursor: "pointer", background: acc.studentId === selectedId ? "rgba(13,110,253,.06)" : "transparent" }}
                            >
                              <td onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  className="form-check-input"
                                  checked={selectedRows.includes(acc.studentId)}
                                  onChange={(e) => {
                                    if (e.target.checked) setSelectedRows([...selectedRows, acc.studentId]);
                                    else setSelectedRows(selectedRows.filter((id) => id !== acc.studentId));
                                  }}
                                />
                              </td>
                              <td className="text-truncate" style={{ maxWidth: 240 }}>{acc.email}</td>
                              <td>{acc.studentId}</td>
                              <td className="text-truncate" style={{ maxWidth: 200 }}>{acc.name}</td>
                              <td className={acc.balance >= 0 ? "text-success text-end" : "text-danger text-end"}>
                                {money(acc.balance)}
                              </td>
                              <td
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenStatusEditor(acc.studentId);
                                }}
                                style={{ minWidth: 200 }}
                              >
                                <div className="d-flex align-items-center gap-2">
                                  {!isEditingStatus ? (
                                    <>
                                      <span className={statusBadgeClass(acc.status)}>
                                        {acc.status?.charAt(0).toUpperCase() + (acc.status?.slice(1) || "")}
                                      </span>
                                      {acc.status !== "lost" && acc.status !== "stolen" && acc.status === "inactive" && (
                                        <button
                                          className="btn btn-sm btn-success"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onInlineStatusChange(acc, "active");
                                          }}
                                          title="Activate Account"
                                        >
                                          ✅ Activate
                                        </button>
                                      )}
                                    </>
                                  ) : (
                                    <select
                                      className="form-select"
                                      value={acc.status}
                                      onChange={(e) => onInlineStatusChange(acc, e.target.value)}
                                      onBlur={() => setOpenStatusEditor(null)}
                                      autoFocus
                                    >
                                      <option value="active">Active (Account Enabled)</option>
                                      <option value="inactive">Inactive (Account Disabled)</option>
                                      <option value="stolen">Stolen Card</option>
                                      <option value="lost">Lost Card</option>
                                    </select>
                                  )}
                                </div>
                              </td>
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

          {/* Actions */}
          {/* Actions */}
<div className="col-lg-3">
  <div className="card shadow-sm h-100">
    <div className="card-header">
      <h6 className="mb-0">Actions</h6>
    </div>

    {/* force colored buttons + darker hover */}
    <style>{`
      /* if any old CSS set .btn background to white, override it here */
      .card .btn { color: var(--bs-btn-color); }

      /* Solid colors + darker hover (Bootstrap 5.3 variables) */
      .btn-info {
        --bs-btn-color: #fff;
        --bs-btn-bg: #0dcaf0;
        --bs-btn-border-color: #0dcaf0;
        --bs-btn-hover-bg: #31d2f2;
        --bs-btn-hover-border-color: #25cff2;
        --bs-btn-active-bg: #3dd5f3;
        --bs-btn-active-border-color: #31d2f2;
      }
      .btn-success {
        --bs-btn-color: #fff;
        --bs-btn-bg: #198754;
        --bs-btn-border-color: #198754;
        --bs-btn-hover-bg: #157347;
        --bs-btn-hover-border-color: #146c43;
        --bs-btn-active-bg: #146c43;
        --bs-btn-active-border-color: #13653f;
      }
      .btn-warning {
        --bs-btn-color: #000;
        --bs-btn-bg: #ffc107;
        --bs-btn-border-color: #ffc107;
        --bs-btn-hover-bg: #ffca2c;
        --bs-btn-hover-border-color: #ffc720;
        --bs-btn-active-bg: #ffcd39;
        --bs-btn-active-border-color: #ffc720;
      }
      .btn-secondary {
        --bs-btn-color: #fff;
        --bs-btn-bg: #6c757d;
        --bs-btn-border-color: #6c757d;
        --bs-btn-hover-bg: #5c636a;
        --bs-btn-hover-border-color: #565e64;
        --bs-btn-active-bg: #565e64;
        --bs-btn-active-border-color: #51585e;
      }

      /* Smooth hover */
      .btn { transition: background-color .2s ease, border-color .2s ease, filter .2s ease; }
    `}</style>

    <div className="card-body d-grid gap-2">
      <button
        className="btn btn-info"  /* Changed from outline */
        onClick={() => {
          if (!selectedAccount) return alert("Please select an account from the table first");
          openEditForSelected();
        }}
      >
        ✏️ Edit Account
      </button>

      <button
        className={`btn ${selectedAccount?.status === "active" ? "btn-danger" : "btn-success"}`}
        onClick={() => {
          if (!selectedAccount) return alert("Please select an account from the table first");
          if (selectedAccount.status !== "lost" && selectedAccount.status !== "stolen") {
            onInlineStatusChange(
              selectedAccount,
              selectedAccount.status === "active" ? "inactive" : "active"
            );
          } else {
            alert("Cannot change status of lost, stolen, or expired cards");
          }
        }}
      >
        {selectedAccount?.status === "active" ? "❌ Deactivate Account" : "✅ Activate Account"}
      </button>

      <button
        className="btn btn-success"  /* Changed from outline */
        onClick={() => {
          if (!selectedAccount) return alert("Please select an account from the table first");
          openDepositForSelected();
        }}
      >
        💵 Deposit Money
      </button>

      <button
        className="btn btn-warning"  /* Changed from outline */
        onClick={async () => {
          if (!selectedAccount) return alert("Please select an account from the table first");
          setIsLoadingHistory(true);
          setShowHistory(true);
          
          try {
            const transactionsCol = collection(db, "tbl_Transactions");
            const q = query(
              transactionsCol,
              where("v_UserId", "==", selectedAccount._docId),
              orderBy("v_Timestamp", "desc")
            );
            
            const querySnapshot = await getDocs(q);
            const transactions = querySnapshot.docs.map(doc => {
              const data = doc.data();
              return {
                date: data.v_Timestamp?.toDate().toLocaleString() || new Date().toLocaleString(),
                type: data.v_Type === "income" ? "Deposit" : "Purchase",
                store: data.v_Store || "-",
                amount: data.v_Amount || 0,
                balance: data.v_Balance || 0
              };
            });

            setTransactionHistory(transactions);
          } catch (error) {
            console.error("Error fetching transaction history:", error);
            toast.error("Failed to fetch transaction history");
          } finally {
            setIsLoadingHistory(false);
          }
        }}
      >
        ⏱️ Account History
      </button>

      {selectedAccount && (
        <button
          className="btn btn-secondary"
          onClick={async () => {
            try {
              const txCol = collection(db, "tbl_Transactions");
              const txQuery = query(txCol, where("v_UserId", "==", selectedAccount._docId));
              const txSnap = await getDocs(txQuery);

              let totalIncome = 0;
              let totalExpenses = 0;
              txSnap.forEach((docx) => {
                const tx = docx.data();
                const amount = Number(tx.v_Amount) || 0;
                if (tx.v_Type === "income" || amount > 0) totalIncome += Math.max(0, amount);
                else if (tx.v_Type === "expense" || amount < 0) totalExpenses += Math.abs(amount);
              });

              await updateDoc(doc(db, "tbl_User", selectedAccount._docId), {
                v_StudentTotalIncome: totalIncome,
                v_StudentTotalExpenses: totalExpenses,
              });

              toast.success(
                `Updated totals for ${selectedAccount.name}:\nIncome: ${money(totalIncome)}\nExpenses: ${money(totalExpenses)}`
              );
            } catch (error) {
              console.error("Failed to update totals:", error);
              toast.error("Failed to update totals: " + error.message);
            }
          }}
        >
          🔄 Update Income/Expense Totals
        </button>
      )}
    </div>
  </div>
</div>

        </div>
      </div>

      {/* Create Account Modal */}
      <BSModal
        show={showCreate}
        onClose={() => setShowCreate(false)}
        title={<span>➕ Create New Account</span>}
        footer={
          <>
            <button className="btn btn-light" onClick={() => setShowCreate(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={onCreateAccount}>Create Account</button>
          </>
        }
      >
        <form onSubmit={(e) => e.preventDefault()}>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label">User Email</label>
              <input
                type="email"
                className="form-control"
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Student ID</label>
              <input
                type="text"
                className="form-control"
                value={createForm.studentId}
                onChange={(e) => setCreateForm({ ...createForm, studentId: e.target.value })}
                placeholder="e.g., S001"
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">First Name</label>
              <input
                type="text"
                className="form-control"
                value={createForm.firstName}
                onChange={(e) => setCreateForm({ ...createForm, firstName: e.target.value })}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Last Name</label>
              <input
                type="text"
                className="form-control"
                value={createForm.lastName}
                onChange={(e) => setCreateForm({ ...createForm, lastName: e.target.value })}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Initial Balance</label>
              <input
                type="number"
                step="0.01"
                className="form-control"
                value={createForm.balance}
                onChange={(e) => setCreateForm({ ...createForm, balance: e.target.value })}
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Status</label>
              <select
                className="form-select"
                value={createForm.status}
                onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="stolen">Stolen</option>
                <option value="lost">Lost</option>
              </select>
            </div>
            <div className="col-md-6">
              <label className="form-label">Password</label>
              <div className="input-group">
                <input
                  type={showPassword ? "text" : "password"}
                  className="form-control"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  required
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <div className="col-md-6">
              <label className="form-label">Confirm Password</label>
              <div className="input-group">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  className="form-control"
                  value={createForm.confirmPassword}
                  onChange={(e) => setCreateForm({ ...createForm, confirmPassword: e.target.value })}
                  required
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <div className="col-12">
              <label className="form-label">Role</label>
              <select
                className="form-select"
                value={createForm.role}
                onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
              >
                <option value="Student">Student</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
          </div>
        </form>
      </BSModal>

      {/* Edit Account Modal */}
      <BSModal
        show={showEdit}
        onClose={() => setShowEdit(false)}
        title={<span>✏️ Edit Account</span>}
        footer={
          <>
            <button className="btn btn-light" onClick={() => setShowEdit(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={onSaveEdit}>Save Changes</button>
          </>
        }
      >
        <form onSubmit={(e) => e.preventDefault()}>
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label">User Email</label>
              <input
                type="email"
                className="form-control"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Student ID</label>
              <input
                type="text"
                className="form-control"
                value={editForm.studentId}
                onChange={(e) => setEditForm({ ...editForm, studentId: e.target.value })}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">First Name</label>
              <input
                type="text"
                className="form-control"
                value={editForm.firstName}
                onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Last Name</label>
              <input
                type="text"
                className="form-control"
                value={editForm.lastName}
                onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Balance</label>
              <input
                type="number"
                step="0.01"
                className="form-control"
                value={editForm.balance}
                onChange={(e) => setEditForm({ ...editForm, balance: e.target.value })}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">NFC ID</label>
              <input
                type="text"
                className="form-control"
                value={editForm.nfcId}
                onChange={(e) => setEditForm({ ...editForm, nfcId: e.target.value })}
                placeholder="Enter NFC ID"
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Status</label>
              <select
                className="form-select"
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                required
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="stolen">Stolen</option>
                <option value="lost">Lost</option>
              </select>
            </div>
            <div className="col-12">
              <label className="form-label">Role</label>
              <select
                className="form-select"
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
              >
                <option value="Student">Student</option>
                <option value="Admin">Admin</option>
              </select>
            </div>
          </div>
        </form>
      </BSModal>

      {/* Deposit Money Modal */}
      <BSModal
        show={showDeposit}
        onClose={() => setShowDeposit(false)}
        title={<span>💵 Deposit Money</span>}
        footer={
          <>
            <button className="btn btn-light" onClick={() => setShowDeposit(false)}>Cancel</button>
            <button
              className="btn btn-primary"
              onClick={onConfirmDeposit}
              disabled={!(parseFloat(depositAmount || "0") > 0)}
            >
              Confirm Deposit
            </button>
          </>
        }
      >
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label">Amount to Deposit (₱)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="form-control"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
            />
          </div>
          <div className="col-12">
            {parseFloat(depositAmount || "0") > 0 && selectedAccount ? (
              <div className="alert alert-info" id="depositSummary">
                <p className="mb-1"><strong>Amount:</strong> {money(parseFloat(depositAmount))}</p>
                <p className="mb-0"><strong>New Balance:</strong> {money((selectedAccount?.balance || 0) + (parseFloat(depositAmount) || 0))}</p>
              </div>
            ) : (
              <div className="alert alert-secondary">No deposit amount entered</div>
            )}
          </div>
        </div>
      </BSModal>

      {/* Account History Modal */}
      <BSModal
        show={showHistory}
        onClose={() => setShowHistory(false)}
        title={<span>⏱️ Account History</span>}
        footer={<button className="btn btn-light" onClick={() => setShowHistory(false)}>Close</button>}
        size="modal-lg"
      >
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <div>
            Transaction History for:{" "}
            <strong>{selectedAccount ? `${selectedAccount.name} (${selectedAccount.studentId})` : "-"}</strong>
          </div>
          <div className="ms-auto">
            <span className="badge rounded-pill text-bg-primary">Current Balance: {money(selectedAccount?.balance ?? 0)}</span>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-sm align-middle">
            <thead className="table-light">
              <tr>
                <th>Date</th>
                <th>Transaction</th>
                <th>Store</th>
                <th className="text-end">Amount</th>
                <th className="text-end">Balance</th>
              </tr>
            </thead>
            <tbody>
              {isLoadingHistory ? (
                <tr>
                  <td colSpan="5" className="text-center">Loading transaction history...</td>
                </tr>
              ) : transactionHistory.length === 0 ? (
                <tr>
                  <td colSpan="5" className="text-center">No transactions found</td>
                </tr>
              ) : (
                transactionHistory.map((h, idx) => {
                  const transactionKey = `${h.date}-${h.type}-${idx}`;
                  const pillClass = h.type === "Deposit" ? "badge rounded-pill text-bg-success" : "badge rounded-pill text-bg-danger";
                  return (
                    <tr key={transactionKey}>
                      <td>{h.date}</td>
                      <td><span className={pillClass}>{h.type}</span></td>
                      <td>{h.store}</td>
                      <td className={h.amount >= 0 ? "text-success text-end" : "text-danger text-end"}>
                        {h.amount >= 0 ? `+${money(h.amount)}` : `-${money(Math.abs(h.amount))}`}
                      </td>
                      <td className="text-end">{money(h.balance)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </BSModal>
    </>
  );
}
