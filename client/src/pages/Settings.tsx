import { FormEvent, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
export default function Settings() {
  const { user, loading, refreshUser } = useAuth();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [prefs, setPrefs] = useState<any>(null);
  useEffect(() => {
    if (user)
      api("/auth/prefs")
        .then((r) => setPrefs(r.data))
        .catch(() => {});
  }, [user]);
  if (loading) return <div className="skeleton m-8 h-40" />;
  if (!user) return <Navigate to="/login" replace />;
  const submit =
    (
      path: string,
      method: string,
      build: (f: FormData) => object,
      okText: string,
      onOk?: () => Promise<void> | void,
    ) =>
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const el = e.currentTarget;
      try {
        await api(path, { method, body: build(new FormData(el)) });
        if (onOk) await onOk();
        setMsg({ ok: true, t: okText });
        el.reset();
      } catch (x: any) {
        setMsg({
          ok: false,
          t:
            x.message +
            (x.details
              ? ": " + x.details.map((d: any) => d.message).join(", ")
              : ""),
        });
      }
    };
  return (
    <section className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-6xl">Settings</h1>
      <p className="mt-2 font-bold">
        {user.email} · {user.role}
      </p>
      {msg && (
        <p
          role={msg.ok ? "status" : "alert"}
          className={`card mt-4 p-3 font-bold ${msg.ok ? "bg-lime" : "bg-pink"}`}
        >
          {msg.t}
        </p>
      )}
      <form
        onSubmit={submit(
          "/auth/me",
          "PATCH",
          (f) => ({ name: f.get("name") }),
          "Name updated.",
          refreshUser,
        )}
        className="card mt-6 space-y-3 p-4"
      >
        <h2 className="text-3xl">Display name</h2>
        <input
          name="name"
          required
          minLength={2}
          defaultValue={user.name}
          aria-label="Display name"
          className="input"
        />
        <button className="btn">Save</button>
      </form>
      <form
        onSubmit={submit(
          "/auth/change-password",
          "POST",
          (f) => ({ current: f.get("current"), next: f.get("next") }),
          "Password changed.",
        )}
        className="card mt-6 space-y-3 p-4"
      >
        <h2 className="text-3xl">Change password</h2>
        <input
          name="current"
          type="password"
          required
          placeholder="Current password"
          aria-label="Current password"
          autoComplete="current-password"
          className="input"
        />
        <input
          name="next"
          type="password"
          required
          minLength={10}
          placeholder="New password (10+ characters)"
          aria-label="New password"
          autoComplete="new-password"
          className="input"
        />
        <button className="btn">Change</button>
      </form>
      <fieldset className="card mt-6 space-y-2 p-4">
        <legend className="px-1 text-3xl font-display uppercase">
          In-app notifications
        </legend>
        {!prefs ? (
          <div className="skeleton h-16" />
        ) : (
          (["messages", "projects", "invoices"] as const).map((k) => (
            <label key={k} className="flex gap-2 font-bold capitalize">
              <input
                type="checkbox"
                checked={prefs[k]}
                onChange={async (e) => {
                  const v = e.target.checked;
                  try {
                    const r = await api("/auth/prefs", {
                      method: "PATCH",
                      body: { [k]: v },
                    });
                    setPrefs(r.data);
                  } catch (x: any) {
                    setMsg({ ok: false, t: x.message });
                  }
                }}
              />
              {k}
            </label>
          ))
        )}
        <p className="text-sm">
          Applies to in-app notifications only. Email notifications are not
          implemented.
        </p>
      </fieldset>
    </section>
  );
}
