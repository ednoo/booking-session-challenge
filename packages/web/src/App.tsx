import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { AuthGate } from "./auth/AuthGate.tsx";
import { useSession } from "./auth/session.tsx";
import { Students } from "./enrollment/Students.tsx";
import { Inbox } from "./notifications/Inbox.tsx";
import { CoachAvailability } from "./scheduling/CoachAvailability.tsx";
import { StudentHome } from "./scheduling/StudentHome.tsx";

interface Props {
  baseUrl: string;
  fetchFn?: typeof fetch;
}

export function App({ baseUrl, fetchFn }: Props) {
  // One client per app instance. No retries: a refused request is an answer, not a glitch.
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate baseUrl={baseUrl} {...(fetchFn === undefined ? {} : { fetchFn })}>
        <Shell />
      </AuthGate>
    </QueryClientProvider>
  );
}

/** Header plus the screens of the signed-in role. */
function Shell() {
  const { user, signOut } = useSession();
  return (
    <div className="mx-auto max-w-3xl p-6">
      <header className="flex items-baseline justify-between border-b pb-3">
        <h1 className="text-xl font-semibold">Coaching Sessions</h1>
        <p>
          {user.name} ({user.role}, {user.timeZone}){" "}
          <button className="ml-2 underline" onClick={signOut}>
            Switch user
          </button>
        </p>
      </header>
      {user.role === "student" && <StudentHome />}
      {user.role === "coach" && <CoachAvailability />}
      {(user.role === "enrollment" || user.role === "admin") && <Students />}
      <Inbox />
    </div>
  );
}
