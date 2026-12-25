import { FormEvent, useCallback, useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { formatINR } from "../brand";
import { Modal } from "../Modal";
import ProjectAssets from "../ProjectAssets";

const act = (path: string, body?: unknown) =>
  api(path, {
    method:
      path.includes("/tasks/") ||
      path.endsWith("/status") ||
      path.startsWith("/reviews/")
        ? "PATCH"
        : "POST",
    body,
  });

export default function Dashboard() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [reqs, setReqs] = useState<any[]>([]);
  const [projs, setProjs] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [incomplete, setIncomplete] = useState(false);
  const [editingRev, setEditingRev] = useState<string | null>(null);
  const [invModal, setInvModal] = useState<{ inv: any; project: any } | null>(
    null,
  );
  const [pay, setPay] = useState<any>({
    items: [],
    summary: { invoiced: 0, paidDemo: 0 },
  });
  const [busy, setBusy] = useState(true);

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.allSettled([
      api("/requests"),
      api("/projects"),
      api("/payments"),
    ]);
    const errors: string[] = [];
    if (a.status === "fulfilled") setReqs(a.value.data);
    else errors.push(a.reason?.message || "Could not load requests");
    if (b.status === "fulfilled") setProjs(b.value.data);
    else errors.push(b.reason?.message || "Could not load projects");
    if (c.status === "fulfilled") setPay(c.value.data);
    else errors.push(c.reason?.message || "Could not load invoices");
    setErr(errors.join(" · "));
    setBusy(false);
  }, []);

  useEffect(() => {
    if (user?.role === "provider")
      api("/providers/me/profile")
        .then((r) => setIncomplete(!r.data.headline || !r.data.services.length))
        .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (user && (user.role === "creator" || user.role === "provider")) load();
    else setBusy(false);
  }, [user, load]);

  const run = async (path: string, body?: unknown) => {
    try {
      await act(path, body);
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const cancelRequest = async (id: string) => {
    try {
      await api(`/requests/${id}/cancel`, { method: "POST" });
      setReqs((current) => current.filter((request) => request._id !== id));
      setErr("");
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  if (loading) return <div className="skeleton m-8 h-40" />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  if (user.role === "agency")
    return <Navigate to="/agency/dashboard" replace />;
  if (user.role === "manager")
    return <Navigate to="/manager/dashboard" replace />;
  if (user.role !== "creator" && user.role !== "provider")
    return (
      <section className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-5xl">{user.role} area</h1>
        <p className="mt-3 font-bold">
          The {user.role} dashboard is not built yet.
        </p>
      </section>
    );

  const isC = user.role === "creator";

  const propose = (id: string) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(`/requests/${id}/proposals`, {
      price: Number(f.get("price")),
      deliveryDays: Number(f.get("days") || 7),
      message: String(f.get("message")),
    });
    e.currentTarget.reset();
  };

  const addTask = (id: string) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const t = String(f.get("title"));
    const priority = String(f.get("priority") || "medium");
    if (t) run(`/projects/${id}/tasks`, { title: t, priority });
    e.currentTarget.reset();
  };

  const openChat = async (partnerId: string) => {
    try {
      const r = await api("/conversations", {
        method: "POST",
        body: { userId: partnerId },
      });
      nav("/messages?c=" + r.data._id);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-6xl">{isC ? "Creator" : "Provider"} dashboard</h1>
        <div className="flex flex-wrap gap-2">
          {isC ? (
            <>
              <Link className="btn" to="/discover">
                Find talent
              </Link>
              <Link className="btn btn-alt" to="/creator/profile">
                Creator profile
              </Link>
            </>
          ) : (
            <>
              <Link className="btn btn-alt" to="/provider/profile">
                Edit profile
              </Link>
              <Link className="btn btn-alt" to="/provider/services">
                Manage listings
              </Link>
            </>
          )}
        </div>
      </div>

      {incomplete && (
        <div className="card mt-4 bg-lime p-4 font-bold">
          Finish your profile so creators can find you.{" "}
          <Link className="underline" to="/provider/profile">
            Edit profile
          </Link>{" "}
          ·{" "}
          <Link className="underline" to="/provider/services">
            Add a listing
          </Link>
        </div>
      )}

      {err && (
        <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
          {err}
        </p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <div className="text-sm font-bold">
            {isC ? "Invoiced (unpaid)" : "Invoiced (awaiting payment)"}
          </div>
          <div className="font-display text-4xl">
            {formatINR(pay.summary.invoiced)}
          </div>
        </div>
        <div className="card bg-lime p-4">
          <div className="text-sm font-bold">
            {isC ? "Total paid (INR)" : "Earnings settled (INR)"}
          </div>
          <div className="font-display text-4xl">
            {formatINR(pay.summary.paidDemo)}
          </div>
        </div>
        <div className="card p-4 text-sm font-bold">
          All budgets & invoices are tracked in Indian Rupees (₹ INR). Settling
          marks an invoice paid locally without charging a live payment card.
        </div>
      </div>

      {busy ? (
        <div className="skeleton mt-6 h-40" />
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl">Requests ({reqs.length})</h2>
            {reqs.length === 0 && (
              <div className="card mt-3 p-6 font-bold">
                {isC ? (
                  <>
                    No requests yet.{" "}
                    <Link className="underline" to="/discover">
                      Find talent
                    </Link>
                    .
                  </>
                ) : (
                  "No incoming requests yet."
                )}
              </div>
            )}
            {reqs.map((q) => (
              <div key={q._id} className="card mt-4 p-4">
                <div className="flex justify-between gap-2">
                  <h3 className="text-2xl">{q.title}</h3>
                  <span className="sticker bg-lime">
                    {q.status.replace("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold">
                  {isC
                    ? `To ${q.provider?.name}`
                    : `From ${q.creator?.name || q.requester?.name || "Client"}${q.client?.name ? ` (${q.client.name})` : ""}`}{" "}
                  · budget {formatINR(q.budget)}
                  {q.deadline ? ` · due ${q.deadline.slice(0, 10)}` : ""}
                </p>
                <p className="mt-2">{q.brief}</p>
                {(isC ? q.provider?._id : q.creator?._id || q.requester?._id) && (
                  <button
                    className="btn btn-alt mt-3"
                    onClick={() =>
                      openChat(
                        isC
                          ? q.provider._id
                          : q.creator?._id || q.requester._id,
                      )
                    }
                  >
                    Message
                  </button>
                )}
                {q.proposals.map((p: any) => (
                  <div
                    key={p._id}
                    className="mt-3 border-[3px] border-ink bg-paper p-3"
                  >
                    <b>Proposal {formatINR(p.price)}</b> · {p.deliveryDays}d ·{" "}
                    {p.status}
                    <p className="text-sm">{p.message}</p>
                    {isC && p.status === "submitted" && (
                      <div className="mt-2 flex gap-2">
                        <button
                          className="btn"
                          onClick={() => run(`/proposals/${p._id}/accept`)}
                        >
                          Accept
                        </button>
                        <button
                          className="btn btn-alt"
                          onClick={() => run(`/proposals/${p._id}/decline`)}
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {!isC &&
                  ["pending", "proposal_sent", "revision_requested"].includes(q.status) &&
                  !q.proposals.some((p: any) =>
                    ["submitted", "pending_owner_approval"].includes(p.status),
                  ) && (
                    <form onSubmit={propose(q._id)} className="mt-3 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          name="price"
                          type="number"
                          min={0}
                          required
                          defaultValue={q.budget || ""}
                          placeholder="Price (₹)"
                          className="input"
                        />
                        <input
                          name="days"
                          type="number"
                          min={1}
                          max={365}
                          required
                          defaultValue={7}
                          aria-label="Delivery days"
                          placeholder="Delivery days"
                          className="input"
                        />
                      </div>
                      <textarea
                        name="message"
                        placeholder="Scope & turnaround note"
                        className="input"
                      />
                      <div className="flex gap-2">
                        <button className="btn">Send proposal</button>
                        <button
                          type="button"
                          className="btn btn-alt"
                          onClick={() => run(`/requests/${q._id}/decline`)}
                        >
                          Decline
                        </button>
                      </div>
                    </form>
                  )}
                {isC && ["pending", "proposal_sent"].includes(q.status) && (
                  <button
                    className="btn btn-alt mt-3"
                    onClick={() =>
                      confirm("Cancel this request?") &&
                      cancelRequest(q._id)
                    }
                  >
                    Cancel request
                  </button>
                )}
              </div>
            ))}
          </div>

          <div>
            <h2 className="text-3xl">Projects ({projs.length})</h2>
            {projs.length === 0 && (
              <div className="card mt-3 p-6 font-bold">
                Accepted proposals become active project workspaces here.
              </div>
            )}
            {projs.map((p) => {
              const partner = isC ? p.provider : p.creator || p.requester;
              const isWorking = ["active", "accepted", "in_progress"].includes(p.status);
              const isOpen = isWorking || p.status === "in_review";
              const inv = pay.items.find(
                (i: any) => String(i.project) === String(p._id),
              );
              return (
                <div key={p._id} className="card mt-4 p-4">
                  <div className="flex justify-between gap-2">
                    <h3 className="text-2xl">{p.title}</h3>
                    <span className="sticker bg-cobalt text-paper">
                      {p.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold">
                      {isC ? "Provider" : "Creator"}: {partner?.name} · Agreed{" "}
                      {formatINR(p.budget)}
                    </p>
                    {partner?._id && (
                      <button
                        type="button"
                        className="text-xs font-bold underline"
                        onClick={() => openChat(partner._id)}
                      >
                        Open chat
                      </button>
                    )}
                  </div>

                  <p className="mt-2 text-sm">
                    {inv ? (
                      <>
                        <button
                          type="button"
                          className="font-bold underline"
                          onClick={() => setInvModal({ inv, project: p })}
                        >
                          {inv.invoiceNumber}
                        </button>{" "}
                        · {formatINR(inv.amount)} ·{" "}
                        <span
                          className={`sticker ${inv.status === "paid_demo" ? "bg-lime" : "bg-orange"}`}
                        >
                          {inv.status === "paid_demo" ? "Paid" : "Invoiced"}
                        </span>
                        {isC && inv.status === "invoiced" && (
                          <button
                            className="btn ml-2 px-2 py-1 text-xs"
                            onClick={() =>
                              confirm(
                                `Record invoice ${inv.invoiceNumber} (${formatINR(inv.amount)}) as paid?`,
                              ) && run(`/payments/${inv._id}/pay-demo`)
                            }
                          >
                            Mark paid
                          </button>
                        )}
                      </>
                    ) : !isC && p.status !== "cancelled" ? (
                      <button
                        className="btn px-2 py-1 text-xs"
                        onClick={() => run(`/projects/${p._id}/invoice`)}
                      >
                        Create INR invoice
                      </button>
                    ) : (
                      "No invoice issued yet."
                    )}
                  </p>

                  <ul className="mt-3 space-y-1.5">
                    {p.tasks.map((t: any) => (
                      <li
                        key={t._id}
                        className="flex flex-wrap items-center justify-between gap-2 border-2 border-ink/20 px-2 py-1"
                      >
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Status for ${t.title}`}
                            className="border-2 border-ink bg-paper px-1.5 py-0.5 text-xs font-bold"
                            value={t.status}
                            disabled={!isOpen}
                            onChange={(e) =>
                              run(`/projects/${p._id}/tasks/${t._id}`, {
                                status: e.target.value,
                              })
                            }
                          >
                            <option value="todo">To do</option>
                            <option value="doing">Doing</option>
                            <option value="done">Done</option>
                          </select>
                          <span
                            className={
                              t.status === "done"
                                ? "font-medium line-through opacity-70"
                                : "font-medium"
                            }
                          >
                            {t.title}
                          </span>
                        </div>
                        {t.priority && (
                          <span className="text-xs font-bold uppercase opacity-70">
                            {t.priority}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>

                  <ProjectAssets
                    projectId={p._id}
                    isCreator={isC}
                    open={isOpen}
                  />

                  {isOpen && (
                    <form
                      onSubmit={addTask(p._id)}
                      className="mt-3 flex flex-wrap gap-2"
                    >
                      <input
                        name="title"
                        placeholder="New task"
                        className="input flex-1"
                      />
                      <select
                        name="priority"
                        defaultValue="medium"
                        aria-label="Priority"
                        className="input w-28"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                      <button className="btn">Add</button>
                    </form>
                  )}

                  {p.status === "completed" &&
                    (p.myReview && editingRev !== p._id ? (
                      <div className="mt-3 border-2 border-ink bg-lime/30 p-3 text-sm">
                        <div className="flex items-center justify-between">
                          <b>Your review: {p.myReview.rating}★</b>
                          <button
                            type="button"
                            className="text-xs font-bold underline"
                            onClick={() => setEditingRev(p._id)}
                          >
                            Edit
                          </button>
                        </div>
                        {p.myReview.comment && (
                          <p className="mt-1">{p.myReview.comment}</p>
                        )}
                      </div>
                    ) : (
                      <form
                        className="mt-3 flex flex-wrap gap-2"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          const body = {
                            rating: Number(f.get("rating")),
                            comment: String(f.get("comment")),
                          };
                          if (p.myReview) {
                            await run(`/reviews/${p.myReview._id}`, body);
                            setEditingRev(null);
                          } else {
                            await run(`/projects/${p._id}/reviews`, body);
                          }
                        }}
                      >
                        <select
                          name="rating"
                          defaultValue={p.myReview?.rating || 5}
                          className="input w-24"
                          aria-label="Rating"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                        <input
                          name="comment"
                          defaultValue={p.myReview?.comment || ""}
                          placeholder="Share feedback on this collaboration"
                          className="input flex-1"
                        />
                        <button className="btn">
                          {p.myReview ? "Update" : "Submit review"}
                        </button>
                        {p.myReview && (
                          <button
                            type="button"
                            className="btn btn-alt"
                            onClick={() => setEditingRev(null)}
                          >
                            Cancel
                          </button>
                        )}
                      </form>
                    ))}

                  <div className="mt-3 flex gap-2">
                    {!isC && isWorking && (
                      <button
                        className="btn"
                        onClick={() =>
                          run(`/projects/${p._id}/status`, {
                            status: "in_review",
                          })
                        }
                      >
                        Submit for review
                      </button>
                    )}
                    {isC && p.status === "in_review" && (
                      <>
                        <button
                          className="btn"
                          onClick={() =>
                            run(`/projects/${p._id}/status`, {
                              status: "completed",
                            })
                          }
                        >
                          Approve & complete
                        </button>
                        <button
                          className="btn btn-alt"
                          onClick={() =>
                            run(`/projects/${p._id}/status`, {
                              status: "active",
                            })
                          }
                        >
                          Request revision
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal
        open={!!invModal}
        onClose={() => setInvModal(null)}
        title={invModal?.inv?.invoiceNumber || "Invoice"}
      >
        {invModal && (
          <div className="mt-4 space-y-2 text-sm">
            <p>
              <b>Project:</b> {invModal.project.title}
            </p>
            <p>
              <b>Creator:</b> {invModal.project.creator?.name}
            </p>
            <p>
              <b>Provider:</b> {invModal.project.provider?.name}
            </p>
            <p>
              <b>Amount:</b> {formatINR(invModal.inv.amount)} (INR)
            </p>
            <p>
              <b>Status:</b>{" "}
              {invModal.inv.status === "paid_demo" ? "Paid" : "Invoiced"}
            </p>
            <p>
              <b>Issued:</b>{" "}
              {new Date(invModal.inv.createdAt).toLocaleDateString("en-IN")}
            </p>
            {invModal.inv.paidAt && (
              <p>
                <b>Paid at:</b>{" "}
                {new Date(invModal.inv.paidAt).toLocaleDateString("en-IN")}
              </p>
            )}
            <div className="pt-2">
              <button
                type="button"
                className="btn btn-alt w-full"
                onClick={() => setInvModal(null)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}

export function ManagerDashboard() {
  const { user, loading } = useAuth();
  const [data, setData] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [overview, requestList, projectList] = await Promise.all([
      api("/manager/overview"),
      api<any[]>("/requests"),
      api<any[]>("/projects"),
    ]);
    setData(overview.data);
    setRequests(requestList.data || []);
    setProjects(projectList.data || []);
  }, []);

  useEffect(() => {
    if (user?.role !== "manager") return;
    load()
      .catch((e) => setErr(e.message))
      .finally(() => setBusy(false));
  }, [user, load]);

  const actManagerProposal = async (path: string) => {
    try {
      await api(path, { method: "POST" });
      await load();
      setErr("");
    } catch (e: any) {
      setErr(e.message);
    }
  };

  if (loading || busy) return <div className="skeleton m-8 h-40" />;
  if (!user || user.role !== "manager") return <Navigate to="/" replace />;
  if (err) return <section className="mx-auto max-w-5xl px-4 py-10"><p className="card bg-pink p-4 font-bold">{err}</p></section>;

  const deliverables = data?.deliverables || [];
  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="sticker bg-lime">Manager workspace</p>
          <h1 className="mt-3 text-6xl">{data?.agency?.name || "Manager dashboard"}</h1>
        </div>
        <span className="sticker bg-pink">{user.isDemo ? "Demo account" : "Live account"}</span>
      </div>
      {!data ? (
        <div className="card mt-6 p-5"><h2 className="text-3xl">No agency assignment yet</h2><p className="mt-2 font-medium">An agency owner can invite you to a workspace. Your access will appear here after you accept.</p></div>
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="card p-4"><div className="text-sm font-bold">Assigned clients</div><div className="font-display text-4xl">{data.clients.length}</div></div>
            <div className="card p-4"><div className="text-sm font-bold">Open tasks</div><div className="font-display text-4xl">{deliverables.filter((d: any) => d.status !== "done").length}</div></div>
            <div className="card bg-lime p-4"><div className="text-sm font-bold">Completed</div><div className="font-display text-4xl">{deliverables.filter((d: any) => d.status === "done").length}</div></div>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div><h2 className="text-3xl">Clients</h2>{data.clients.length === 0 ? <div className="card mt-3 p-4 font-bold">No clients assigned yet.</div> : data.clients.map((c: any) => <div className="card mt-3 p-4" key={c._id}><b>{c.name}</b><p className="text-sm">{c.contactEmail || "No contact email"}</p></div>)}</div>
            <div><h2 className="text-3xl">Upcoming tasks</h2>{deliverables.length === 0 ? <div className="card mt-3 p-4 font-bold">No tasks assigned yet.</div> : deliverables.map((d: any) => <div className="card mt-3 p-4" key={d._id}><b>{d.title}</b><p className="text-sm">{d.client?.name || "Client"} · {d.status}{d.dueDate ? ` · due ${d.dueDate.slice(0, 10)}` : ""}</p></div>)}</div>
          </div>
          <div className="mt-10">
            <h2 className="text-3xl">Requests and proposals</h2>
            {requests.length === 0 ? (
              <div className="card mt-3 p-4 font-bold">No manager requests yet.</div>
            ) : requests.map((request) => (
              <div className="card mt-3 p-4" key={request._id}>
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="text-2xl">{request.title}</h3>
                  <span className="sticker bg-lime">{request.status.replaceAll("_", " ")}</span>
                </div>
                <p className="mt-1 text-sm font-bold">
                  Client: {request.client?.name || "Unknown"} · Provider: {request.provider?.name || "Unknown"}
                </p>
                {request.proposals?.map((proposal: any) => (
                  <div className="mt-3 border-[3px] border-ink p-3" key={proposal._id}>
                    <b>Proposal {formatINR(proposal.price)}</b> · {proposal.deliveryDays} days · {proposal.status.replaceAll("_", " ")}
                    <p className="mt-1">{proposal.message}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {proposal.status === "submitted" && (
                        <button className="btn" onClick={() => actManagerProposal(`/proposals/${proposal._id}/request-owner-approval`)}>
                          Request owner approval
                        </button>
                      )}
                      {["submitted", "pending_owner_approval"].includes(proposal.status) && (
                        <>
                          <button className="btn btn-alt" onClick={() => actManagerProposal(`/proposals/${proposal._id}/request-changes`)}>
                            Request changes
                          </button>
                          <button className="btn btn-alt" onClick={() => actManagerProposal(`/proposals/${proposal._id}/decline`)}>
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-10">
            <h2 className="text-3xl">Projects ({projects.length})</h2>
            {projects.length === 0 ? (
              <div className="card mt-3 p-4 font-bold">Approved proposals will appear here.</div>
            ) : projects.map((project) => (
              <div className="card mt-3 p-4" key={project._id}>
                <div className="flex justify-between gap-2">
                  <b>{project.title}</b>
                  <span className="sticker bg-cobalt text-paper">{project.status.replaceAll("_", " ")}</span>
                </div>
                <p className="mt-1 text-sm">Client: {project.client?.name || "Unknown"}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
