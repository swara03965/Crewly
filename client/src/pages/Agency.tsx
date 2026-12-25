import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";

import { api } from "../api";
import { useAuth } from "../auth";
import { formatINR } from "../brand";

const msg = (x: any) =>
  x.message +
  (x.details
    ? ": " + x.details.map((d: any) => `${d.path} ${d.message}`).join(", ")
    : "");

function Guard({
  role,
  children,
}: {
  role: string | string[];
  children: (reload: () => void) => ReactNode;
}) {
  const { user, loading } = useAuth();
  const [, setN] = useState(0);

  if (loading) return <div className="skeleton m-8 h-40" />;
  if (!user || (Array.isArray(role) ? !role.includes(user.role) : user.role !== role)) return <Navigate to="/" replace />;

  return (
    <section className="mx-auto max-w-5xl px-4 py-10">
      {children(() => setN((n) => n + 1))}
    </section>
  );
}

const Err = ({ e }: { e: string }) =>
  e ? (
    <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
      {e}
    </p>
  ) : null;

function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState("");
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(
    () =>
      api(path)
        .then((r) => {
          setData(r.data);
          setErr("");
          setLoaded(true);
        })
        .catch((e) => {
          setErr(e.message);
          setLoaded(true);
        }),
    [path],
  );

  useEffect(() => {
    load();
  }, [load]);

  return { data, err, setErr, load, loaded };
}

function Setup({ onDone }: { onDone: () => void }) {
  const [err, setErr] = useState("");

  return (
    <div>
      <h1 className="text-6xl">Create your agency</h1>
      <Err e={err} />
      <form
        className="card mt-6 space-y-3 p-5"
        onSubmit={async (e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);

          try {
            await api("/agency", {
              method: "POST",
              body: {
                name: f.get("name"),
                description: f.get("description"),
              },
            });
            onDone();
          } catch (x: any) {
            setErr(msg(x));
          }
        }}
      >
        <input
          name="name"
          required
          minLength={2}
          placeholder="Agency name"
          aria-label="Agency name"
          className="input"
        />
        <textarea
          name="description"
          placeholder="What your agency does"
          className="input"
        />
        <button className="btn">Create workspace</button>
      </form>
    </div>
  );
}

