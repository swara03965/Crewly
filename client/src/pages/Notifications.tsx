import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
export default function Notifications() {
  const { user, loading } = useAuth();
  const [items, setItems] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (user)
      api("/notifications")
        .then((r) => setItems(r.data))
        .catch((e) => setErr(e.message));
  }, [user]);
  if (loading) return <div className="skeleton m-8 h-40" />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-6xl">Notifications</h1>
        <button
          className="btn btn-alt"
          onClick={async () => {
            await api("/notifications/read-all", { method: "POST" });
            setItems(items?.map((i) => ({ ...i, read: true })) ?? null);
          }}
        >
          Mark all read
        </button>
      </div>
      {err && (
        <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
          {err}
        </p>
      )}
      {!items ? (
        <div className="skeleton mt-6 h-24" />
      ) : items.length === 0 ? (
        <div className="card mt-6 p-6 font-bold">Nothing yet.</div>
      ) : (
        items.map((n) => (
          <Link
            key={n._id}
            to={n.link || "/dashboard"}
            className={`card mt-4 block p-4 font-bold ${n.read ? "" : "bg-lime"}`}
          >
            {n.text}
            <span className="block text-xs font-normal">
              {new Date(n.createdAt).toLocaleString()}
            </span>
          </Link>
        ))
      )}
    </section>
  );
}