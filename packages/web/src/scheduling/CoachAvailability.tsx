import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useSession } from "../auth/session.tsx";
import { formatInstant } from "../time.ts";
import { messageFor } from "./messages.ts";

/** The coach publishes blocks in their own zone (wall time in, UTC out is the API's job). */
export function CoachAvailability() {
  const { api, user } = useSession();
  const queryClient = useQueryClient();
  const [localStart, setLocalStart] = useState("");
  const [minutes, setMinutes] = useState<30 | 60>(30);

  const blocks = useQuery({ queryKey: ["blocks"], queryFn: api.blocks });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["blocks"] });
  const publish = useMutation({ mutationFn: api.publish, onSettled: refresh });
  const remove = useMutation({ mutationFn: api.removeBlock, onSettled: refresh });

  function submit(event: FormEvent) {
    event.preventDefault();
    publish.mutate({ localStart, minutes });
  }

  return (
    <section aria-labelledby="availability" className="mt-6">
      <h2 id="availability" className="text-lg font-semibold">
        Your availability
      </h2>
      <form className="mt-2 flex items-end gap-3" onSubmit={submit}>
        <label className="flex flex-col">
          Starts (your time)
          <input
            type="datetime-local"
            className="rounded border p-1"
            required
            value={localStart}
            onChange={(event) => setLocalStart(event.target.value)}
          />
        </label>
        <label className="flex flex-col">
          Length
          <select
            className="rounded border p-1"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value === "60" ? 60 : 30)}
          >
            <option value="30">30 minutes</option>
            <option value="60">60 minutes</option>
          </select>
        </label>
        <button className="rounded border px-3 py-1 hover:bg-slate-100">Publish</button>
      </form>
      {(publish.isError || remove.isError) && (
        <p role="alert" className="mt-2 text-red-700">
          {messageFor(publish.isError ? publish.error : remove.error)}
        </p>
      )}
      {blocks.data?.length === 0 && <p className="mt-2 text-slate-600">No blocks yet.</p>}
      <ul className="mt-2 space-y-1">
        {blocks.data?.map((block) => (
          <li key={block.id} className="flex items-center gap-3">
            <span>{formatInstant(block.startsAt, user.timeZone)}</span>
            {block.booked && <span className="text-slate-500">booked</span>}
            <button
              className="rounded border px-2 py-0.5 hover:bg-slate-100"
              onClick={() => remove.mutate(block.id)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
