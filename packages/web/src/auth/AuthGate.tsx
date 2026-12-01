import type { User } from "@challenge/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { createApi } from "../api.ts";
import { LoginPicker } from "./LoginPicker.tsx";
import { SessionContext } from "./session.tsx";

const TOKEN_KEY = "token";

interface Props {
  baseUrl: string;
  fetchFn?: typeof fetch;
  children: ReactNode;
}

/** Shows the picker until someone is signed in, then renders `children` with that user's session. */
export function AuthGate({ baseUrl, fetchFn, children }: Props) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const tokenRef = useRef(token);

  const setSignedIn = useCallback((next: string | null) => {
    if (next === null) sessionStorage.removeItem(TOKEN_KEY);
    else sessionStorage.setItem(TOKEN_KEY, next);
    tokenRef.current = next;
    setToken(next);
  }, []);

  // Another user's cached answers must never reach the next person at the same screen.
  const signOut = useCallback(() => {
    setSignedIn(null);
    queryClient.clear();
  }, [queryClient, setSignedIn]);

  const api = useMemo(
    () =>
      createApi({
        baseUrl,
        ...(fetchFn === undefined ? {} : { fetchFn }),
        getToken: () => tokenRef.current,
        onUnauthorized: signOut,
      }),
    [baseUrl, fetchFn, signOut],
  );

  const me = useQuery({ queryKey: ["me", token], queryFn: api.me, enabled: token !== null });

  function signIn(next: string, user: User) {
    queryClient.clear();
    queryClient.setQueryData(["me", next], user);
    setSignedIn(next);
  }

  if (token === null || me.data === undefined) {
    if (token !== null && !me.isError) return <p className="p-6">Loading...</p>;
    return <LoginPicker api={api} onSignedIn={signIn} />;
  }
  return (
    <SessionContext.Provider value={{ user: me.data, api, signOut }}>
      {children}
    </SessionContext.Provider>
  );
}
