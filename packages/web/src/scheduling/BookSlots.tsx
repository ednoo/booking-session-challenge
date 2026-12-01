import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useSession } from "../auth/session.tsx";
import { addDays, formatInstant, mondayOf, todayIn } from "../time.ts";
import { messageFor } from "./messages.ts";

const SLOTS_REFRESH_MS = 10_000;

/** A coach's open slots for one week in the viewer's zone, with a Book button on each. */
export function BookSlots({ canBook }: { canBook: boolean }) {
  const { api, user } = useSession();
  const queryClient = useQueryClient();
  const thisWeek = mondayOf(todayIn(user.timeZone));
  const [week, setWeek] = useState(thisWeek);
  const [picked, setPicked] = useState<string | null>(null);

  const users = useQuery({ queryKey: ["users"], queryFn: api.users });
  const coaches = users.data?.filter((candidate) => candidate.role === "coach") ?? [];
  const coachId = picked ?? coaches[0]?.id;

  const slots = useQuery({
    queryKey: ["slots", coachId, week],
    queryFn: () => api.slots(coachId ?? "", week),
    enabled: coachId !== undefined,
    // Other students' holds come and go; polling keeps the list close enough (booking is checked in the API).
    refetchInterval: SLOTS_REFRESH_MS,
  });

  // Whatever the outcome, the slots and sessions may have changed under us (someone else booked).
  const book = useMutation({
    mutationFn: api.book,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["slots"] }),
        queryClient.invalidateQueries({ queryKey: ["sessions"] }),
      ]),
  });

  return (
    <section aria-labelledby="open-slots" className="mt-6">
      <h2 id="open-slots" className="text-lg font-semibold">
        Open slots
      </h2>
      <div className="mt-2 flex items-center gap-3">
        <label>
          Coach{" "}
          <select
            className="rounded border p-1"
            value={coachId ?? ""}
            onChange={(event) => setPicked(event.target.value)}
          >
            {coaches.map((coach) => (
              <option key={coach.id} value={coach.id}>
                {coach.name}
              </option>
            ))}
          </select>
        </label>
        <button
          className="underline disabled:opacity-40"
          disabled={week <= thisWeek}
          onClick={() => setWeek(addDays(week, -7))}
        >
          Previous week
        </button>
        <span>Week of {week}</span>
        <button className="underline" onClick={() => setWeek(addDays(week, 7))}>
          Next week
        </button>
      </div>
      {book.isError && (
        <p role="alert" className="mt-2 text-red-700">
          {messageFor(book.error)}
        </p>
      )}
      {slots.isError && <p role="alert">Could not load the slots.</p>}
      {slots.data?.length === 0 && <p className="mt-2 text-slate-600">No open slots this week.</p>}
      <ul className="mt-2 space-y-1">
        {slots.data?.map((slot) => (
          <li key={slot.blockId} className="flex items-center gap-3">
            <span>{formatInstant(slot.startsAt, user.timeZone)}</span>
            {slot.held && <span className="text-slate-600">Held</span>}
            {canBook && !slot.held && (
              <button
                className="rounded border px-2 py-0.5 hover:bg-slate-100"
                onClick={() => book.mutate(slot.blockId)}
              >
                Book
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
