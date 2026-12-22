import { FormEvent, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { SERVICES, RATE_TYPES } from "../brand";

const list = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export default function ProviderProfile() {
  const { user, loading } = useAuth();
  const [p, setP] = useState<any>(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user?.role === "provider")
      api("/providers/me/profile")
        .then((r) => setP(r.data))
        .catch((e) => setErr(e.message));
  }, [user]);

  if (loading) return <div className="skeleton m-8 h-40" />;
  if (user?.role !== "provider") return <Navigate to="/" replace />;

  const toggle = (k: string) =>
    setP({
      ...p,
      services: p.services.includes(k)
        ? p.services.filter((x: string) => x !== k)
        : [...p.services, k],
    });

  const addLink = () =>
    setP({
      ...p,
      portfolioLinks: [...(p.portfolioLinks || []), { label: "", url: "" }],
    });

  const updateLink = (idx: number, field: "label" | "url", val: string) => {
    const next = [...(p.portfolioLinks || [])];
    next[idx] = { ...next[idx], [field]: val };
    setP({ ...p, portfolioLinks: next });
  };

  const removeLink = (idx: number) =>
    setP({
      ...p,
      portfolioLinks: (p.portfolioLinks || []).filter(
        (_: any, i: number) => i !== idx,
      ),
    });

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true);
    setOk(false);
    setErr("");
    try {
      const cleanLinks = (p.portfolioLinks || []).filter(
        (x: any) => x.label?.trim() && x.url?.trim(),
      );
      const r = await api("/providers/me/profile", {
        method: "PUT",
        body: {
          headline: f.get("headline"),
          bio: f.get("bio"),
          services: p.services,
          niches: list(String(f.get("niches"))),
          platforms: list(String(f.get("platforms"))),
          skills: list(String(f.get("skills"))),
          languages: list(String(f.get("languages"))),
          location: f.get("location"),
          responseTime: f.get("responseTime"),
          rateType: f.get("rateType"),
          portfolioLinks: cleanLinks,
          priceMin: Number(f.get("priceMin")),
          priceMax: Number(f.get("priceMax")),
          experienceYears: Number(f.get("exp")),
          availability: f.get("availability"),
          published: f.get("published") === "on",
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
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-6xl">Your profile</h1>
      <p className="mt-2 font-bold">
        Complete this so creators can find and hire you (rates in ₹ INR).
      </p>
      {err && (
        <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
          {err}
        </p>
      )}
      {ok && (
        <p role="status" className="card mt-4 bg-lime p-3 font-bold">
          Profile saved.
        </p>
      )}
      {!p ? (
        <div className="skeleton mt-6 h-64" />
      ) : (
        <form onSubmit={save} className="card mt-6 space-y-4 p-5">
          <label className="block font-bold">
            Headline
            <input
              name="headline"
              maxLength={120}
              defaultValue={p.headline}
              placeholder="e.g. YouTube Retention Editor & Reels Cut Specialist"
              className="input mt-1"
            />
          </label>
          <label className="block font-bold">
            Bio
            <textarea
              name="bio"
              maxLength={2000}
              rows={5}
              defaultValue={p.bio}
              placeholder="Describe your process, turnaround, and notable results…"
              className="input mt-1"
            />
          </label>
          <fieldset>
            <legend className="font-bold">Services</legend>
            <div className="mt-1 flex flex-wrap gap-3">
              {Object.entries(SERVICES).map(([k, v]) => (
                <label key={k} className="flex gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={p.services.includes(k)}
                    onChange={() => toggle(k)}
                  />
                  {v}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="font-bold">
              Niches (comma separated)
              <input
                name="niches"
                defaultValue={(p.niches || []).join(", ")}
                placeholder="Tech, Finance, Gaming"
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Platforms (comma separated)
              <input
                name="platforms"
                defaultValue={(p.platforms || []).join(", ")}
                placeholder="YouTube, Instagram Reels, LinkedIn"
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Tools & skills (comma separated)
              <input
                name="skills"
                defaultValue={(p.skills || []).join(", ")}
                placeholder="Premiere Pro, Photoshop, Notion"
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Languages (comma separated)
              <input
                name="languages"
                defaultValue={(p.languages || []).join(", ")}
                placeholder="English, Hindi, Tamil"
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Location
              <input
                name="location"
                maxLength={80}
                defaultValue={p.location || ""}
                placeholder="e.g. Mumbai, India"
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Typical response time
              <input
                name="responseTime"
                maxLength={40}
                defaultValue={p.responseTime || ""}
                placeholder="e.g. Within 4 hours"
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Price from (₹)
              <input
                name="priceMin"
                type="number"
                min={0}
                defaultValue={p.priceMin}
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Price to (₹)
              <input
                name="priceMax"
                type="number"
                min={0}
                defaultValue={p.priceMax}
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Pricing unit
              <select
                name="rateType"
                defaultValue={p.rateType || "per-project"}
                className="input mt-1"
              >
                {Object.entries(RATE_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.replace("/ ", "Per ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="font-bold">
              Experience (years)
              <input
                name="exp"
                type="number"
                min={0}
                max={60}
                defaultValue={p.experienceYears}
                className="input mt-1"
              />
            </label>
            <label className="font-bold">
              Availability
              <select
                name="availability"
                defaultValue={p.availability}
                className="input mt-1"
              >
                <option value="available">Available</option>
                <option value="limited">Limited</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </label>
          </div>

          <fieldset className="border-t-2 border-ink pt-4">
            <div className="flex items-center justify-between">
              <legend className="font-bold">Portfolio & sample links</legend>
              <button
                type="button"
                className="btn btn-alt px-3 py-1 text-xs"
                onClick={addLink}
              >
                + Add link
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {(p.portfolioLinks || []).map((lnk: any, idx: number) => (
                <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                  <input
                    value={lnk.label || ""}
                    onChange={(e) => updateLink(idx, "label", e.target.value)}
                    placeholder="Label (e.g. Showreel)"
                    className="input"
                  />
                  <input
                    value={lnk.url || ""}
                    onChange={(e) => updateLink(idx, "url", e.target.value)}
                    placeholder="https://..."
                    className="input"
                  />
                  <button
                    type="button"
                    className="btn btn-dark px-3"
                    onClick={() => removeLink(idx)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </fieldset>

          <label className="flex gap-2 font-bold">
            <input
              name="published"
              type="checkbox"
              defaultChecked={p.published}
            />
            Visible in Discover
          </label>
          <button className="btn w-full" disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </button>
        </form>
      )}
    </section>
  );
}
