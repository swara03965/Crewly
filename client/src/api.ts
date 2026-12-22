const KEY = "crewly_token";
export const getToken = () =>
  sessionStorage.getItem(KEY);
export const setToken = (t: string | null) => {
  localStorage.removeItem(KEY);
  if (t) sessionStorage.setItem(KEY, t);
  else sessionStorage.removeItem(KEY);
};
export class ApiError extends Error {
  details?: { path: string; message: string }[];
}
export async function api<T = any>(
  path: string,
  opts: { method?: string; body?: unknown } = {},
): Promise<{ data: T; meta?: any }> {
  const t = getToken();
  let res: Response;
  try {
    res = await fetch("/api" + path, {
      method: opts.method || "GET",
      headers: {
        "Content-Type": "application/json",
        ...(t ? { Authorization: `Bearer ${t}` } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the server. Is the API running?");
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new ApiError(j.error || "Request failed");
    e.details = j.details;
    throw e;
  }
  return j;
}
