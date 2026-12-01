import type { Slot } from "@challenge/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSession } from "../auth/session.tsx";
import { addDays, formatInstant, mondayOf, todayIn } from "../time.ts";
import { ApiError } from "../api.ts";
import { messageFor } from "./messages.ts";

const SLOTS_REFRESH_MS = 10_000;
/** Matches the API hold lifetime; the panel goes away when the hold has lapsed. */
const HOLD_MS = 10_000;

/**
 * A coach's open slots for one week in the viewer's zone. Book holds the slot for the student, then
 * asks to confirm; Confirm books it, Back releases the hold.
 */
export function BookSlots({ canBook }: { canBook: boolean }) {
  const { api, user } = useSession();
  const queryClient = useQueryClient();
  const thisWeek = mondayOf(todayIn(user.timeZone));
  const [week, setWeek] = useState(thisWeek);
  const [picked, setPicked] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Slot | null>(null);
  const [failure, setFailure] = useState<unknown>(null);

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

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["slots"] }),
      queryClient.invalidateQueries({ queryKey: ["sessions"] }),
    ]);

  // Holds are a courtesy: when Redis is down the API says HoldsUnavailable and booking still works.
  const hold = useMutation({
    mutationFn: async (slot: Slot) => {
      try {
        await api.hold(slot.blockId);
      } catch (error) {
        if (!(error instanceof ApiError && error.code === "HoldsUnavailable")) throw error;
      }
      return slot;
    },
    onMutate: () => setFailure(null),
    onSuccess: setConfirming,
    onError: (error) => {
      setFailure(error);
      return refresh();
    },
  });

  useEffect(() => {
    if (confirming === null) return;
    const timer = setTimeout(() => {
      setConfirming(null);
      void queryClient.invalidateQueries({ queryKey: ["slots"] });
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [confirming, queryClient]);

  const release = useMutation({ mutationFn: api.release });
  const back = () => {
    setConfirming(null);
    release.mutate();
  };

  // Whatever the outcome, the slots and sessions may have changed under us (someone else booked).
  const book = useMutation({
    mutationFn: api.book,
    onMutate: () => setFailure(null),
    onError: (error) => {
      setFailure(error);
      back();
    },
    onSuccess: () => setConfirming(null),
    onSettled: refresh,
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
      {failure !== null && (
        <p role="alert" className="mt-2 text-red-700">
          {messageFor(failure)}
        </p>
      )}
      {confirming !== null && (
        <section aria-label="Confirm booking" className="mt-2 rounded border p-3">
          <p>{formatInstant(confirming.startsAt, user.timeZone)} is held for you for 10 seconds.</p>
          <div className="mt-2 flex gap-3">
            <button
              className="rounded border px-2 py-0.5 hover:bg-slate-100"
              onClick={() => book.mutate(confirming.blockId)}
            >
              Confirm booking
            </button>
            <button className="underline" onClick={back}>
              Back
            </button>
          </div>
        </section>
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
                className="rounded border px-2 py-0.5 hover:bg-slate-100 disabled:opacity-40"
                disabled={confirming !== null || hold.isPending}
                onClick={() => hold.mutate(slot)}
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
