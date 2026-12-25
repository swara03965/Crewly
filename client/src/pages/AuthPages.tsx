import {
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Eye, EyeOff } from "lucide-react";

import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";

import { ApiError, api } from "../api";
import { User, useAuth } from "../auth";

type CrewlyRole = "creator" | "manager" | "agency" | "provider" | "admin";

const dashboardForRole = (role: CrewlyRole) => {
  if (role === "agency") return "/agency/dashboard";
  if (role === "manager") return "/manager/dashboard";
  if (role === "admin") return "/admin";
  return "/dashboard";
};

const safeNext = (next: string | null) =>
  next && next.startsWith("/") && !next.startsWith("//") ? next : "";

const passwordStrength = (password: string) => {
  let score = 0;
  if (password.length >= 10) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  if (score <= 1) return { label: "Weak", color: "bg-pink", width: "w-1/3" };
  if (score < 4) return { label: "Medium", color: "bg-orange", width: "w-2/3" };
  return { label: "Strong", color: "bg-lime", width: "w-full" };
};

function Shell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-md px-4 py-16">
      <div className="card p-6">
        <h1 className="text-5xl">{title}</h1>
        {children}
      </div>
    </section>
  );
}

function useSubmit(fn: () => Promise<User>, nextPath: string) {
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  return {
    err,
    busy,
    submit: async (e: FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setErr(null);

      try {
        const loggedUser = await fn();
        nav(nextPath || dashboardForRole(loggedUser.role));
      } catch (x) {
        setErr(x as ApiError);
      } finally {
        setBusy(false);
      }
    },
  };
}

// Google Identity Services types
type GoogleApi = {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (response: { credential: string }) => void;
      }) => void;

      renderButton: (
        element: HTMLElement,
        options: {
          theme: string;
          size: string;
          width: number;
          text: string;
        },
      ) => void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleApi;
  }

  interface ImportMetaEnv {
    readonly VITE_GOOGLE_CLIENT_ID?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

// Google Sign-In Component
function GoogleSignIn({
  onCredential,
  disabled,
}: {
  onCredential: (credential: string) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId || disabled) return;

    let cancelled = false;
    let attachedScript: HTMLScriptElement | null = null;

    const renderGoogleButton = () => {
      if (cancelled || !window.google || !ref.current) return;

      ref.current.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (!cancelled && response.credential) {
            onCredential(response.credential);
          }
        },
      });

      window.google.accounts.id.renderButton(ref.current, {
        theme: "outline",
        size: "large",
        width: 360,
        text: "continue_with",
      });
    };

    if (window.google) {
      renderGoogleButton();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src="https://accounts.google.com/gsi/client"]',
      );

      if (existingScript) {
        attachedScript = existingScript;
        existingScript.addEventListener("load", renderGoogleButton);
      } else {
        const script = document.createElement("script");
        attachedScript = script;
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.addEventListener("load", renderGoogleButton);

        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      attachedScript?.removeEventListener("load", renderGoogleButton);
    };
  }, [clientId, disabled, onCredential]);

  if (!clientId) return null;

  return <div ref={ref} className="mt-5 flex min-h-10 justify-center" />;
}

// Error Component
const Err = ({ e }: { e: ApiError | null }) =>
  e ? (
    <div
      role="alert"
      className="mt-4 border-[3px] border-ink bg-pink p-3 text-sm font-bold"
    >
      {e.message}

      {e.details?.map((d) => (
        <div key={d.path}>
          {d.path}: {d.message}
        </div>
      ))}
    </div>
  ) : null;

function GoogleRoleChoice({
  pendingGoogle,
  googleBusy,
  googleErr,
  onPick,
}: {
  pendingGoogle: { credential: string; name: string; email: string };
  googleBusy: boolean;
  googleErr: ApiError | null;
  onPick: (role: "creator" | "manager" | "agency" | "provider") => void;
}) {
  return (
    <Shell title="Choose your crew">
      <p className="mt-4 font-medium">
        Welcome, {pendingGoogle.name}. Choose how you’ll use Crewly with{" "}
        {pendingGoogle.email}.
      </p>
      <div className="mt-6 grid gap-3">
        {(
          [
            [
              "creator",
              "Creator",
              "Discover talent and manage your creator work.",
            ],
            [
              "manager",
              "Manager",
              "Coordinate creators, clients, and campaign tasks.",
            ],
            [
              "agency",
              "Agency",
              "Run an agency workspace and manage your team.",
            ],
            [
              "provider",
              "Service provider",
              "Showcase your services and receive work requests.",
            ],
          ] as const
        ).map(([role, title, description]) => (
          <button
            key={role}
            type="button"
            className="card p-4 text-left transition-transform hover:-translate-y-1"
            disabled={googleBusy}
            onClick={() => onPick(role)}
          >
            <span className="font-display text-3xl uppercase">
              {googleBusy ? "Saving…" : title}
            </span>
            <span className="mt-1 block text-sm font-medium">
              {description}
            </span>
          </button>
        ))}
      </div>
      <Err e={googleErr} />
    </Shell>
  );
}

