// Self-hosted: no auth backend. AuthProvider is a no-op shell so existing
// `useAuth()` callers keep working. Replace this with a real provider if you
// add login (e.g. Clerk, NextAuth on the API side, etc.).
import { createContext, useContext, type ReactNode } from "react";

type User = { id: string; email: string | null } | null;

type AuthCtx = {
  user: User;
  session: null;
  loading: false;
  signOut: () => Promise<void>;
};

const STATIC: AuthCtx = {
  user: { id: "self-hosted", email: null },
  session: null,
  loading: false,
  signOut: async () => {},
};

const Ctx = createContext<AuthCtx>(STATIC);

export function AuthProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={STATIC}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
