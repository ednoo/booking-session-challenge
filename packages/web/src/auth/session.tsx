import type { User } from "@challenge/shared";
import { createContext, useContext } from "react";
import type { Api } from "../api.ts";

export interface Session {
  user: User;
  api: Api;
  signOut: () => void;
}

export const SessionContext = createContext<Session | null>(null);

/** The signed-in user and the API client acting for them. Only valid below `AuthGate`. */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (session === null) throw new Error("useSession outside AuthGate");
  return session;
}
