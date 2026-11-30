import { useEffect, useState } from "react";
import { getHealth } from "./api.ts";

const apiUrl = import.meta.env.VITE_API_URL ?? failMissingApiUrl();

function failMissingApiUrl(): never {
  throw new Error("VITE_API_URL is required (set by docker-compose.yml)");
}

export function App() {
  const [status, setStatus] = useState("checking...");

  useEffect(() => {
    getHealth(apiUrl).then(
      (health) => setStatus(health.status),
      () => setStatus("unreachable"),
    );
  }, []);

  return (
    <main>
      <h1>Coaching Sessions</h1>
      <p>API: {status}</p>
    </main>
  );
}
