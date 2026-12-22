import { FormEvent, useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { SERVICES, formatINR } from "../brand";
import { Modal } from "../Modal";

const splitDeliverables = (raw: FormDataEntryValue | null) =>
  String(raw || "")
    .split(/\n|,/)
    .map((x) => x.trim())
    .filter(Boolean);

export default function Listings() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<any[] | null>(null);
  const [editing, setEditing] = useState<any>(null);
  const [err, setErr] = useState("");

  const load = useCallback(
    () =>
      api("/listings/mine")
        .then((r) => setItems(r.data))
        .catch((e) => setErr(e.message)),
    [],
  );

  useEffect(() => {
    if (user?.role === "provider") {
      load();
    }
  }, [user, load]);

  if (loading) {
    return <div className="skeleton m-8 h-40" />;
  }

  if (user?.role !== "provider") {
    return <Navigate to="/" replace />;
  }

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setErr("");
      await load();
    } catch (x: any) {
      setErr(
        x.message +
          (x.details
            ? ": " +
              x.details.map((d: any) => `${d.path} ${d.message}`).join(", ")
            : ""),
      );
    }
  };

  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const el = e.currentTarget;

    run(async () => {
      await api("/listings", {
        method: "POST",
        body: {
          title: f.get("title"),
          category: f.get("category"),
          description: f.get("description"),
          deliverables: splitDeliverables(f.get("deliverables")),
          price: Number(f.get("price")),
          deliveryDays: Number(f.get("days")),
        },
      });
      el.reset();
    });
  };

  const saveEdit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    run(async () => {
      await api(`/listings/${editing._id}`, {
        method: "PATCH",
        body: {
          title: f.get("title"),
          category: f.get("category"),
          description: f.get("description"),
          deliverables: splitDeliverables(f.get("deliverables")),
          price: Number(f.get("price")),
          deliveryDays: Number(f.get("days")),
        },
      });
      setEditing(null);
    });
  };

  return (
    <section className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-6xl">Service listings</h1>
      <p className="mt-2 font-bold">
        Publish fixed-price ₹ INR packages across your service categories.
      </p>

      {err && (
        <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
          {err}
        </p>
      )}

      <form onSubmit={add} className="card mt-6 space-y-3 p-4">
        <h2 className="text-3xl">New package</h2>

        <input
          name="title"
          required
          minLength={3}
          placeholder="Title (e.g. 10-minute YouTube Retention Edit)"
          className="input"
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <select name="category" required className="input" aria-label="Category">
            {Object.entries(SERVICES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input
            name="price"
            type="number"
            min={0}
            required
            placeholder="Price (₹)"
            className="input"
          />
          <input
            name="days"
            type="number"
            min={1}
            defaultValue={7}
            className="input"
            aria-label="Delivery days"
          />
        </div>

        <textarea
          name="description"
          placeholder="What's included in this package"
          className="input"
        />
        <input
          name="deliverables"
          placeholder="Deliverables (comma separated, e.g. 4K Export, Thumbnail A/B, 2 Revisions)"
          className="input"
        />
        <button className="btn">Create listing</button>
      </form>

      {!items ? (
        <div className="skeleton mt-6 h-24" />
      ) : items.length === 0 ? (
        <div className="card mt-6 p-6 font-bold">
          No listings yet. Create your first package above.
        </div>
      ) : (
        items.map((l) => (
          <div
            key={l._id}
            className="card mt-4 flex flex-wrap items-start justify-between gap-3 p-4"
          >
            <div>
              <span className="sticker bg-paper">
                {SERVICES[l.category] || l.category}
              </span>
              <h3 className="mt-2 text-2xl">{l.title}</h3>
              <p className="text-sm font-bold">
                {formatINR(l.price)} · {l.deliveryDays} days ·{" "}
                {l.active ? "Active" : "Hidden"}
              </p>
              {l.description && <p className="mt-1 text-sm">{l.description}</p>}
              {l.deliverables?.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs font-medium">
                  {l.deliverables.map((d: string, i: number) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                className="btn btn-alt"
                onClick={() => setEditing(l)}
              >
                Edit
              </button>
              <button
                className="btn btn-alt"
                onClick={() =>
                  run(() =>
                    api(`/listings/${l._id}`, {
                      method: "PATCH",
                      body: { active: !l.active },
                    }),
                  )
                }
              >
                {l.active ? "Hide" : "Show"}
              </button>

              <button
                className="btn btn-dark"
                onClick={() =>
                  confirm("Delete this listing?") &&
                  run(() => api(`/listings/${l._id}`, { method: "DELETE" }))
                }
              >
                Delete
              </button>
            </div>
          </div>
        ))
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Edit package"
      >
        {editing && (
          <form key={editing._id} onSubmit={saveEdit} className="mt-4 space-y-3">
            <input
              name="title"
              required
              minLength={3}
              defaultValue={editing.title}
              className="input"
            />
            <select
              name="category"
              required
              defaultValue={SERVICES[editing.category] ? editing.category : "video-editing"}
              className="input"
            >
              {Object.entries(SERVICES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                name="price"
                type="number"
                min={0}
                required
                defaultValue={editing.price}
                placeholder="Price (₹)"
                className="input"
              />
              <input
                name="days"
                type="number"
                min={1}
                defaultValue={editing.deliveryDays}
                aria-label="Delivery days"
                className="input"
              />
            </div>
            <textarea
              name="description"
              defaultValue={editing.description}
              className="input"
            />
            <input
              name="deliverables"
              defaultValue={(editing.deliverables || []).join(", ")}
              placeholder="Deliverables (comma separated)"
              className="input"
            />
            <div className="flex gap-2">
              <button className="btn">Save changes</button>
              <button
                type="button"
                className="btn btn-alt"
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
