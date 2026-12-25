import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { Modal } from "../Modal";
import { api } from "../api";
import { SERVICES, RATE_TYPES, formatINR } from "../brand";
import { Badges, Provider } from "./Discover";

export default function Talent() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [budget, setBudget] = useState("");
  const [deadline, setDeadline] = useState("");
  const [msg, setMsg] = useState("");
  const [revs, setRevs] = useState<any[]>([]);
  const [listings, setListings] = useState<any[]>([]);
  const [rep, setRep] = useState(false);
  const [repMsg, setRepMsg] = useState("");
  const [p, setP] = useState<Provider | null>(null);
  const [err, setErr] = useState("");
  const [managerClients, setManagerClients] = useState<any[]>([]);

  useEffect(() => {
    api(`/providers/${id}/reviews`)
      .then((r) => setRevs(r.data))
      .catch(() => {});
    api<Provider>(`/providers/${id}`)
      .then((r) => {
        setP(r.data);
        api(`/listings?provider=${(r.data as any).user._id}`)
          .then((l) => setListings(l.data))
          .catch(() => {});
      })
      .catch((e) => setErr(e.message));
    if (user?.role === "manager") {
      api<any>("/manager/overview")
        .then((r) => setManagerClients(r.data?.clients || []))
        .catch((e) => setErr(e.message));
    }
  }, [id, user?.role]);

  if (err)
    return (
      <section className="mx-auto max-w-3xl px-4 py-20">
        <p role="alert" className="card bg-pink p-4 font-bold">
          {err}
        </p>
        <Link to="/discover" className="btn mt-6">
          Back to discover
        </Link>
      </section>
    );

  if (!p)
    return (
      <section className="mx-auto max-w-4xl px-4 py-10">
        <div className="skeleton h-64" />
      </section>
    );

  const selectPackage = (l: any) => {
    setTitle(l.title);
    setBudget(String(l.price));
    setBrief(
      `Requesting "${l.title}" (${SERVICES[l.category] || l.category}, ${l.deliveryDays}-day target turnaround).`,
    );
    setOpen(true);
  };

  return (
    <section className="mx-auto grid max-w-5xl gap-8 px-4 py-10 md:grid-cols-[2fr_1fr]">
      <div>
        <Link to="/discover" className="text-sm font-bold underline">
          ← All talent
        </Link>
        <div className="mt-3">
          <Badges p={p} />
        </div>
        <h1 className="mt-3 text-6xl">{p.user?.name}</h1>
        <p className="mt-2 text-xl font-bold">{p.headline}</p>
        {(p.languages?.length || p.responseTime) && (
          <p className="mt-2 text-sm font-bold opacity-80">
            {[
              p.languages?.length ? `Languages: ${p.languages.join(", ")}` : "",
              p.responseTime ? `Response: ${p.responseTime}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        <p className="mt-6 whitespace-pre-wrap">{p.bio || "No bio yet."}</p>

        <h2 className="mt-8 text-3xl">Services</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {p.services.map((s) => (
            <Link
              key={s}
              to={`/discover?service=${s}`}
              className="sticker bg-cobalt text-paper"
            >
              {SERVICES[s] || s}
            </Link>
          ))}
        </div>

        {(p.platforms?.length > 0 ||
          p.niches?.length > 0 ||
          (p.skills && p.skills.length > 0)) && (
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {p.platforms?.length > 0 && (
              <div className="card p-4">
                <h3 className="text-xl">Platforms</h3>
                <p className="mt-1 text-sm font-bold">
                  {p.platforms.join(", ")}
                </p>
              </div>
            )}
            {p.niches?.length > 0 && (
              <div className="card p-4">
                <h3 className="text-xl">Niches</h3>
                <p className="mt-1 text-sm font-bold">{p.niches.join(", ")}</p>
              </div>
            )}
            {p.skills && p.skills.length > 0 && (
              <div className="card p-4">
                <h3 className="text-xl">Tools & Skills</h3>
                <p className="mt-1 text-sm font-bold">{p.skills.join(", ")}</p>
              </div>
            )}
          </div>
        )}

        {p.portfolioLinks && p.portfolioLinks.length > 0 && (
          <>
            <h2 className="mt-8 text-3xl">Portfolio & Samples</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {p.portfolioLinks.map((lnk, idx) => (
                <a
                  key={idx}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-alt px-3 py-2 text-sm"
                >
                  {lnk.label} ↗
                </a>
              ))}
            </div>
          </>
        )}

        {listings.length > 0 && (
          <>
            <h2 className="mt-8 text-3xl">Service packages</h2>
            <div className="mt-3 space-y-3">
              {listings.map((l) => (
                <div key={l._id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="sticker bg-paper">
                        {SERVICES[l.category] || l.category}
                      </span>
                      <h3 className="mt-2 text-2xl">{l.title}</h3>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-3xl">
                        {formatINR(l.price)}
                      </div>
                      <div className="text-xs font-bold">
                        {l.deliveryDays} day{l.deliveryDays === 1 ? "" : "s"}{" "}
                        delivery
                      </div>
                    </div>
                  </div>
                  {l.description && (
                    <p className="mt-2 text-sm">{l.description}</p>
                  )}
                  {l.deliverables?.length > 0 && (
                    <ul className="mt-2 list-disc pl-5 text-sm font-medium">
                      {l.deliverables.map((d: string, i: number) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  )}
                  {(user?.role === "creator" || user?.role === "manager") && (
                    <button
                      type="button"
                      className="btn mt-3 px-3 py-2 text-xs"
                      onClick={() => selectPackage(l)}
                    >
                      Request this package
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {user && (
          <button
            className="mt-6 text-sm font-bold underline"
            onClick={() => {
              setRepMsg("");
              setRep(true);
            }}
          >
            Report this profile
          </button>
        )}

        <Modal open={rep} onClose={() => setRep(false)} title="Report profile">
          <form
            className="mt-4 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await api("/reports", {
                  method: "POST",
                  body: {
                    targetType: "provider",
                    targetId: id,
                    reason: f.get("reason"),
                    details: f.get("details"),
                  },
                });
                setRep(false);
              } catch (x: any) {
                setRepMsg(x.message);
              }
            }}
          >
            <select name="reason" className="input" aria-label="Reason">
              <option value="spam">Spam</option>
              <option value="fake">Fake or misleading</option>
              <option value="abuse">Abuse</option>
              <option value="other">Other</option>
            </select>
            <textarea
              name="details"
              maxLength={1000}
              placeholder="Details (optional)"
              className="input"
            />
            {repMsg && (
              <p role="alert" className="font-bold">
                {repMsg}
              </p>
            )}
            <div className="flex gap-2">
              <button className="btn">Send report</button>
              <button
                type="button"
                className="btn btn-alt"
                onClick={() => setRep(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </Modal>

        <h2 className="mt-8 text-3xl">Reviews</h2>
        <p className="mt-2 font-medium">
          {p.ratingCount
            ? `${p.ratingAvg.toFixed(1)}★ average from ${p.ratingCount} completed collaboration${p.ratingCount === 1 ? "" : "s"}`
            : "No reviews yet. Reviews unlock after completed collaborations."}
        </p>
        {revs.map((v) => (
          <div key={v._id} className="card mt-3 p-3">
            <b>{v.rating}★</b> · {v.reviewer?.name} ·{" "}
            <span className="text-xs opacity-70">
              {new Date(v.createdAt).toLocaleDateString("en-IN")}
            </span>
            <p className="mt-1">{v.comment}</p>
          </div>
        ))}
      </div>

      <aside className="card h-fit bg-lime p-6">
        <div className="font-display text-4xl">
          {formatINR(p.priceMin)}–{formatINR(p.priceMax)}
        </div>
        {p.rateType && (
          <div className="text-sm font-bold uppercase">
            {RATE_TYPES[p.rateType] || ""}
          </div>
        )}
        <p className="mt-2 text-sm font-bold">
          {p.experienceYears} yrs experience
        </p>
        {user?.role === "creator" || user?.role === "manager" ? (
          <button
            className="btn btn-dark mt-4 w-full"
            onClick={() => setOpen(!open)}
          >
            {open ? "Hide request form" : "Send request"}
          </button>
        ) : (
          <p className="mt-4 text-sm font-bold">
            {user ? (
              "Only creator and manager accounts can send collaboration requests."
            ) : (
              <Link className="underline" to="/signup">
                Sign up as a creator to hire {p.user?.name}
              </Link>
            )}
          </p>
        )}
        {open && (
          <form
            className="mt-4 space-y-2"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api("/requests", {
                  method: "POST",
                  body: {
                    providerProfileId: id,
                    title,
                    brief,
                    budget: Number(budget || 0),
                  ...(user?.role === "manager"
                    ? { clientId: (e.currentTarget.elements.namedItem("clientId") as HTMLSelectElement)?.value }
                    : {}),
                    ...(deadline ? { deadline } : {}),
                  },
                });
                nav(
                  user?.role === "manager" ? "/manager/dashboard" : "/dashboard",
                );
              } catch (x: any) {
                setMsg(
                  x.message +
                    (x.details
                      ? ": " + x.details.map((d: any) => d.message).join(", ")
                      : ""),
                );
              }
            }}
          >
            <input
              name="title"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Project title"
              className="input"
            />
            {user?.role === "manager" && (
              <label className="block text-xs font-bold">
                Agency client
                <select
                  name="clientId"
                  required
                  className="input mt-1"
                  defaultValue=""
                >
                  <option value="" disabled>
                    Choose an assigned client
                  </option>
                  {managerClients.map((client) => (
                    <option key={client._id} value={client._id}>
                      {client.name}
                    </option>
                  ))}
                </select>
                {managerClients.length === 0 && (
                  <span className="mt-1 block text-pink">
                    No clients are assigned to you yet.
                  </span>
                )}
              </label>
            )}
            <textarea
              name="brief"
              required
              minLength={10}
              rows={4}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              placeholder="Brief (deliverables, style, min 10 chars)"
              className="input"
            />
            <input
              name="budget"
              type="number"
              min={0}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="Budget (₹ INR)"
              className="input"
            />
            <label className="block text-xs font-bold">
              Target deadline (optional)
              <input
                name="deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="input mt-1"
              />
            </label>
            <button className="btn w-full">Submit request</button>
            {msg && (
              <p role="alert" className="text-sm font-bold">
                {msg}
              </p>
            )}
          </form>
        )}
      </aside>
    </section>
  );
}
