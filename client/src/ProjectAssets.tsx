import { useCallback, useEffect, useState } from "react";
import { api, getToken } from "./api";
import { Modal } from "./Modal";
const fmt = (n: number) =>
  n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`;
export default function ProjectAssets({
  projectId,
  isCreator,
  open,
}: {
  projectId: string;
  isCreator: boolean;
  open: boolean;
}) {
  const [items, setItems] = useState<any[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState<any>(null);
  const load = useCallback(
    () =>
      api(`/projects/${projectId}/assets`)
        .then((r) => setItems(r.data))
        .catch((e) => setErr(e.message)),
    [projectId],
  );
  useEffect(() => {
    load();
  }, [load]);
  const upload = async (f: File) => {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(
        `/api/projects/${projectId}/assets?name=${encodeURIComponent(f.name)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": f.type,
            Authorization: `Bearer ${getToken()}`,
          },
          body: f,
        },
      );
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Upload failed");
      await load();
    } catch (x: any) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };
  const download = async (a: any) => {
    try {
      const res = await fetch(`/api/assets/${a._id}/download`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Download failed");
      const url = URL.createObjectURL(await res.blob());
      const l = document.createElement("a");
      l.href = url;
      l.download = a.originalName;
      l.click();
      URL.revokeObjectURL(url);
    } catch (x: any) {
      setErr(x.message);
    }
  };
  const review = async (a: any, status: string, feedback = "") => {
    try {
      await api(`/assets/${a._id}/review`, {
        method: "PATCH",
        body: { status, feedback },
      });
      setRev(null);
      load();
    } catch (x: any) {
      setErr(x.message);
    }
  };
  return (
    <div className="mt-3 border-t-[3px] border-ink pt-3">
      <h4 className="font-display text-xl uppercase">Files</h4>
      {err && (
        <p role="alert" className="font-bold">
          {err}
        </p>
      )}
      <ul className="mt-1 space-y-2">
        {items.length === 0 && <li className="text-sm">No files yet.</li>}
        {items.map((a) => (
          <li key={a._id} className="text-sm">
            <button className="font-bold underline" onClick={() => download(a)}>
              {a.originalName}
            </button>{" "}
            · {fmt(a.size)} · {a.kind}
            {a.kind === "deliverable" && (
              <span
                className={`sticker ml-2 ${a.status === "approved" ? "bg-lime" : a.status === "revision_requested" ? "bg-orange" : "bg-paper"}`}
              >
                {a.status.replace("_", " ")}
              </span>
            )}
            {a.feedback && (
              <p className="font-medium">Feedback: {a.feedback}</p>
            )}
            {isCreator &&
              a.kind === "deliverable" &&
              a.status === "submitted" && (
                <span className="ml-2 inline-flex gap-2">
                  <button
                    className="btn px-2 py-1 text-xs"
                    onClick={() => review(a, "approved")}
                  >
                    Approve
                  </button>
                  <button
                    className="btn btn-alt px-2 py-1 text-xs"
                    onClick={() => setRev(a)}
                  >
                    Request revision
                  </button>
                </span>
              )}
          </li>
        ))}
      </ul>
      {open && (
        <label className="mt-2 block text-sm font-bold">
          {busy
            ? "Uploading…"
            : "Upload (png, jpg, webp, gif, pdf, txt, mp4, webm; max 25 MB)"}
          <input
            type="file"
            disabled={busy}
            className="input mt-1"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
        </label>
      )}
      <Modal open={!!rev} onClose={() => setRev(null)} title="Request revision">
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            review(
              rev,
              "revision_requested",
              String(new FormData(e.currentTarget).get("fb")),
            );
          }}
        >
          <textarea
            name="fb"
            required
            maxLength={2000}
            placeholder="What should change?"
            className="input"
          />
          <div className="flex gap-2">
            <button className="btn">Send</button>
            <button
              type="button"
              className="btn btn-alt"
              onClick={() => setRev(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
