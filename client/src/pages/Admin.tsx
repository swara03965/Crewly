import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";

import { api } from "../api";
import { useAuth } from "../auth";
import { SERVICES, formatINR } from "../brand";

const TABS = [
  "Overview",
  "Providers",
  "Reports",
  "Users",
  "Inbox",
  "Audit",
] as const;

export default function Admin() {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    setData(null);
    const p = {
      Overview: "/admin/metrics",
      Providers: "/admin/providers",
      Reports: "/admin/reports",
      Users: "/admin/users",
      Inbox: "/admin/contact",
      Audit: "/admin/audit",
    }[tab];

    api(p)
      .then((r) => setData(r.data))
      .catch((e) => setErr(e.message));
  }, [tab]);

  useEffect(() => {
    if (user?.role === "admin") load();
  }, [user, load]);

  if (loading) return <div className="skeleton m-8 h-40" />;
  if (user?.role !== "admin") return <Navigate to="/" replace />;

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setErr("");
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-6xl">Admin</h1>

      <div className="mt-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={t === tab}
            className={`btn ${t === tab ? "" : "btn-alt"}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {err && (
        <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
          {err}
        </p>
      )}

      {!data ? (
        <div className="skeleton mt-6 h-32" />
      ) : (
        <div className="mt-6">
          {tab === "Overview" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="card p-4">
                <h2 className="text-2xl">Users</h2>
                {Object.entries(data.users).map(([k, v]) => (
                  <p key={k} className="font-bold">
                    {k}: {String(v)}
                  </p>
                ))}
              </div>

              <div className="card p-4">
                <h2 className="text-2xl">Projects</h2>
                {Object.entries(data.projects).map(([k, v]) => (
                  <p key={k} className="font-bold">
                    {k}: {String(v)}
                  </p>
                ))}
              </div>

              <div className="card bg-lime p-4">
                <h2 className="text-2xl">Moderation</h2>
                <p className="font-bold">Open reports: {data.openReports}</p>
                <p className="font-bold">Reviews: {data.reviews}</p>
              </div>
            </div>
          )}

          {tab === "Providers" &&
            (data.length === 0 ? (
              <div className="card p-6 font-bold">No provider profiles.</div>
            ) : (
              data.map((p: any) => (
                <div
                  key={p._id}
                  className="card mb-3 flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="text-lg">{p.user?.name}</b>
                      <span
                        className={`sticker ${p.verified ? "bg-lime" : "bg-paper"}`}
                      >
                        {p.verified ? "Verified" : "Unverified"}
                      </span>
                      <span
                        className={`sticker ${p.published ? "bg-lime" : "bg-orange"}`}
                      >
                        {p.published ? "Published" : "Hidden"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold">
                      {p.headline || "No headline"} · {formatINR(p.priceMin)}–
                      {formatINR(p.priceMax)}
                    </p>
                    <p className="text-xs">
                      {(p.services || [])
                        .map((s: string) => SERVICES[s] || s)
                        .join(", ") || "No services selected"}{" "}
                      · {p.user?.email}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="btn"
                      onClick={() =>
                        run(() =>
                          api(`/admin/providers/${p._id}/verify`, {
                            method: "PATCH",
                            body: { verified: !p.verified },
                          }),
                        )
                      }
                    >
                      {p.verified ? "Unverify" : "Verify"}
                    </button>
                    <button
                      className="btn btn-alt"
                      onClick={() =>
                        run(() =>
                          api(`/admin/providers/${p._id}/published`, {
                            method: "PATCH",
                            body: { published: !p.published },
                          }),
                        )
                      }
                    >
                      {p.published ? "Hide" : "Publish"}
                    </button>
                  </div>
                </div>
              ))
            ))}

          {tab === "Reports" &&
            (data.length === 0 ? (
              <div className="card p-6 font-bold">No open reports.</div>
            ) : (
              data.map((x: any) => (
                <div key={x._id} className="card mb-4 p-4">
                  <div className="flex justify-between">
                    <b>
                      {x.targetType} · {x.reason}
                    </b>
                    <span className="sticker bg-orange">{x.status}</span>
                  </div>

                  <p className="text-sm">
                    Reported by {x.reporter?.name}. {x.details}
                  </p>
                  <p className="mt-1 font-medium">
                    {x.targetType === "provider"
                      ? `Profile: ${x.target?.user?.name ?? "?"} — ${x.target?.headline ?? ""}`
                      : `Review: ${x.target?.rating}★ ${x.target?.comment ?? "(removed)"}`}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="btn"
                      onClick={() =>
                        run(() =>
                          api(`/admin/reports/${x._id}`, {
                            method: "PATCH",
                            body: { status: "resolved" },
                          }),
                        )
                      }
                    >
                      Resolve
                    </button>

                    <button
                      className="btn btn-alt"
                      onClick={() =>
                        run(() =>
                          api(`/admin/reports/${x._id}`, {
                            method: "PATCH",
                            body: { status: "dismissed" },
                          }),
                        )
                      }
                    >
                      Dismiss
                    </button>

                    {x.targetType === "review" && x.target && (
                      <button
                        className="btn btn-dark"
                        onClick={() =>
                          confirm("Remove this review permanently?") &&
                          run(() =>
                            api(`/admin/reviews/${x.targetId}`, {
                              method: "DELETE",
                            }),
                          )
                        }
                      >
                        Remove review
                      </button>
                    )}

                    {x.targetType === "provider" && x.target && (
                      <button
                        className="btn btn-dark"
                        onClick={() =>
                          confirm("Hide this profile from discovery?") &&
                          run(() =>
                            api(`/admin/providers/${x.targetId}/published`, {
                              method: "PATCH",
                              body: { published: false },
                            }),
                          )
                        }
                      >
                        Hide profile
                      </button>
                    )}
                  </div>
                </div>
              ))
            ))}

          {tab === "Users" &&
            data.map((u: any) => (
              <div
                key={u.id}
                className="card mb-3 flex flex-wrap items-center justify-between gap-2 p-3"
              >
                <div className="flex flex-wrap items-center gap-2 font-bold">
                  <span>
                    {u.name} · {u.email} · {u.role}
                  </span>
                  <span
                    className={`sticker ${u.status === "active" ? "bg-lime" : "bg-pink"}`}
                  >
                    {u.status}
                  </span>
                </div>

                {u.role !== "admin" && (
                  <button
                    className="btn btn-alt"
                    onClick={() =>
                      confirm(
                        `${u.status === "active" ? "Suspend" : "Reactivate"} ${u.name}?`,
                      ) &&
                      run(() =>
                        api(`/admin/users/${u.id}/status`, {
                          method: "PATCH",
                          body: {
                            status:
                              u.status === "active" ? "suspended" : "active",
                          },
                        }),
                      )
                    }
                  >
                    {u.status === "active" ? "Suspend" : "Reactivate"}
                  </button>
                )}
              </div>
            ))}

          {tab === "Inbox" &&
            (data.length === 0 ? (
              <div className="card p-6 font-bold">No contact messages.</div>
            ) : (
              data.map((m: any) => (
                <div key={m._id} className="card mb-3 p-3">
                  <b>{m.name}</b> · {m.email} ·{" "}
                  {new Date(m.createdAt).toLocaleString()}
                  <p className="mt-1 whitespace-pre-wrap">{m.message}</p>
                </div>
              ))
            ))}

          {tab === "Audit" &&
            (data.length === 0 ? (
              <div className="card p-6 font-bold">No admin actions yet.</div>
            ) : (
              data.map((a: any) => (
                <div key={a._id} className="card mb-2 p-3 text-sm">
                  <b>{a.action}</b> by {a.actor?.name} on {a.targetType}{" "}
                  {a.targetId} · {new Date(a.createdAt).toLocaleString()}
                </div>
              ))
            ))}
        </div>
      )}
    </section>
  );
}
