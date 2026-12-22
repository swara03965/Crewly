import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import "./index.css";
import { AuthProvider } from "./auth";
import Layout from "./Layout";
import Landing from "./pages/Landing";
import Discover from "./pages/Discover";
import Talent from "./pages/Talent";
import Dashboard, { ManagerDashboard } from "./pages/Dashboard";
import Messages from "./pages/Messages";
import Calendar from "./pages/Calendar";
import Admin from "./pages/Admin";
import ProviderProfile from "./pages/ProviderProfile";
import Listings from "./pages/Listings";
import { About, Contact, Terms, Privacy, Faq } from "./pages/Info";
import { Forgot, Reset } from "./pages/Recovery";
import Settings from "./pages/Settings";
import CreatorProfile from "./pages/CreatorProfile";
import {
  AgencyDashboard,
  AgencyTeam,
  AgencyClients,
  ProviderAgency,
} from "./pages/Agency";
import Notifications from "./pages/Notifications";
import { AcceptInvite, Login, Signup } from "./pages/AuthPages";
const NotFound = () => (
  <section className="mx-auto max-w-3xl px-4 py-24">
    <h1 className="text-8xl">404</h1>
    <p className="mt-4 font-bold">This page left the crew.</p>
    <Link to="/" className="btn mt-6">
      Back home
    </Link>
  </section>
);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Landing />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/talent/:id" element={<Talent />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/manager/dashboard" element={<ManagerDashboard />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/provider/profile" element={<ProviderProfile />} />
            <Route path="/provider/services" element={<Listings />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/forgot-password" element={<Forgot />} />
            <Route path="/reset-password" element={<Reset />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/agency/dashboard" element={<AgencyDashboard />} />
            <Route path="/agency/team" element={<AgencyTeam />} />
            <Route path="/agency/clients" element={<AgencyClients />} />
            <Route path="/provider/agency" element={<ProviderAgency />} />
            <Route path="/creator/profile" element={<CreatorProfile />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/accept-invite" element={<AcceptInvite />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
