import { FormEvent, useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";

import { api } from "../api";
import { useAuth } from "../auth";

const STATUSES = [
  "Idea",
  "In Progress",
  "In Review",
  "Approved",
  "Scheduled",
  "Published",
];
const day = (d: Date) => d.toISOString().slice(0, 10);

export default function Calendar() {
  const { user, loading } = useAuth();

  const [m, setM] = useState(() => {
    const d = new Date();
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), 1));
  });

  const [view, setView] = useState<"month" | "week">("month");

  const [wk, setWk] = useState(() => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d;
  });

  const [items, setItems] = useState<any[]>([]);
  const [sel, setSel] = useState<any>(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    const from = view === "month" ? m : wk;
    const to =
      view === "month"
        ? new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))
        : new Date(wk.getTime() + 7 * 864e5);

    api(`/content?from=${from.toISOString()}&to=${to.toISOString()}`)
      .then((r) => setItems(r.data))
      .catch((e) => setErr(e.message));
  }, [m, wk, view]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (loading) return <div className="skeleton m-8 h-40" />;
  if (!user) return <Navigate to="/login" replace />;

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setErr("");
      await load();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const el = e.currentTarget;

    run(async () => {
      await api("/content", {
        method: "POST",
        body: {
          title: f.get("title"),
          dueDate: `${f.get("date")}T12:00:00Z`,
          platform: f.get("platform"),
          contentType: f.get("type"),
          status: f.get("status"),
        },
      });

      el.reset();
    });
  };

  const days = new Date(
    Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const offset = m.getUTCDay();
  const cells = [
    ...Array(offset).fill(null),
    ...Array.from(
      { length: days },
      (_, i) => new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth(), i + 1)),
    ),
  ];

  const patch = (body: object) =>
    run(async () => {
      const r = await api(`/content/${sel._id}`, {
        method: "PATCH",
        body,
      });

      setSel(r.data);
    });

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-6xl">Content calendar</h1>
      <p className="mt-2 text-sm font-bold">
        Planning only. “Published” is a label you set yourself; nothing is
        posted to any network.
      </p>

      {err && (
        <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
          {err}
        </p>
      )}

      <div className="mt-4 flex gap-2" role="group" aria-label="View">
        <button
          className={`btn ${view === "month" ? "" : "btn-alt"}`}
          onClick={() => setView("month")}
        >
          Month
        </button>
        <button
          className={`btn ${view === "week" ? "" : "btn-alt"}`}
          onClick={() => setView("week")}
        >
          Week
        </button>
      </div>

      {view === "month" ? (
        <>
          <div className="mt-6 flex items-center gap-3">
            <button
              className="btn btn-alt"
              onClick={() =>
                setM(
                  new Date(
                    Date.UTC(m.getUTCFullYear(), m.getUTCMonth() - 1, 1),
                  ),
                )
              }
            >
              Prev
            </button>
            <h2 className="text-3xl">
              {m.toLocaleString(undefined, {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </h2>
            <button
              className="btn btn-alt"
              onClick={() =>
                setM(
                  new Date(
                    Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1),
                  ),
                )
              }
            >
              Next
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <div className="grid min-w-[42rem] grid-cols-7 border-[3px] border-ink bg-white">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div
                  key={d}
                  className="border-b-[3px] border-ink bg-ink p-1 text-center text-xs font-bold uppercase text-paper"
                >
                  {d}
                </div>
              ))}

              {cells.map((d, i) => (
                <div key={i} className="min-h-24 border border-ink/30 p-1">
                  {d && (
                    <>
                      <div className="text-xs font-bold">{d.getUTCDate()}</div>
                      {items
                        .filter((it) => it.dueDate.slice(0, 10) === day(d))
                        .map((it) => (
                          <button
                            key={it._id}
                            onClick={() => setSel(it)}
                            className={`mt-1 block w-full truncate border-2 border-ink px-1 text-left text-xs font-bold ${
                              sel?._id === it._id ? "bg-lime" : "bg-paper"
                            }`}
                          >
                            {it.title}
                          </button>
                        ))}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="mt-6 flex items-center gap-3">
            <button
              className="btn btn-alt"
              onClick={() => setWk(new Date(wk.getTime() - 7 * 864e5))}
            >
              Prev
            </button>
            <h2 className="text-3xl">Week of {day(wk)}</h2>
            <button
              className="btn btn-alt"
              onClick={() => setWk(new Date(wk.getTime() + 7 * 864e5))}
            >
              Next
            </button>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-7">
            {Array.from(
              { length: 7 },
              (_, i) => new Date(wk.getTime() + i * 864e5),
            ).map((d) => (
              <div key={+d} className="card min-h-32 p-2">
                <div className="text-xs font-bold uppercase">
                  {d.toLocaleDateString(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    timeZone: "UTC",
                  })}
                </div>

                {items
                  .filter((it) => it.dueDate.slice(0, 10) === day(d))
                  .map((it) => (
                    <button
                      key={it._id}
                      onClick={() => setSel(it)}
                      className={`mt-1 block w-full border-2 border-ink px-1 text-left text-xs font-bold ${
                        sel?._id === it._id ? "bg-lime" : "bg-paper"
                      }`}
                    >
                      {it.title}
                      <span className="block font-normal">{it.status}</span>
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <form onSubmit={add} className="card space-y-2 p-4">
          <h2 className="text-3xl">Add entry</h2>
          <input name="title" required placeholder="Title" className="input" />
          <input
            name="date"
            type="date"
            required
            className="input"
            aria-label="Due date"
          />

          <div className="grid grid-cols-2 gap-2">
            <input name="platform" placeholder="Platform" className="input" />
            <input
              name="type"
              placeholder="Type"
              defaultValue="video"
              className="input"
            />
          </div>

          <select name="status" className="input" aria-label="Status">
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <button className="btn w-full">Add</button>
        </form>

        <div className="card p-4">
          <h2 className="text-3xl">{sel ? sel.title : "Select an entry"}</h2>

          {sel && (
            <div className="mt-3 space-y-2">
              <label className="block font-bold">
                Status
                <select
                  className="input mt-1"
                  value={sel.status}
                  onChange={(e) => patch({ status: e.target.value })}
                >
                  {STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>

              <label className="block font-bold">
                Move to date
                <input
                  type="date"
                  className="input mt-1"
                  value={sel.dueDate.slice(0, 10)}
                  onChange={(e) =>
                    e.target.value &&
                    patch({ dueDate: `${e.target.value}T12:00:00Z` })
                  }
                />
              </label>

              <label className="block font-bold">
                Caption
                <textarea
                  className="input mt-1"
                  defaultValue={sel.caption}
                  onBlur={(e) =>
                    e.target.value !== sel.caption &&
                    patch({ caption: e.target.value })
                  }
                />
              </label>

              <button
                className="btn btn-alt"
                onClick={() =>
                  confirm("Delete this entry?") &&
                  run(async () => {
                    await api(`/content/${sel._id}`, { method: "DELETE" });
                    setSel(null);
                  })
                }
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
