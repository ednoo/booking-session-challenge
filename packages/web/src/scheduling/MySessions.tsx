import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "../auth/session.tsx";
import { formatInstant } from "../time.ts";
import { messageFor } from "./messages.ts";

/** The student's sessions, past and cancelled included, with Cancel on the ones still open to it. */
export function MySessions() {
  const { api, user } = useSession();
  const queryClient = useQueryClient();
  const sessions = useQuery({ queryKey: ["sessions"], queryFn: api.sessions });
  const users = useQuery({ queryKey: ["users"], queryFn: api.users });

  // A cancel reopens the slot, so the slot lists are stale too.
  const cancel = useMutation({
    mutationFn: api.cancel,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sessions"] }),
        queryClient.invalidateQueries({ queryKey: ["slots"] }),
      ]),
  });
  const coachName = (id: string) =>
    users.data?.find((candidate) => candidate.id === id)?.name ?? "";

  return (
    <section aria-labelledby="my-sessions" className="mt-6">
      <h2 id="my-sessions" className="text-lg font-semibold">
        Upcoming sessions
      </h2>
      {cancel.isError && (
        <p role="alert" className="mt-2 text-red-700">
          {messageFor(cancel.error)}
        </p>
      )}
      {sessions.data?.length === 0 && <p className="mt-2 text-slate-600">No sessions yet.</p>}
      <ul className="mt-2 space-y-1">
        {sessions.data?.map((session) => (
          <li key={session.id} className="flex items-center gap-3">
            <span>
              {formatInstant(session.startsAt, user.timeZone)} with {coachName(session.coachId)}
            </span>
            {session.status === "cancelled" ? (
              <span className="text-slate-500">cancelled</span>
            ) : (
              <button
                className="rounded border px-2 py-0.5 hover:bg-slate-100"
                onClick={() => cancel.mutate(session.id)}
              >
                Cancel
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
