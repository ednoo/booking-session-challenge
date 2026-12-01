import { useQuery } from "@tanstack/react-query";
import { useSession } from "../auth/session.tsx";
import { BookSlots } from "./BookSlots.tsx";
import { MySessions } from "./MySessions.tsx";

/** The student's screens. A suspended student keeps the sessions and loses the booking buttons. */
export function StudentHome() {
  const { api } = useSession();
  const enrollment = useQuery({ queryKey: ["enrollment", "me"], queryFn: api.ownEnrollment });
  // While unknown the buttons stay; the API refuses a suspended student's booking either way.
  const suspended = enrollment.data?.status === "suspended";

  return (
    <>
      {suspended && (
        <p role="status" className="mt-4 rounded bg-amber-100 p-3">
          Your access is suspended. You can see your sessions but cannot book new ones.
        </p>
      )}
      <BookSlots canBook={!suspended} />
      <MySessions />
    </>
  );
}
