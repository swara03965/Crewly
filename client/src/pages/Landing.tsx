import { Link } from "react-router-dom";
import { SERVICES, SERVICE_DETAILS, BRAND } from "../brand";

const words = [
  "EDITORS",
  "THUMBNAIL DESIGNERS",
  "SOCIAL MANAGERS",
  "TALENT MANAGERS",
  "BRAND DEAL PROS",
  "AGENCIES",
];

const steps = [
  [
    "01",
    "Find",
    "Search and filter verified Indian creator talent by service, niche, platform, language, and INR (₹) budget.",
  ],
  [
    "02",
    "Brief & Propose",
    "Send a direct project brief or pick a fixed-price ₹ package, compare proposals, and lock in timelines.",
  ],
  [
    "03",
    "Ship & Invoice",
    "Track tasks, upload deliverables for approval, schedule your content calendar, and settle INR invoices.",
  ],
];

const faq = [
  [
    "What currency are prices and invoices in?",
    "Every profile rate range, service package, project proposal, and invoice across Crewly is priced in Indian Rupees (₹ INR).",
  ],
  [
    "Can I hire across all 6 creator service categories?",
    "Yes. Browse verified video editors, thumbnail designers, social media managers, talent managers, brand deal closers, and full-service agencies.",
  ],
  [
    "How do projects, files, and approvals work?",
    "Once a creator accepts a proposal, a shared project workspace opens with task tracking, asset uploads/approvals, direct messaging, and a linked content calendar.",
  ],
  [
    "Do you publish directly to Instagram or YouTube?",
    "No. The content calendar is built for planning and team status tracking; Published is a manual workflow stage.",
  ],
];

export default function Landing() {
  return (
    <>
      <section className="relative overflow-hidden border-b-[3px] border-ink">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:grid-cols-[1.4fr_1fr] md:py-24">
          <div>
            <span className="sticker bg-orange">
              Creator marketplace · ₹ INR
            </span>
            <h1 className="mt-4 text-6xl sm:text-8xl">
              Your content.
              <br />
              <span className="bg-lime px-2">Your crew.</span>
              <br />
              Your rules.
            </h1>
            <p className="mt-6 max-w-xl text-lg font-medium">
              {BRAND.name} connects creators with video editors, thumbnail
              designers, social media managers, talent managers, brand deal
              strategists, and agencies—with transparent INR pricing and one
              workspace to ship.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link to="/discover" className="btn">
                Find talent
              </Link>
              <Link to="/signup" className="btn btn-alt">
                Offer your services
              </Link>
            </div>
          </div>
          <div className="relative hidden md:block" aria-hidden>
            <div className="card absolute right-0 top-4 h-64 w-64 rotate-3 bg-cobalt" />
            <div className="card halftone absolute bottom-0 left-6 h-52 w-52 -rotate-6 bg-pink" />
            <div className="card absolute left-16 top-16 flex h-40 w-40 items-center justify-center bg-lime font-display text-6xl">
              ★
            </div>
          </div>
        </div>
      </section>
      <div
        className="overflow-hidden border-b-[3px] border-ink bg-ink py-3 text-paper"
        aria-hidden
      >
        <div className="marquee-track flex w-max gap-10 font-display text-2xl uppercase">
          {[...words, ...words, ...words, ...words].map((w, i) => (
            <span key={i}>
              {w} <span className="text-lime">✦</span>
            </span>
          ))}
        </div>
      </div>
      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="text-5xl">Service categories</h2>
        <p className="mt-2 font-bold">
          Specialists and packages across every stage of creator production.
        </p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(SERVICES).map(([k, v], i) => {
            const detail = SERVICE_DETAILS[k];
            return (
              <Link
                key={k}
                to={`/discover?service=${k}`}
                className={`card flex flex-col justify-between p-6 transition-transform hover:-translate-y-1 ${["bg-lime", "bg-white", "bg-orange", "bg-white", "bg-pink", "bg-white"][i % 6]}`}
              >
                <div>
                  <div className="font-display text-3xl uppercase">{v}</div>
                  {detail && (
                    <p className="mt-2 text-sm font-medium">{detail.summary}</p>
                  )}
                </div>
                <div className="mt-4">
                  {detail && (
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {detail.tags.map((tag) => (
                        <span
                          key={tag}
                          className="border-2 border-ink bg-paper px-2 py-0.5 text-xs font-bold uppercase"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="text-sm font-bold underline">
                    Browse {v} →
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
      <section className="border-y-[3px] border-ink bg-cobalt py-20 text-paper">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-5xl">How it works</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {steps.map(([n, t, d]) => (
              <div key={n} className="card bg-paper p-6 text-ink">
                <div className="font-display text-6xl text-pink">{n}</div>
                <h3 className="mt-2 text-3xl">{t}</h3>
                <p className="mt-2 font-medium">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="text-5xl">Creator & crew workflows</h2>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <figure className="card p-6">
            <blockquote className="text-xl font-bold">
              “Moving from WhatsApp chaos to Crewly’s brief, deliverable review,
              and ₹7,500 per-edit packages cut our YouTube turnaround in half.”
            </blockquote>
            <figcaption className="mt-3 text-sm font-bold">
              — Siddharth Verma · TechWithSid (320K YouTube)
            </figcaption>
          </figure>
          <figure className="card p-6">
            <blockquote className="text-xl font-bold">
              “Having a single place for Reels growth calendars, media kit rate
              cards, and agency deliverables makes scaling creator teams effortless.”
            </blockquote>
            <figcaption className="mt-3 text-sm font-bold">
              — Priya Deshmukh · RupeeWise Priya (185K Creators)
            </figcaption>
          </figure>
        </div>
      </section>
      <section className="mx-auto max-w-3xl px-4 pb-24">
        <h2 className="text-5xl">FAQ</h2>
        <div className="mt-6 space-y-3">
          {faq.map(([q, a]) => (
            <details key={q} className="card p-4">
              <summary className="cursor-pointer font-bold">{q}</summary>
              <p className="mt-2">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
