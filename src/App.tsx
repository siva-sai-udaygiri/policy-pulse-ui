import { NavLink, Route, Routes } from "react-router-dom";
import "./App.css";
import DashboardPage from "./pages/DashboardPage";
import PoliciesPage from "./pages/PoliciesPage";
import CustomersPage from "./pages/CustomersPage";
import BillingPage from "./pages/BillingPage";
import NotificationsPage from "./pages/NotificationsPage";
import NotFoundPage from "./pages/NotFoundPage";
import ApiDemoPage from "./pages/ApiDemoPage";

const links = [
  ["/", "Overview"],
  ["/policies", "Policies"],
  ["/customers", "Customers"],
  ["/billing", "Billing"],
  ["/notifications", "Notifications"],
];

export default function App() {
  return (
    <div className="appShell">
      <a className="skipLink" href="#main">
        Skip to content
      </a>
      <header className="appHeader">
        <NavLink className="brand" to="/" aria-label="Policy Pulse home">
          <span className="brandMark" aria-hidden="true">
            P
          </span>
          <span>
            Policy Pulse<small>Policy operations workspace</small>
          </span>
        </NavLink>
        <span className="headerMeta">Coverage. Customers. Confidence.</span>
      </header>
      <nav className="nav" aria-label="Main navigation">
        {links.map(([to, label]) => (
          <NavLink
            to={to}
            end={to === "/"}
            key={to}
            className={({ isActive }) => `navLink${isActive ? " active" : ""}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <main className="appMain" id="main">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/policies" element={<PoliciesPage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/billing" element={<BillingPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/api-demo" element={<ApiDemoPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <footer className="appFooter">
        <span>Policy Pulse</span>
        <NavLink to="/api-demo">Connection diagnostics</NavLink>
      </footer>
    </div>
  );
}
