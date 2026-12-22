import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { api } from "./api";
import { BRAND } from "./brand";
import { useAuth } from "./auth";

export const Wordmark = () => (
  <Link to="/" className="font-display text-3xl uppercase tracking-tight">
    {BRAND.name}
    <span className="text-pink">*</span>
  </Link>
);

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const loc = useLocation();

  useEffect(() => {
    if (!user) {
      setUnreadMsgs(0);
      setUnreadAlerts(0);
      return;
    }
    let active = true;
    Promise.all([
      api<any[]>("/conversations").catch(() => ({ data: [] })),
      api<any[]>("/notifications").catch(() => ({ data: [] })),
    ]).then(([c, n]) => {
      if (!active) return;
      setUnreadMsgs(
        (c.data || []).reduce((sum, item) => sum + (item.unread || 0), 0),
      );
      setUnreadAlerts((n.data || []).filter((item) => !item.read).length);
    });
    return () => {
      active = false;
    };
  }, [user, loc.pathname]);

  const link = ({ isActive }: { isActive: boolean }) =>
    `font-bold uppercase ${isActive ? "underline decoration-4 decoration-pink underline-offset-4" : ""}`;

  const dashboardPath =
    user?.role === "manager"
      ? "/manager/dashboard"
      : user?.role === "agency"
        ? "/agency/dashboard"
        : user?.role === "admin"
          ? "/admin"
          : "/dashboard";

  const items = (
    <>
      <NavLink to="/discover" className={link} onClick={() => setOpen(false)}>
        Discover
      </NavLink>
      {user ? (
        <>
          <NavLink
            to={dashboardPath}
            className={link}
            onClick={() => setOpen(false)}
          >
            Dashboard
          </NavLink>
          {user.role === "creator" && (
            <NavLink
              to="/creator/profile"
              className={link}
              onClick={() => setOpen(false)}
            >
              Profile
            </NavLink>
          )}
          {user.role === "provider" && (
            <>
              <NavLink
                to="/provider/profile"
                className={link}
                onClick={() => setOpen(false)}
              >
                Profile
              </NavLink>
              <NavLink
                to="/provider/services"
                className={link}
                onClick={() => setOpen(false)}
              >
                Listings
              </NavLink>
              <NavLink
                to="/provider/agency"
                className={link}
                onClick={() => setOpen(false)}
              >
                Agency
              </NavLink>
            </>
          )}
          {user.role === "manager" && (
            <>
              <NavLink to="/discover" className={link} onClick={() => setOpen(false)}>Talent</NavLink>
            </>
          )}
          {user.role === "agency" && (
            <>
              <NavLink
                to="/agency/dashboard"
                className={link}
                onClick={() => setOpen(false)}
              >
                Overview
              </NavLink>
              <NavLink
                to="/agency/team"
                className={link}
                onClick={() => setOpen(false)}
              >
                Team
              </NavLink>
              <NavLink
                to="/agency/clients"
                className={link}
                onClick={() => setOpen(false)}
              >
                Clients
              </NavLink>
            </>
          )}
          {user.role === "admin" && (
            <NavLink
              to="/admin"
              className={link}
              onClick={() => setOpen(false)}
            >
              Admin
            </NavLink>
          )}
          <NavLink
            to="/calendar"
            className={link}
            onClick={() => setOpen(false)}
          >
            Calendar
          </NavLink>
          <NavLink
            to="/messages"
            className={link}
            onClick={() => setOpen(false)}
          >
            Messages{unreadMsgs > 0 ? ` (${unreadMsgs})` : ""}
          </NavLink>
          <NavLink
            to="/notifications"
            className={link}
            onClick={() => setOpen(false)}
          >
            Alerts{unreadAlerts > 0 ? ` (${unreadAlerts})` : ""}
          </NavLink>
          <NavLink
            to="/settings"
            className={link}
            onClick={() => setOpen(false)}
          >
            Settings
          </NavLink>
          <span className="sticker bg-lime">{user.role}</span>
          {user.isDemo && <span className="sticker bg-pink">demo</span>}
          <button className="btn btn-alt" onClick={logout}>
            Log out
          </button>
        </>
      ) : (
        <>
          <NavLink to="/login" className={link} onClick={() => setOpen(false)}>
            Log in
          </NavLink>
          <Link to="/signup" className="btn" onClick={() => setOpen(false)}>
            Join the crew
          </Link>
        </>
      )}
    </>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b-[3px] border-ink bg-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Wordmark />
          <nav className="hidden items-center gap-5 text-sm md:flex">
            {items}
          </nav>
          <button
            className="md:hidden"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && (
          <nav className="flex flex-col gap-4 border-t-[3px] border-ink p-4 md:hidden">
            {items}
          </nav>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t-[3px] border-ink bg-ink text-paper">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-4 py-8">
          <div>
            <div className="font-display text-4xl uppercase">{BRAND.name}</div>
            <p className="mt-1 text-sm opacity-80">{BRAND.tagline}</p>
          </div>
          <nav
            aria-label="Footer"
            className="flex flex-wrap items-end gap-4 text-sm font-bold underline"
          >
            {[
              ["/about", "About"],
              ["/faq", "FAQ"],
              ["/contact", "Contact"],
              ["/terms", "Terms"],
              ["/privacy", "Privacy"],
            ].map(([to, l]) => (
              <Link key={to} to={to}>
                {l}
              </Link>
            ))}
          </nav>
          <p className="max-w-sm self-end text-sm opacity-70">
            All pricing shown in Indian Rupees (₹ INR). Invoices track agreed
            project budgets locally; the calendar is for content planning.
          </p>
        </div>
      </footer>
    </div>
  );
}
