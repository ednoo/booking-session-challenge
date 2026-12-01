import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./index.css";

const apiUrl = import.meta.env.VITE_API_URL ?? failMissingApiUrl();

function failMissingApiUrl(): never {
  throw new Error("VITE_API_URL is required (set by docker-compose.yml)");
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <App baseUrl={apiUrl} />
  </StrictMode>,
);
