import { FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
const Shell = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="mx-auto max-w-md px-4 py-16">
    <div className="card p-6">
      <h1 className="text-5xl">{title}</h1>
      {children}
    </div>
  </section>
);
export function Forgot() {
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const go = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await api("/auth/forgot", {
        method: "POST",
        body: { email: new FormData(e.currentTarget).get("email") },
      });
      setDone(true);
    } catch (x: any) {
      setErr(x.message);
    }
  };
  return (
    <Shell title="Reset password">
      {done ? (
        <p role="status" className="mt-4 font-bold">
          If that email has an account, a reset link has been prepared. Email
          delivery needs a mail provider to be configured on the server.
        </p>
      ) : (
        <form onSubmit={go} className="mt-4 space-y-4">
          <input
            name="email"
            type="email"
            required
            placeholder="Email"
            aria-label="Email"
            className="input"
          />
          {err && (
            <p role="alert" className="font-bold">
              {err}
            </p>
          )}
          <button className="btn w-full">Send reset link</button>
        </form>
      )}
    </Shell>
  );
}
export function Reset() {
  const [sp] = useSearchParams();
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const go = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      await api("/auth/reset", {
        method: "POST",
        body: {
          token: sp.get("token"),
          password: new FormData(e.currentTarget).get("password"),
        },
      });
      setDone(true);
    } catch (x: any) {
      setErr(
        x.message +
          (x.details
            ? ": " + x.details.map((d: any) => d.message).join(", ")
            : ""),
      );
    }
  };
  return (
    <Shell title="New password">
      {done ? (
        <p role="status" className="mt-4 font-bold">
          Password updated.{" "}
          <Link className="underline" to="/login">
            Log in
          </Link>
        </p>
      ) : (
        <form onSubmit={go} className="mt-4 space-y-4">
          <input
            name="password"
            type="password"
            required
            minLength={10}
            placeholder="New password (10+ characters)"
            aria-label="New password"
            autoComplete="new-password"
            className="input"
          />
          {err && (
            <p role="alert" className="font-bold">
              {err}
            </p>
          )}
          <button className="btn w-full">Set password</button>
        </form>
      )}
    </Shell>
  );
}
