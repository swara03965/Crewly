import { FormEvent, ReactNode, useState } from "react";
import { api } from "../api";
import { BRAND } from "../brand";

const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mx-auto max-w-3xl px-4 py-14">
    <h1 className="text-6xl">{title}</h1>
    <div className="mt-6 space-y-4 text-lg font-medium">{children}</div>
  </section>
);

const Note = () => (
  <p className="card bg-lime p-3 text-base font-bold">
    Standard platform policy template. Review with counsel before external
    commercial launch.
  </p>
);

export const About = () => (
  <Page title="About">
    <p>
      {BRAND.name} is an end-to-end marketplace and operations workspace where
      creators discover verified video editors, thumbnail designers, social media
      managers, talent managers, brand deal strategists, and agencies across
      India.
    </p>
    <p>
      Every listing, proposal, and invoice is denominated in Indian Rupees (₹
      INR), paired with project tasks, file review workflows, direct messaging,
      agency workspaces, and a content planning calendar.
    </p>
  </Page>
);

export const Terms = () => (
  <Page title="Terms of use">
    <Note />
    <p>
      Use the service lawfully and honestly. Do not impersonate others, post
      misleading profiles or reviews, or misuse other users' content.
    </p>
    <p>
      Project budgets and invoices are tracked in Indian Rupees (₹ INR). Built-in
      invoice tracking records agreement and payment status locally; external
      payment gateway transfers are not processed automatically inside the app.
    </p>
    <p>Accounts that violate these terms may be suspended.</p>
  </Page>
);

export const Privacy = () => (
  <Page title="Privacy">
    <Note />
    <p>
      We store the account details you provide (name, email, hashed password),
      your profile, projects, messages, uploaded files, and calendar entries so
      the service can operate.
    </p>
    <p>
      Passwords are hashed with bcrypt and never stored in plain text. Messages,
      project deliverables, and agency workspaces are visible only to authorized
      participants and administrators acting on moderation reports.
    </p>
  </Page>
);

const QA = [
  [
    "What currency is used across the platform?",
    "All pricing, budgets, proposals, and invoices across Crewly are shown and stored in Indian Rupees (₹ INR).",
  ],
  [
    "Does Crewly publish directly to Instagram or YouTube?",
    'No. The calendar is for team planning and editorial tracking. "Published" is a status label you update yourself.',
  ],
  [
    "How do invoices work?",
    "Providers generate an INR invoice from any active or completed project, and creators can mark invoices as paid once settled.",
  ],
  [
    "How are reviews verified?",
    "Reviews unlock only for the creator and provider who participated in a completed collaboration, limited to one review per participant.",
  ],
];

export const Faq = () => (
  <Page title="FAQ">
    {QA.map(([q, a]) => (
      <details key={q} className="card p-4">
        <summary className="cursor-pointer font-bold">{q}</summary>
        <p className="mt-2">{a}</p>
      </details>
    ))}
  </Page>
);

export function Contact() {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState("");
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("busy");
    setErr("");
    try {
      await api("/contact", {
        method: "POST",
        body: {
          name: f.get("name"),
          email: f.get("email"),
          message: f.get("message"),
        },
      });
      setState("done");
    } catch (x: any) {
      setErr(
        x.message +
          (x.details
            ? ": " + x.details.map((d: any) => d.message).join(", ")
            : ""),
      );
      setState("idle");
    }
  };
  return (
    <Page title="Contact">
      {state === "done" ? (
        <p role="status" className="card bg-lime p-4 font-bold">
          Message received. Thank you.
        </p>
      ) : (
        <form onSubmit={send} className="card space-y-3 p-5">
          <input
            name="name"
            required
            minLength={2}
            placeholder="Name"
            aria-label="Name"
            className="input"
          />
          <input
            name="email"
            type="email"
            required
            placeholder="Email"
            aria-label="Email"
            className="input"
          />
          <textarea
            name="message"
            required
            minLength={10}
            rows={5}
            placeholder="Message"
            aria-label="Message"
            className="input"
          />
          {err && (
            <p role="alert" className="font-bold">
              {err}
            </p>
          )}
          <button className="btn" disabled={state === "busy"}>
            {state === "busy" ? "Sending…" : "Send"}
          </button>
        </form>
      )}
    </Page>
  );
}