// Login Page
export function Login() {
  const { login, googleLogin, completeGoogleSignup, user } = useAuth();
  const [params] = useSearchParams();
  const nextPath = safeNext(params.get("next"));

  const nav = useNavigate();

  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);

  const { err, busy, submit } = useSubmit(() => login(email, pw), nextPath);

  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleErr, setGoogleErr] = useState<ApiError | null>(null);
  const [pendingGoogle, setPendingGoogle] = useState<{
    credential: string;
    name: string;
    email: string;
  } | null>(null);

  const onGoogle = useCallback(
    async (credential: string) => {
      setGoogleBusy(true);
      setGoogleErr(null);

      try {
        const result = await googleLogin(credential);
        if (result.needsRoleSelection && result.googleProfile) {
          setPendingGoogle({ credential, ...result.googleProfile });
        } else if (result.user) {
          nav(nextPath || dashboardForRole(result.user.role));
        }
      } catch (e) {
        setGoogleErr(e as ApiError);
      } finally {
        setGoogleBusy(false);
      }
    },
    [googleLogin, nav, nextPath],
  );

  if (user) {
    return <Navigate to={nextPath || dashboardForRole(user.role)} replace />;
  }

  if (pendingGoogle) {
    return (
      <GoogleRoleChoice
        pendingGoogle={pendingGoogle}
        googleBusy={googleBusy}
        googleErr={googleErr}
        onPick={async (role) => {
          setGoogleBusy(true);
          setGoogleErr(null);
          try {
            await completeGoogleSignup(pendingGoogle.credential, role);
            nav(nextPath || dashboardForRole(role));
          } catch (e) {
            setGoogleErr(e as ApiError);
          } finally {
            setGoogleBusy(false);
          }
        }}
      />
    );
  }

  return (
    <Shell title="Log in">
      <form onSubmit={submit} className="mt-4 space-y-4">
        <label className="block font-bold">
          Email
          <input
            type="email"
            required
            className="input mt-1"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>

        <label className="block font-bold">
          Password
          <div className="relative mt-1">
            <input
              type={showPw ? "text" : "password"}
              required
              className="input pr-12"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="current-password"
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2"
              aria-label={showPw ? "Hide password" : "Show password"}
              onClick={() => setShowPw(!showPw)}
            >
              {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
        </label>

        <Err e={err} />

        <button className="btn w-full" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>

      {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
        <div className="mt-5 border-t-2 border-ink pt-5">
          <p className="text-center text-sm font-bold">
            Or continue securely with Google
          </p>

          <GoogleSignIn
            onCredential={onGoogle}
            disabled={busy || googleBusy}
          />

          <Err e={googleErr} />
        </div>
      )}

      <p className="mt-4 text-sm">
        <Link className="font-bold underline" to="/forgot-password">
          Forgot password?
        </Link>
      </p>

      <p className="mt-2 text-sm">
        New here?{" "}
        <Link
          className="font-bold underline"
          to={nextPath ? `/signup?next=${encodeURIComponent(nextPath)}` : "/signup"}
        >
          Create an account
        </Link>
      </p>
    </Shell>
  );
}

