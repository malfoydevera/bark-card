import { HashRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import LandingPage_Dashboard from "./landingPage_Dashboard";
import ClientPage_Home from "./clientPage_Home";
import AdminPage_Dashboard from "./adminPage_Dashboard";
import ResetPassword from "./landingPage_ResetPassword";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import LandingPage_Registration from "./landingPage_Registration";
import ErrorBoundary from "./components/ErrorBoundary"; 
import './styles/theme.css'

export default function App() {
  return (
    <Router>
      <ToastContainer
        position="top-center"
        autoClose={3000}
        hideProgressBar
        newestOnTop
        closeOnClick
        pauseOnHover
        draggable
        theme="colored"
      />
      <Routes>
        {/* landing */}
        <Route path="/" element={
          <ErrorBoundary>
            <LandingPage_Dashboard />
          </ErrorBoundary>
        } />

        {/* password reset route */}
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/reset" element={<Navigate to="/reset-password" replace />} />

        {/* client */}
        <Route path="/clientPage_Home" element={<ClientPage_Home />} />
        <Route path="/client" element={<Navigate to="/clientPage_Home" replace />} />

        {/* admin */}
        <Route path="/adminPage_Dashboard" element={<AdminPage_Dashboard />} />
        <Route path="/admin" element={<Navigate to="/adminPage_Dashboard" replace />} />
        
         {/* ✅ NEW: registration page route */}
        <Route path="/register" element={<LandingPage_Registration />} />

        {/* catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}
