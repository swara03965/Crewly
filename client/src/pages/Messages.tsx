import { FormEvent, useCallback, useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
export default function Messages() {
  const { user, loading } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [convs, setConvs] = useState<any[]>([]);
  const [msgs, setMsgs] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const cur = sp.get("c");
  const loadList = useCallback(
    () =>
      api("/conversations")
        .then((r) => setConvs(r.data))
        .catch((e) => setErr(e.message)),
    [],
  );
  const loadMsgs = useCallback(() => {
    if (cur)
      api(`/conversations/${cur}/messages`)
        .then((r) => setMsgs(r.data))
        .catch((e) => setErr(e.message));
  }, [cur]);
  useEffect(() => {
    if (!user) return;
    loadList();
    loadMsgs();
    const t = setInterval(() => {
      loadList();
      loadMsgs();
    }, 10000);
    return () => clearInterval(t);
  }, [user, loadList, loadMsgs]); // polling, not websockets
  if (loading) return <div className="skeleton m-8 h-40" />;
  if (!user) return <Navigate to="/login" replace />;
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = String(new FormData(e.currentTarget).get("body"));
    e.currentTarget.reset();
    try {
      await api(`/conversations/${cur}/messages`, {
        method: "POST",
        body: { body },
      });
      loadMsgs();
      loadList();
    } catch (x: any) {
      setErr(x.message);
    }
  };
  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-6xl">Messages</h1>
      {err && (
        <p role="alert" className="card mt-4 bg-pink p-3 font-bold">
          {err}
        </p>
      )}
      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_2fr]">
        <div className="space-y-3">
          {convs.length === 0 && (
            <div className="card p-4 font-bold">
              No conversations yet. Open one from a request on your dashboard.
            </div>
          )}
          {convs.map((c) => (
            <button
              key={c._id}
              onClick={() => setSp({ c: c._id })}
              className={`card flex w-full justify-between p-3 text-left font-bold ${c._id === cur ? "bg-lime" : ""}`}
            >
              {c.with?.name}
              {c.unread > 0 && (
                <span className="sticker bg-pink">{c.unread} new</span>
              )}
            </button>
          ))}
        </div>
        <div className="card flex min-h-[24rem] flex-col p-4">
          {!cur ? (
            <p className="font-bold">Select a conversation.</p>
          ) : (
            <>
              <div
                className="flex-1 space-y-2 overflow-y-auto"
                aria-live="polite"
              >
                {msgs.length === 0 && <p>No messages yet. Say hello.</p>}
                {msgs.map((m) => (
                  <div
                    key={m._id}
                    className={`max-w-[80%] border-[3px] border-ink p-2 ${m.sender === user.id ? "ml-auto bg-lime" : "bg-paper"}`}
                  >
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    <p className="text-xs">
                      {new Date(m.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
              <form onSubmit={send} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  name="body"
                  required
                  maxLength={4000}
                  aria-label="Message"
                  className="input"
                />
                <button className="btn w-full sm:w-auto">Send</button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