// Signup Page
export function Signup() {
  const { signup, googleLogin, completeGoogleSignup, user } = useAuth();
  const [params] = useSearchParams();
  const nextPath = safeNext(params.get("next"));
  const nav = useNavigate();

  const [f, setF] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "creator",
  });

  const { err, busy, submit } = useSubmit(async () => {
    if (f.password !== f.confirmPassword) {
      throw new ApiError("Passwords do not match.");
    }
    const { confirmPassword: _confirmPassword, ...payload } = f;
    return signup(payload);
  }, nextPath);

  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleErr, setGoogleErr] = useState<ApiError | null>(null);
  const [pendingGoogle, setPendingGoogle] = useState<{
    credential: string;
    name: string;
    email: string;
  } | null>(null);

  const onGoogle = useCallback(
    async (credential: string) => {
      setGoogleBusy(true);
      setGoogleErr(null);

      try {
        const result = await googleLogin(credential);
        if (result.needsRoleSelection && result.googleProfile) {
          setPendingGoogle({ credential, ...result.googleProfile });
        } else if (result.user) {
          nav(nextPath || dashboardForRole(result.user.role));
        }
      } catch (e) {
        setGoogleErr(e as ApiError);
      } finally {
        setGoogleBusy(false);
      }
    },
    [googleLogin, nav, nextPath],
  );

  const up = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const mismatch =
    f.confirmPassword.length > 0 && f.password !== f.confirmPassword;
  const strength = passwordStrength(f.password);

  if (user) {
    return <Navigate to={nextPath || dashboardForRole(user.role)} replace />;
  }

  if (pendingGoogle) {
    return (
      <GoogleRoleChoice
        pendingGoogle={pendingGoogle}
        googleBusy={googleBusy}
        googleErr={googleErr}
        onPick={async (role) => {
          setGoogleBusy(true);
          setGoogleErr(null);
          try {
            await completeGoogleSignup(pendingGoogle.credential, role);
            nav(nextPath || dashboardForRole(role));
          } catch (e) {
            setGoogleErr(e as ApiError);
          } finally {
            setGoogleBusy(false);
          }
        }}
      />
    );
  }

  return (
    <Shell title="Join the crew">
      <form onSubmit={submit} className="mt-4 space-y-4">
        <label className="block font-bold">
          Name
          <input
            required
            minLength={2}
            className="input mt-1"
            value={f.name}
            onChange={up("name")}
            autoComplete="name"
          />
        </label>

        <label className="block font-bold">
          Email
          <input
            type="email"
            required
            className="input mt-1"
            value={f.email}
            onChange={up("email")}
            autoComplete="email"
          />
        </label>

        <label className="block font-bold">
          Password (10+ characters)
          <div className="relative mt-1">
            <input
              type={showPassword ? "text" : "password"}
              required
              minLength={10}
              className="input pr-12"
              value={f.password}
              onChange={up("password")}
              autoComplete="new-password"
              aria-describedby="password-strength"
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          <div id="password-strength" className="mt-2" aria-live="polite">
            <div className="h-2 w-full border-2 border-ink bg-paper">
              <div className={`h-full ${strength.color} ${strength.width}`} />
            </div>
            <p className="mt-1 text-xs font-bold">
              Password strength: {strength.label}
            </p>
          </div>
        </label>

        <label className="block font-bold">
          Confirm Password
          <div className="relative mt-1">
            <input
              type={showConfirmPassword ? "text" : "password"}
              required
              minLength={10}
              className={`input pr-12 ${mismatch ? "border-pink" : ""}`}
              value={f.confirmPassword}
              onChange={up("confirmPassword")}
              autoComplete="new-password"
              aria-invalid={mismatch}
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2"
              aria-label={
                showConfirmPassword
                  ? "Hide confirm password"
                  : "Show confirm password"
              }
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            >
              {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          {mismatch && (
            <p role="alert" className="mt-1 text-sm font-bold text-pink">
              Passwords do not match.
            </p>
          )}
        </label>

        <label className="block font-bold">
          I am a…
          <select className="input mt-1" value={f.role} onChange={up("role")}>
            <option value="creator">Creator</option>
            <option value="manager">Manager</option>
            <option value="provider">Service provider</option>
            <option value="agency">Agency</option>
          </select>
        </label>

        <Err e={err} />

        <button className="btn w-full" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </button>
      </form>

      {import.meta.env.VITE_GOOGLE_CLIENT_ID && (
        <div className="mt-5 border-t-2 border-ink pt-5">
          <p className="text-center text-sm font-bold">
            Or sign up with Google
          </p>

          <GoogleSignIn
            onCredential={onGoogle}
            disabled={busy || googleBusy}
          />

          <Err e={googleErr} />
        </div>
      )}

      <p className="mt-4 text-sm">
        Already have an account?{" "}
        <Link
          className="font-bold underline"
          to={nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"}
        >
          Log in
        </Link>
      </p>
    </Shell>
  );
}

export function AcceptInvite() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [message, setMessage] = useState("");
  const token = params.get("token") || "";
  const returnUrl = `/accept-invite?token=${encodeURIComponent(token)}`;

  const accept = async () => {
    setState("busy");
    try {
      await api("/invitations/accept", { method: "POST", body: { token } });
      setMessage("Invitation accepted. Your workspace access is ready.");
      setState("done");
    } catch (e: any) {
      setMessage(e.message);
      setState("idle");
    }
  };

  return (
    <Shell title="Join the crew">
      {!user ? (
        <div className="mt-4 space-y-4">
          <p className="font-medium">
            Log in or create an account with the invited email address to accept
            this invitation.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              className="btn"
              to={`/login?next=${encodeURIComponent(returnUrl)}`}
            >
              Log in
            </Link>
            <Link
              className="btn btn-alt"
              to={`/signup?next=${encodeURIComponent(returnUrl)}`}
            >
              Create account
            </Link>
          </div>
        </div>
      ) : state === "done" ? (
        <div className="mt-4 space-y-4">
          <p className="card bg-lime p-4 font-bold">{message}</p>
          <Link className="btn w-full" to={dashboardForRole(user.role)}>
            Go to dashboard
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-4 font-medium">
            You are accepting an agency workspace invitation for {user.email}.
          </p>
          {message && (
            <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
              {message}
            </p>
          )}
          <button
            className="btn mt-5 w-full"
            disabled={state === "busy" || !token}
            onClick={accept}
          >
            {state === "busy" ? "Accepting…" : "Accept invitation"}
          </button>
        </>
      )}
    </Shell>
  );
}
