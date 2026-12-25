import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { api, getToken, setToken } from "./api";
export type User = {
  id: string;
  name: string;
  email: string;
  role: "creator" | "manager" | "provider" | "agency" | "admin";
  isDemo?: boolean;
};
export type GoogleAuthResult = {
  needsRoleSelection?: boolean;
  googleProfile?: { name: string; email: string };
  user?: User;
};
const Ctx = createContext<any>(null);
export const useAuth = () =>
  useContext(Ctx) as {
    user: User | null;
    loading: boolean;
    login: (e: string, p: string) => Promise<User>;
    googleLogin: (credential: string) => Promise<GoogleAuthResult>;
    completeGoogleSignup: (
      credential: string,
      role: "creator" | "manager" | "agency" | "provider",
    ) => Promise<User>;
    demoLogin: (role: "creator" | "manager" | "agency") => Promise<User>;
    signup: (b: any) => Promise<User>;
    logout: () => void;
    refreshUser: () => Promise<void>;
  };
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!getToken());
  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const r = await api("/auth/me");
      setUser(r.data);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    refreshUser();
  }, [refreshUser]);
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener("crewly:unauthorized", onUnauthorized);
    return () =>
      window.removeEventListener("crewly:unauthorized", onUnauthorized);
  }, []);
  const done = (r: any): User => {
    setToken(r.data.token);
    setUser(r.data.user);
    return r.data.user;
  };
  return (
    <Ctx.Provider
      value={{
        user,
        loading,
        refreshUser,
        login: async (email: string, password: string) =>
          done(
            await api("/auth/login", {
              method: "POST",
              body: { email, password },
            }),
          ),
        googleLogin: async (credential: string) => {
          const response = await api<
            GoogleAuthResult & { token?: string; user?: User }
          >("/auth/google", {
            method: "POST",
            body: { credential },
          });
          if (response.data.token && response.data.user) {
            done(response);
          }
          return response.data;
        },
        completeGoogleSignup: async (
          credential: string,
          role: "creator" | "manager" | "agency" | "provider",
        ) =>
          done(
            await api("/auth/google", {
              method: "POST",
              body: { credential, role },
            }),
          ),
        demoLogin: async (role: "creator" | "manager" | "agency") =>
          done(await api("/auth/demo", { method: "POST", body: { role } })),
        signup: async (b: any) =>
          done(await api("/auth/signup", { method: "POST", body: b })),
        logout: () => {
          setToken(null);
          setUser(null);
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
