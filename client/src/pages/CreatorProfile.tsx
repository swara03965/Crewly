import { FormEvent, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";

import { api } from "../api";
import { useAuth } from "../auth";

export default function CreatorProfile() {
  const { user, loading } = useAuth();
  const [p, setP] = useState<any>(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (user?.role === "creator") {
      api("/creators/me/profile")
        .then((r) => setP(r.data))
        .catch((e) => setErr(e.message));
    }
  }, [user]);

  if (loading) return <div className="skeleton m-8 h-40" />;
  if (user?.role !== "creator") return <Navigate to="/" replace />;

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setOk(false);
    setErr("");

    try {
      const r = await api("/creators/me/profile", {
        method: "PUT",
        body: {
          bio: f.get("bio"),
          niche: f.get("niche"),
          location: f.get("location"),
          platforms: String(f.get("platforms"))
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
          audienceSize: Number(f.get("audience")),
          contentGoals: f.get("goals"),
          budget: Number(f.get("budget")),
        },
      });

      setP(r.data);
      setOk(true);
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

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-6xl">Creator profile</h1>

      {err && (
        <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
          {err}
        </p>
      )}

      {ok && (
        <p role="status" className="card mt-4 bg-lime p-3 font-bold">
          Saved.
        </p>
      )}

      {!p ? (
        <div className="skeleton mt-6 h-64" />
      ) : (
        <form onSubmit={save} className="card mt-6 space-y-4 p-5">
          <label className="block font-bold">
            Bio
            <textarea
              name="bio"
              maxLength={2000}
              rows={4}
              defaultValue={p.bio}
              className="input mt-1"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="font-bold">
              Niche
              <input
                name="niche"
                maxLength={80}
                defaultValue={p.niche}
                className="input mt-1"
              />
            </label>

            <label className="font-bold">
              Location
              <input
                name="location"
                maxLength={80}
                defaultValue={p.location}
                className="input mt-1"
              />
            </label>

            <label className="font-bold">
              Platforms (comma separated)
              <input
                name="platforms"
                defaultValue={p.platforms.join(", ")}
                className="input mt-1"
              />
            </label>

            <label className="font-bold">
              Audience size
              <input
                name="audience"
                type="number"
                min={0}
                defaultValue={p.audienceSize}
                className="input mt-1"
              />
            </label>

            <label className="font-bold">
              Typical budget (₹)
              <input
                name="budget"
                type="number"
                min={0}
                defaultValue={p.budget}
                className="input mt-1"
              />
            </label>
          </div>

          <label className="block font-bold">
            Content goals
            <textarea
              name="goals"
              maxLength={1000}
              rows={3}
              defaultValue={p.contentGoals}
              className="input mt-1"
            />
          </label>

          <button className="btn w-full">Save profile</button>
        </form>
      )}
    </section>
  );
}