export function AgencyDashboard() {
  return <Guard role="agency">{() => <Inner />}</Guard>;

  function Inner() {
    const mine = useLoad<any>("/agency/mine");
    const ov = useLoad<any>("/agency/overview");
    const dl = useLoad<any[]>("/agency/deliverables");
    const cl = useLoad<any[]>("/agency/clients");
    const tm = useLoad<any[]>("/agency/team");
    const reqs = useLoad<any[]>("/requests");
    const [err, setErr] = useState("");

    if (!mine.loaded) return <div className="skeleton h-40" />;
    if (mine.err) return <Err e={mine.err} />;
    if (!mine.data)
      return (
        <Setup
          onDone={() => {
            mine.load();
            ov.load();
          }}
        />
      );

    const all = () => {
      dl.load();
      ov.load();
      reqs.load();
    };

    const run = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        setErr("");
        all();
      } catch (x: any) {
        setErr(msg(x));
      }
    };

    const members = (tm.data || []).filter((m) => m.status === "active");

    return (
      <>
        <h1 className="text-6xl">{mine.data.agency.name}</h1>
        {mine.data.agency.description && (
          <p className="mt-2 font-medium">{mine.data.agency.description}</p>
        )}
        <Err e={err || ov.err} />

        {ov.data && (
          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            {[
              ["Clients", ov.data.clients],
              ["Team", ov.data.members],
              [
                "Open",
                (ov.data.deliverables.todo || 0) +
                  (ov.data.deliverables.doing || 0),
              ],
              ["Overdue", ov.data.overdue],
            ].map(([k, v]) => (
              <div
                key={String(k)}
                className={`card p-4 ${k === "Overdue" && v ? "bg-orange" : ""}`}
              >
                <div className="text-sm font-bold">{k}</div>
                <div className="font-display text-4xl">{String(v)}</div>
              </div>
            ))}
          </div>
        )}

        <h2 className="mt-10 text-3xl">Manager proposal approvals</h2>
        {!reqs.data ? (
          <div className="skeleton mt-3 h-24" />
        ) : reqs.data.filter((q) =>
          q.proposals?.some((p: any) => p.status === "pending_owner_approval"),
        ).length === 0 ? (
          <div className="card mt-3 p-4 font-bold">
            No proposals are waiting for approval.
          </div>
        ) : (
          reqs.data
            .filter((q) =>
              q.proposals?.some((p: any) => p.status === "pending_owner_approval"),
            )
            .map((q) =>
              q.proposals
                .filter((p: any) => p.status === "pending_owner_approval")
                .map((p: any) => (
                  <div className="card mt-3 p-4" key={p._id}>
                    <div className="flex flex-wrap justify-between gap-2">
                      <h3 className="text-2xl">{q.title}</h3>
                      <span className="sticker bg-orange">Pending owner approval</span>
                    </div>
                    <p className="mt-1 text-sm font-bold">
                      Manager: {q.requester?.name || "Unknown"} · Client: {q.client?.name || "Unknown"} · Provider: {q.provider?.name || "Unknown"}
                    </p>
                    <p className="mt-2">{p.message || "No proposal message."}</p>
                    <p className="mt-2 font-bold">{formatINR(p.price)} · {p.deliveryDays} days</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className="btn" onClick={() => run(() => api(`/proposals/${p._id}/owner-approve`, { method: "POST" }))}>
                        Approve proposal
                      </button>
                      <button className="btn btn-alt" onClick={() => run(() => api(`/proposals/${p._id}/owner-decline`, { method: "POST" }))}>
                        Decline proposal
                      </button>
                    </div>
                  </div>
                )),
            )
        )}

        <h2 className="mt-10 text-3xl">New deliverable</h2>

        {(cl.data || []).length === 0 ? (
          <div className="card mt-3 p-4 font-bold">Add a client first.</div>
        ) : (
          <form
            className="card mt-3 grid gap-3 p-4 sm:grid-cols-2"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const el = e.currentTarget;

              run(async () => {
                await api("/agency/deliverables", {
                  method: "POST",
                  body: {
                    client: f.get("client"),
                    title: f.get("title"),
                    assignee: f.get("assignee") || undefined,
                    dueDate: f.get("due") || undefined,
                  },
                });
                el.reset();
              });
            }}
          >
            <input
              name="title"
              required
              placeholder="Title"
              aria-label="Title"
              className="input"
            />
            <select name="client" className="input" aria-label="Client">
              {cl.data!.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select name="assignee" className="input" aria-label="Assignee">
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m._id} value={m.user._id}>
                  {m.user.name}
                </option>
              ))}
            </select>

            <input
              name="due"
              type="date"
              className="input"
              aria-label="Due date"
            />
            <button className="btn sm:col-span-2">Add deliverable</button>
          </form>
        )}

        <h2 className="mt-10 text-3xl">Deliverables</h2>

        {!dl.data ? (
          <div className="skeleton mt-3 h-24" />
        ) : dl.data.length === 0 ? (
          <div className="card mt-3 p-4 font-bold">None yet.</div>
        ) : (
          dl.data.map((d) => (
            <div
              key={d._id}
              className="card mt-3 flex flex-wrap items-center justify-between gap-2 p-3"
            >
              <div>
                <b>{d.title}</b>
                <p className="text-sm">
                  {d.client?.name} · {d.assignee?.name || "unassigned"}
                  {d.dueDate ? ` · due ${d.dueDate.slice(0, 10)}` : ""}
                </p>
              </div>

              <div className="flex gap-2">
                <select
                  className="input w-auto"
                  aria-label="Status"
                  value={d.status}
                  onChange={(e) =>
                    run(() =>
                      api(`/agency/deliverables/${d._id}`, {
                        method: "PATCH",
                        body: { status: e.target.value },
                      }),
                    )
                  }
                >
                  <option value="todo">To do</option>
                  <option value="doing">Doing</option>
                  <option value="done">Done</option>
                </select>

                <button
                  className="btn btn-dark"
                  onClick={() =>
                    confirm("Delete this deliverable?") &&
                    run(() =>
                      api(`/agency/deliverables/${d._id}`, {
                        method: "DELETE",
                      }),
                    )
                  }
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </>
    );
  }
}

export function ProviderAgency() {
  return <Guard role="provider">{() => <Inner />}</Guard>;

  function Inner() {
    const mine = useLoad<any>("/agency/mine");
    const invs = useLoad<any[]>("/invitations");
    const [clients, setClients] = useState<any[]>([]);
    const [deliverables, setDeliverables] = useState<any[]>([]);
    const [actErr, setActErr] = useState("");

    const loadWork = useCallback(() => {
      if (!mine.data) {
        setClients([]);
        setDeliverables([]);
        return;
      }
      Promise.all([
        api<any[]>("/agency/clients").catch(() => ({ data: [] })),
        api<any[]>("/agency/deliverables").catch(() => ({ data: [] })),
      ]).then(([c, d]) => {
        setClients(c.data || []);
        setDeliverables(d.data || []);
      });
    }, [mine.data]);

    useEffect(() => {
      loadWork();
    }, [loadWork]);

    const handleInvite = async (id: string, action: "accept" | "decline") => {
      try {
        await api(`/invitations/${id}/${action}`, { method: "POST" });
        setActErr("");
        await Promise.all([invs.load(), mine.load()]);
      } catch (x: any) {
        setActErr(msg(x));
      }
    };

    const updateStatus = async (id: string, status: string) => {
      try {
        await api(`/agency/deliverables/${id}`, {
          method: "PATCH",
          body: { status },
        });
        setActErr("");
        loadWork();
      } catch (x: any) {
        setActErr(msg(x));
      }
    };

    if (mine.data === null && !mine.err && invs.data === null && !invs.err)
      return <div className="skeleton h-40" />;

    return (
      <>
        <h1 className="text-6xl">Agency workspace</h1>
        <Err e={actErr || mine.err || invs.err} />

        {invs.data && invs.data.length > 0 && (
          <div className="mt-6 space-y-3">
            <h2 className="text-3xl">Pending invitations</h2>
            {invs.data.map((inv) => (
              <div
                key={inv._id}
                className="card flex flex-wrap items-center justify-between gap-3 bg-lime p-4"
              >
                <div>
                  <h3 className="text-2xl">{inv.agency?.name}</h3>
                  <p className="text-sm font-medium">
                    {inv.agency?.description ||
                      "Invited you to collaborate on agency clients."}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    className="btn"
                    onClick={() => handleInvite(inv._id, "accept")}
                  >
                    Accept
                  </button>
                  <button
                    className="btn btn-alt"
                    onClick={() => handleInvite(inv._id, "decline")}
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {!mine.data ? (
          <div className="card mt-6 p-4 font-bold">
            You are not an active member of an agency workspace yet.
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="card p-5">
              <h2 className="text-3xl">{mine.data.agency?.name || "Agency"}</h2>
              <p className="mt-2 font-bold">
                {mine.data.agency?.description || "No description yet."}
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="card p-4">
                <h3 className="text-2xl">Active team</h3>
                <p className="mt-2 font-bold">
                  {mine.data.members || 0} member
                  {mine.data.members === 1 ? "" : "s"}
                </p>
              </div>
              <div className="card p-4">
                <h3 className="text-2xl">Assigned clients</h3>
                <p className="mt-2 font-bold">
                  {mine.data.clients || 0} client
                  {mine.data.clients === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            <div>
              <h2 className="text-3xl">Assigned client accounts</h2>
              {clients.length === 0 ? (
                <div className="card mt-3 p-4 font-bold">
                  No clients assigned to you yet.
                </div>
              ) : (
                clients.map((c) => (
                  <div key={c._id} className="card mt-3 p-4">
                    <div className="font-bold">{c.name}</div>
                    {c.contactEmail && (
                      <div className="text-sm">{c.contactEmail}</div>
                    )}
                    {c.notes && <p className="mt-1 text-sm">{c.notes}</p>}
                  </div>
                ))
              )}
            </div>

            <div>
              <h2 className="text-3xl">Assigned deliverables</h2>
              {deliverables.length === 0 ? (
                <div className="card mt-3 p-4 font-bold">
                  No deliverables assigned to you yet.
                </div>
              ) : (
                deliverables.map((d) => (
                  <div
                    key={d._id}
                    className="card mt-3 flex flex-wrap items-center justify-between gap-2 p-3"
                  >
                    <div>
                      <b>{d.title}</b>
                      <p className="text-sm">
                        {d.client?.name}
                        {d.dueDate ? ` · due ${d.dueDate.slice(0, 10)}` : ""}
                      </p>
                    </div>
                    <select
                      className="input w-auto"
                      aria-label={`Status for ${d.title}`}
                      value={d.status}
                      onChange={(e) => updateStatus(d._id, e.target.value)}
                    >
                      <option value="todo">To do</option>
                      <option value="doing">Doing</option>
                      <option value="done">Done</option>
                    </select>
                  </div>
                ))
              )}
            </div>

            <button
              className="btn btn-alt"
              onClick={() => {
                mine.load();
                invs.load();
                loadWork();
              }}
            >
              Refresh
            </button>
          </div>
        )}
      </>
    );
  }
}

export function AgencyTeam() {
  return <Guard role="agency">{() => <Inner />}</Guard>;

  function Inner() {
    const { data, err, setErr, load } = useLoad<any[]>("/agency/team");
    const mine = useLoad<any>("/agency/mine");
    const [inviteLink, setInviteLink] = useState("");

    const run = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        setErr("");
        load();
      } catch (x: any) {
        setErr(msg(x));
      }
    };

    if (!mine.loaded) return <div className="skeleton h-40" />;
    if (mine.err) return <Err e={mine.err} />;
    if (!mine.data) {
      return (
        <>
          <h1 className="text-6xl">Team</h1>
          <div className="card mt-6 p-4 font-bold">
            Create your agency workspace from the Dashboard before inviting team members.
          </div>
        </>
      );
    }

    return (
      <>
        <h1 className="text-6xl">Team</h1>
        <p className="mt-2 font-bold">
          Invite a manager, creator, or provider by email. They must accept
          before they can see assigned work.
        </p>
        <Err e={err} />

        <form
          className="card mt-6 flex flex-wrap gap-2 p-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const el = e.currentTarget;

            run(async () => {
              const f = new FormData(el);
              const response = await api<{ inviteUrl: string }>("/agency/team/invite", {
                method: "POST",
                body: { email: f.get("email"), role: f.get("role") },
              });
              setInviteLink(response.data.inviteUrl);
              el.reset();
            });
          }}
        >
          <input
            name="email"
            type="email"
            required
            placeholder="teammate@email"
            aria-label="Teammate email"
            className="input flex-1"
          />
          <select name="role" className="input w-auto" aria-label="Invite role" defaultValue="manager">
            <option value="manager">Manager</option>
            <option value="creator">Creator</option>
            <option value="provider">Provider</option>
          </select>
          <button className="btn">Invite</button>
        </form>

        {inviteLink && (
          <div className="card mt-3 bg-lime p-4">
            <b>Invitation created</b>
            <p className="mt-1 text-sm">Copy this link to the invitee. Configure an email provider before production launch.</p>
            <input className="input mt-2" readOnly value={inviteLink} aria-label="Invitation link" onFocus={(e) => e.currentTarget.select()} />
          </div>
        )}

        {!data ? (
          <div className="skeleton mt-6 h-24" />
        ) : data.length === 0 ? (
          <div className="card mt-6 p-4 font-bold">No team members yet.</div>
        ) : (
          data.map((m) => (
            <div
              key={m._id}
              className="card mt-3 flex items-center justify-between gap-2 p-3"
            >
              <span className="font-bold">
                {m.user?.name} · {m.user?.email}{" "}
                <span
                  className={`sticker ${m.status === "active" ? "bg-lime" : "bg-orange"}`}
                >
                  {m.status}
                </span>
              </span>

              <button
                className="btn btn-alt"
                onClick={() =>
                  confirm("Remove this person?") &&
                  run(() => api(`/agency/team/${m._id}`, { method: "DELETE" }))
                }
              >
                Remove
              </button>
            </div>
          ))
        )}
      </>
    );
  }
}

export function AgencyClients() {
  return <Guard role="agency">{() => <Inner />}</Guard>;

  function Inner() {
    const cl = useLoad<any[]>("/agency/clients");
    const tm = useLoad<any[]>("/agency/team");
    const [err, setErr] = useState("");

    const run = async (fn: () => Promise<unknown>) => {
      try {
        await fn();
        setErr("");
        cl.load();
      } catch (x: any) {
        setErr(msg(x));
      }
    };

    const members = (tm.data || []).filter((m) => m.status === "active");
    const nameOf = (id: string) =>
      members.find((m) => m.user?._id === id)?.user?.name || "Member";

    return (
      <>
        <h1 className="text-6xl">Client workspaces</h1>
        <Err e={err || cl.err} />

        <form
          className="card mt-6 space-y-2 p-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const el = e.currentTarget;

            run(async () => {
              await api("/agency/clients", {
                method: "POST",
                body: {
                  name: f.get("name"),
                  contactEmail: f.get("email"),
                  notes: f.get("notes"),
                },
              });
              el.reset();
            });
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              name="name"
              required
              minLength={2}
              placeholder="Client name"
              aria-label="Client name"
              className="input"
            />
            <input
              name="email"
              type="email"
              placeholder="Contact email (optional)"
              aria-label="Contact email"
              className="input"
            />
          </div>

          <textarea
            name="notes"
            placeholder="Notes"
            aria-label="Notes"
            className="input min-h-24"
          />

          <button className="btn">Add client</button>
        </form>

        {!cl.data ? (
          <div className="skeleton mt-6 h-24" />
        ) : cl.data.length === 0 ? (
          <div className="card mt-6 p-4 font-bold">No clients yet.</div>
        ) : (
          cl.data.map((c) => {
            const assigned: string[] = (c.assignedTo || []).map(String);
            return (
              <div
                key={c._id}
                className="card mt-3 flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div>
                  <div className="font-bold">{c.name}</div>
                  <div className="text-sm">{c.contactEmail || "No email"}</div>
                  {c.notes && <p className="mt-1 text-xs">{c.notes}</p>}
                  {assigned.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {assigned.map((uid) => (
                        <button
                          key={uid}
                          type="button"
                          title="Click to unassign"
                          className="sticker bg-lime"
                          onClick={() =>
                            run(() =>
                              api(`/agency/clients/${c._id}`, {
                                method: "PATCH",
                                body: {
                                  assignedTo: assigned.filter((x) => x !== uid),
                                },
                              }),
                            )
                          }
                        >
                          {nameOf(uid)} ×
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    className="input w-auto"
                    aria-label="Assign provider"
                    value=""
                    onChange={(e) => {
                      const uid = e.target.value;
                      if (!uid || assigned.includes(uid)) return;
                      run(() =>
                        api(`/agency/clients/${c._id}`, {
                          method: "PATCH",
                          body: { assignedTo: [...assigned, uid] },
                        }),
                      );
                    }}
                  >
                    <option value="">+ Assign member…</option>
                    {members
                      .filter((m) => !assigned.includes(m.user._id))
                      .map((m) => (
                        <option key={m._id} value={m.user._id}>
                          {m.user.name}
                        </option>
                      ))}
                  </select>
                  <button
                    className="btn btn-alt"
                    onClick={() =>
                      confirm("Remove this client workspace?") &&
                      run(() =>
                        api(`/agency/clients/${c._id}`, { method: "DELETE" }),
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })
        )}
      </>
    );
  }
}
