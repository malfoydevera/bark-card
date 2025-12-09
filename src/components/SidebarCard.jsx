// SidebarCard.jsx
import React, { useState } from "react";

function SidebarCard({
  initials,
  fullName,
  course,
  studentId,
  startDeactivate,
  sendingDeact,
  showAllTransactions,
  setShowAllTransactions,
}) {
  const [showFAQs, setShowFAQs] = useState(false);
  const [showSupport, setShowSupport] = useState(false);

  const MAX_MSG_LEN = 2000;

  const [supportForm, setSupportForm] = useState({
    email: "",
    serviceType: "",
    issueCategory: "",
    atStore: "",
    orderId: "",
    subject: "",
    message: "",
    files: [],
  });

  const SERVICE_TYPES = [
    "Account",
    "Card/Reload",
    "Payment/Refund",
    "Technical",
    "Others",
  ];

  const ISSUE_CATEGORIES = [
    "Login/Access",
    "Wrong Charge",
    "Missing Reload",
    "Card Lost/Stolen",
    "Bug/Crash",
    "Others",
  ];

  const onSupportChange = (field) => (e) =>
    setSupportForm((f) => ({ ...f, [field]: e.target.value }));

  const onSupportFiles = (e) =>
    setSupportForm((f) => ({ ...f, files: Array.from(e.target.files || []) }));

  const isSupportValid =
    /\S+@\S+\.\S+/.test(supportForm.email) &&
    supportForm.serviceType &&
    supportForm.issueCategory &&
    supportForm.atStore &&
    supportForm.subject.trim().length > 0 &&
    supportForm.message.trim().length > 0;

  const submitSupport = (e) => {
    e.preventDefault();
    if (!isSupportValid) return;
    console.log("Support payload:", supportForm);
    alert("Thanks! We’ll get back to you in 1–2 working days via email.");
    setShowSupport(false);
    setSupportForm({
      email: "",
      serviceType: "",
      issueCategory: "",
      atStore: "",
      orderId: "",
      subject: "",
      message: "",
      files: [],
    });
  };

  return (
    <>
      <div className="card shadow-sm overflow-hidden">
        {/* Top: Student summary */}
        <div className="bg-primary bg-gradient text-white p-3">
          <div className="d-flex align-items-center">
            <div
              className="rounded d-flex align-items-center justify-content-center me-3 fw-bold"
              style={{ width: 56, height: 56, background: "rgba(255,255,255,.15)" }}
            >
              {initials}
            </div>
            <div>
              <div className="fw-semibold">{fullName || "Student User"}</div>
              <div className="mt-2 px-2 py-1 bg-white bg-opacity-10 rounded">
                <strong className="text-white">Student ID:</strong>{" "}
                <span className="text-warning">{studentId}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom: Quick Actions */}
        <div className="bg-white p-3">
          <div className="d-flex align-items-center justify-content-between mb-2">
            <span className="small text-body-secondary">Quick Actions</span>
          </div>

          <div className="d-grid gap-2">
            {/* 🟡 FAQs */}
            <button
              className="btn qa-faq d-flex align-items-center justify-content-center"
              onClick={() => setShowFAQs(true)}
            >
              <span className="me-2">❓</span> FAQs
            </button>

            {/* 🔵 Customer Support */}
            <button
              className="btn qa-support d-flex align-items-center justify-content-center"
              onClick={() => setShowSupport(true)}
            >
              <span className="me-2">👩🏻‍💻</span> Customer Service
            </button>

            {/* 🔴 Deactivate */}
            <button
              className="btn qa-deactivate d-flex align-items-center justify-content-center"
              onClick={startDeactivate}
              disabled={sendingDeact}
              title="Deactivate account (OTP required)"
            >
              👤 {sendingDeact ? "Sending OTP…" : "Deactivate Account"}
            </button>

            {/* 🟢 Transactions */}
            <button
              className="btn qa-transactions d-flex align-items-center justify-content-center"
              onClick={() => setShowAllTransactions((p) => !p)}
              aria-expanded={showAllTransactions}
            >
              <span className="me-2">💸</span>
              {showAllTransactions ? "Hide Transactions" : "Transactions"}
            </button>
          </div>
        </div>
      </div>

      {/* ========================= FAQs Modal ========================= */}
      {showFAQs && (
        <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
          <div className="modal-backdrop fade show" onClick={() => setShowFAQs(false)} />
          <div className="modal-dialog modal-dialog-scrollable modal-lg">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">❓ Frequently Asked Questions</h5>
                <button type="button" className="btn-close" onClick={() => setShowFAQs(false)} />
              </div>
              <div className="modal-body">
                <div className="accordion" id="faqAccordion">
                  <div className="accordion-item">
                    <h2 className="accordion-header">
                      <button className="accordion-button" type="button" data-bs-toggle="collapse" data-bs-target="#faq1">
                        How do I reload my Bark Card?
                      </button>
                    </h2>
                    <div id="faq1" className="accordion-collapse collapse show" data-bs-parent="#faqAccordion">
                      <div className="accordion-body">
                        Message the Bark Card admin at <b>barkcard.adm1n@gmail.com</b> to reload your card. You can
                        pay via cash or online transfer.
                      </div>
                    </div>
                  </div>

                  <div className="accordion-item">
                    <h2 className="accordion-header">
                      <button className="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#faq2">
                        What should I do if I lose my card?
                      </button>
                    </h2>
                    <div id="faq2" className="accordion-collapse collapse" data-bs-parent="#faqAccordion">
                      <div className="accordion-body">
                        Immediately report the loss to the Bark Card admin to prevent unauthorized use.
                        A replacement card can be issued for a minimal fee.
                      </div>
                    </div>
                  </div>

                  <div className="accordion-item">
                    <h2 className="accordion-header">
                      <button className="accordion-button collapsed" type="button" data-bs-toggle="collapse" data-bs-target="#faq3">
                        Where can I use my Bark Card?
                      </button>
                    </h2>
                    <div id="faq3" className="accordion-collapse collapse" data-bs-parent="#faqAccordion">
                      <div className="accordion-body">
                        You can use your Bark Card at selected campus establishments, including cafeterias and Bulldog
                        Exchange.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowFAQs(false)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================= Customer Support Modal ========================= */}
      {showSupport && (
        <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
          <div className="modal-backdrop fade show" onClick={() => setShowSupport(false)} />
          <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content">
              <div className="modal-header border-0">
                <h5 className="modal-title fw-bold">Customer Support</h5>
                <button type="button" className="btn-close ms-auto" onClick={() => setShowSupport(false)} />
              </div>

              <div className="modal-body pt-0">
                <form onSubmit={submitSupport} className="d-grid gap-3">
                  <div>
                    <label className="form-label fw-semibold">Email address <span className="text-danger">*</span></label>
                    <input
                      type="email"
                      className="form-control"
                      placeholder="Enter email address"
                      value={supportForm.email}
                      onChange={onSupportChange("email")}
                      required
                    />
                  </div>

                  <div>
                    <label className="form-label fw-semibold">Service Type <span className="text-danger">*</span></label>
                    <select className="form-select" value={supportForm.serviceType} onChange={onSupportChange("serviceType")} required>
                      <option value="">Select service type</option>
                      {SERVICE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="form-label fw-semibold">Issue Category <span className="text-danger">*</span></label>
                    <select className="form-select" value={supportForm.issueCategory} onChange={onSupportChange("issueCategory")} required>
                      <option value="">Select issue category</option>
                      {ISSUE_CATEGORIES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="form-label fw-semibold">Are you currently at the merchant's store?</label>
                    <select className="form-select" value={supportForm.atStore} onChange={onSupportChange("atStore")} required>
                      <option value="">Yes/No</option>
                      <option value="Yes">Yes</option>
                      <option value="No">No</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label fw-semibold">Select Order</label>
                    <select className="form-select" value={supportForm.orderId} onChange={onSupportChange("orderId")}>
                      <option value="">Select order you need help with</option>
                      <option value="ORD-001">ORD-001 • Cafeteria</option>
                      <option value="ORD-002">ORD-002 • Bulldog Exchange</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label fw-semibold">Subject</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Enter subject"
                      value={supportForm.subject}
                      onChange={onSupportChange("subject")}
                      required
                    />
                  </div>

                  <div>
                    <label className="form-label fw-semibold">Message <span className="text-danger">*</span></label>
                    <textarea
                      className="form-control"
                      rows={4}
                      placeholder="Describe your issue in detail"
                      value={supportForm.message}
                      onChange={(e) =>
                        setSupportForm((f) => ({ ...f, message: e.target.value.slice(0, MAX_MSG_LEN) }))
                      }
                      required
                    />
                    <div className="text-end small text-secondary">
                      {supportForm.message.length}/{MAX_MSG_LEN}
                    </div>
                  </div>
                </form>
              </div>

              <div className="modal-footer border-0">
                <button type="button" className="btn btn-light" onClick={() => setShowSupport(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  onClick={submitSupport}
                  disabled={!isSupportValid}
                >
                  Submit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default SidebarCard;
