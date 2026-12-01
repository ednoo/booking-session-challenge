import type { Notification } from "@challenge/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "../auth/session.tsx";
import { formatInstant } from "../time.ts";

/** Messages arrive structured; the sentence and the zone are decided here, per viewer. */
function describe(message: Notification, timeZone: string): string {
  const when = formatInstant(message.startsAt, timeZone);
  if (message.kind === "session_booked") return `Session booked for ${when}.`;
  if (message.reason === "student_unavailable") {
    return `Session on ${when} was cancelled because the student's access is suspended.`;
  }
  if (message.reason === "student_cancelled")
    return `Session on ${when} was cancelled by the student.`;
  return `Session on ${when} was cancelled.`;
}

export function Inbox() {
  const { api, user } = useSession();
  const queryClient = useQueryClient();
  const messages = useQuery({ queryKey: ["notifications"], queryFn: api.notifications });
  const markRead = useMutation({
    mutationFn: api.markRead,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <section aria-labelledby="inbox" className="mt-6">
      <h2 id="inbox" className="text-lg font-semibold">
        Messages
      </h2>
      {messages.data?.length === 0 && <p className="mt-2 text-slate-600">No messages.</p>}
      <ul className="mt-2 space-y-1">
        {messages.data?.map((message) => (
          <li key={message.id} className="flex items-center gap-3">
            <span className={message.read ? "text-slate-500" : "font-medium"}>
              {describe(message, user.timeZone)}
            </span>
            {message.read ? (
              <span className="text-slate-500">read</span>
            ) : (
              <button
                className="rounded border px-2 py-0.5 hover:bg-slate-100"
                onClick={() => markRead.mutate(message.id)}
              >
                Mark read
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
