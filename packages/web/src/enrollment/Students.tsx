import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "../auth/session.tsx";

/** Enrollment staff list students (names come from Identity, status from Enrollment) and change access. */
export function Students() {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const students = useQuery({ queryKey: ["students"], queryFn: api.students });
  const users = useQuery({ queryKey: ["users"], queryFn: api.users });
  const change = useMutation({
    mutationFn: ({ id, suspend }: { id: string; suspend: boolean }) =>
      suspend ? api.suspend(id) : api.reactivate(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["students"] }),
  });
  const nameOf = (id: string) => users.data?.find((candidate) => candidate.id === id)?.name ?? id;

  return (
    <section aria-labelledby="students" className="mt-6">
      <h2 id="students" className="text-lg font-semibold">
        Students
      </h2>
      {change.isError && (
        <p role="alert" className="mt-2 text-red-700">
          Could not change that student. Try again.
        </p>
      )}
      <ul className="mt-2 space-y-1">
        {students.data?.map((student) => (
          <li key={student.studentId} className="flex items-center gap-3">
            <span>{nameOf(student.studentId)}</span>
            <span className="text-slate-500">{student.status}</span>
            <button
              className="rounded border px-2 py-0.5 hover:bg-slate-100"
              onClick={() =>
                change.mutate({ id: student.studentId, suspend: student.status === "active" })
              }
            >
              {student.status === "active" ? "Suspend" : "Reactivate"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
