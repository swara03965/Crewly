import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { SERVICES, RATE_TYPES, formatINR } from "../brand";

export type Provider = {
  _id: string;
  user: { _id?: string; name: string };
  headline: string;
  bio: string;
  services: string[];
  niches: string[];
  platforms: string[];
  skills?: string[];
  languages?: string[];
  location?: string;
  responseTime?: string;
  rateType?: string;
  portfolioLinks?: { label: string; url: string }[];
  priceMin: number;
  priceMax: number;
  experienceYears: number;
  availability: string;
  ratingAvg: number;
  ratingCount: number;
  verified: boolean;
  isDemo: boolean;
};

export const Badges = ({ p }: { p: Provider }) => (
  <div className="flex flex-wrap gap-2">
    {p.isDemo && <span className="sticker bg-orange">Demo</span>}
    {p.verified && <span className="sticker bg-lime">Verified</span>}
    <span
      className={`sticker ${p.availability === "available" ? "bg-lime" : "bg-paper"}`}
    >
      {p.availability}
    </span>
    {p.location && <span className="sticker bg-paper">{p.location}</span>}
  </div>
);

export default function Discover() {
  const [sp, setSp] = useSearchParams();
  const [items, setItems] = useState<Provider[]>([]);
  const [meta, setMeta] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [list, setList] = useState(false);

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp);
    v ? n.set(k, v) : n.delete(k);
    if (k !== "page") n.delete("page");
    setSp(n);
  };

  const resetAll = () => setSp(new URLSearchParams());

  useEffect(() => {
    setLoading(true);
    setErr("");
    api<Provider[]>("/providers?" + sp.toString())
      .then((r) => {
        setItems(r.data);
        setMeta(r.meta);
      })
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, [sp]);

  const f = (k: string) => sp.get(k) || "";
  const activeService = f("service");
  const hasFilters = [
    "q",
    "service",
    "platform",
    "niche",
    "maxPrice",
    "minPrice",
    "minExp",
    "availability",
    "location",
    "language",
  ].some((k) => Boolean(sp.get(k)));

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-6xl">Discover talent</h1>
          <p className="mt-2 font-bold">
            Specialists across every creator category · All pricing in Indian
            Rupees (₹ INR)
          </p>
        </div>
        {hasFilters && (
          <button className="btn btn-alt" onClick={resetAll}>
            Clear filters
          </button>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Service categories">
        <button
          className={`btn px-3 py-2 text-xs ${!activeService ? "" : "btn-alt"}`}
          onClick={() => set("service", "")}
        >
          All categories
        </button>
        {Object.entries(SERVICES).map(([k, v]) => (
          <button
            key={k}
            className={`btn px-3 py-2 text-xs ${activeService === k ? "" : "btn-alt"}`}
            onClick={() => set("service", activeService === k ? "" : k)}
          >
            {v}
          </button>
        ))}
      </div>

      <form
        className="card mt-5 grid gap-3 bg-paper p-4 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="font-bold">
          Search
          <input
            className="input mt-1"
            value={f("q")}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Name, skill, tool, city…"
          />
        </label>
        <label className="font-bold">
          Service
          <select
            className="input mt-1"
            value={f("service")}
            onChange={(e) => set("service", e.target.value)}
          >
            <option value="">Any</option>
            {Object.entries(SERVICES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="font-bold">
          Platform
          <input
            className="input mt-1"
            value={f("platform")}
            onChange={(e) => set("platform", e.target.value)}
            placeholder="YouTube, Instagram, LinkedIn"
          />
        </label>
        <label className="font-bold">
          Niche
          <input
            className="input mt-1"
            value={f("niche")}
            onChange={(e) => set("niche", e.target.value)}
            placeholder="Tech, Finance, Gaming"
          />
        </label>
        <label className="font-bold">
          Max budget (₹)
          <input
            type="number"
            min={0}
            className="input mt-1"
            value={f("maxPrice")}
            onChange={(e) => set("maxPrice", e.target.value)}
            placeholder="e.g. 25000"
          />
        </label>
        <label className="font-bold">
          Min experience (yrs)
          <input
            type="number"
            min={0}
            className="input mt-1"
            value={f("minExp")}
            onChange={(e) => set("minExp", e.target.value)}
          />
        </label>
        <label className="font-bold">
          Availability
          <select
            className="input mt-1"
            value={f("availability")}
            onChange={(e) => set("availability", e.target.value)}
          >
            <option value="">Any</option>
            <option value="available">Available</option>
            <option value="limited">Limited</option>
          </select>
        </label>
        <label className="font-bold">
          Sort
          <select
            className="input mt-1"
            value={f("sort") || "rating"}
            onChange={(e) => set("sort", e.target.value)}
          >
            <option value="rating">Top rated</option>
            <option value="newest">Newest</option>
            <option value="priceAsc">Price: low to high</option>
            <option value="priceDesc">Price: high to low</option>
          </select>
        </label>
      </form>

      <div className="mt-4 flex items-center justify-between">
        <p className="font-bold">
          {meta ? `${meta.total} specialist${meta.total === 1 ? "" : "s"}` : " "}
        </p>
        <button className="btn btn-alt" onClick={() => setList(!list)}>
          {list ? "Grid view" : "List view"}
        </button>
      </div>

      {err && (
        <p role="alert" className="card mt-4 bg-pink p-4 font-bold">
          {err}
        </p>
      )}

      {loading ? (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="skeleton h-52" />
          ))}
        </div>
      ) : !err && items.length === 0 ? (
        <div className="card mt-6 p-10 text-center">
          <h2 className="text-3xl">No matches</h2>
          <p className="mt-2 font-medium">
            Try loosening or clearing one of your filters.
          </p>
          {hasFilters && (
            <button className="btn mt-4" onClick={resetAll}>
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div
          className={`mt-6 grid gap-6 ${list ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}
        >
          {items.map((p) => (
            <Link
              key={p._id}
              to={`/talent/${p._id}`}
              className="card flex flex-col justify-between p-5 transition-transform hover:-translate-y-1"
            >
              <div>
                <Badges p={p} />
                <h3 className="mt-3 text-3xl">{p.user?.name}</h3>
                <p className="mt-1 font-medium">
                  {p.headline || "Profile setup in progress"}
                </p>

                {p.services?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.services.map((s) => (
                      <span
                        key={s}
                        className="border-2 border-ink bg-cobalt px-2 py-0.5 text-xs font-bold uppercase text-paper"
                      >
                        {SERVICES[s] || s}
                      </span>
                    ))}
                  </div>
                )}

                {(p.platforms?.length > 0 || (p.skills && p.skills.length > 0)) && (
                  <p className="mt-3 text-xs font-bold opacity-80">
                    {[
                      p.platforms?.slice(0, 3).join(", "),
                      p.skills?.slice(0, 2).join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>

              <div className="mt-4 border-t-2 border-ink pt-3 text-sm font-bold">
                <span>
                  {formatINR(p.priceMin)}–{formatINR(p.priceMax)}
                  {p.rateType ? ` ${RATE_TYPES[p.rateType] || ""}` : ""}
                </span>
                <span className="block text-xs font-medium">
                  {p.experienceYears} yrs exp ·{" "}
                  {p.ratingCount
                    ? `${p.ratingAvg.toFixed(1)}★ (${p.ratingCount} review${p.ratingCount === 1 ? "" : "s"})`
                    : "New to Crewly"}
                  {p.languages?.length ? ` · ${p.languages.join(", ")}` : ""}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {meta && meta.pages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-4">
          <button
            className="btn btn-alt"
            disabled={meta.page <= 1}
            onClick={() => set("page", String(meta.page - 1))}
          >
            Prev
          </button>
          <span className="font-bold">
            Page {meta.page} / {meta.pages}
          </span>
          <button
            className="btn btn-alt"
            disabled={meta.page >= meta.pages}
            onClick={() => set("page", String(meta.page + 1))}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
