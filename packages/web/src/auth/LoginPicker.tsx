import type { User } from "@challenge/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { Api } from "../api.ts";

interface Props {
  api: Api;
  onSignedIn: (token: string, user: User) => void;
}

/** Sign-in is picking a seeded account (the resolution of the EN/FR brief conflict, see README). */
export function LoginPicker({ api, onSignedIn }: Props) {
  const users = useQuery({ queryKey: ["users"], queryFn: api.users });
  const login = useMutation({
    mutationFn: api.login,
    onSuccess: ({ token, user }) => onSignedIn(token, user),
  });

  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-2xl font-semibold">Coaching Sessions</h1>
      <p className="mt-2 text-slate-600">Pick who you are.</p>
      {users.isError && <p role="alert">Could not load the users. Is the API running?</p>}
      {login.isError && <p role="alert">Sign-in failed. Try again.</p>}
      <ul className="mt-4 space-y-2">
        {users.data?.map((user) => (
          <li key={user.id}>
            <button
              className="w-full rounded border px-3 py-2 text-left hover:bg-slate-100"
              onClick={() => login.mutate(user.id)}
            >
              {user.name}{" "}
              <span className="text-slate-500">
                ({user.role}, {user.timeZone})
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
