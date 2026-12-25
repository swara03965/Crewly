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
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20000);
  let res: Response;
  try {
    res = await fetch("/api" + path, {
      method: opts.method || "GET",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...(t ? { Authorization: `Bearer ${t}` } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch (error: any) {
    if (error?.name === "AbortError") {
      throw new ApiError("The server took too long to respond. Please try again.");
    }
    throw new ApiError("Cannot reach the server. Is the API running?");
  } finally {
    window.clearTimeout(timeout);
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (
      res.status === 401 &&
      !path.startsWith("/auth/login") &&
      !path.startsWith("/auth/google") &&
      !path.startsWith("/auth/demo") &&
      !path.startsWith("/auth/change-password")
    ) {
      setToken(null);
      window.dispatchEvent(new Event("crewly:unauthorized"));
    }
    const e = new ApiError(j.error || "Request failed");
    e.details = j.details;
    throw e;
  }
  return j;
}
