import type { User } from "@challenge/shared";
import { render } from "@testing-library/react";
import { App } from "../App.tsx";
import { fakeFetch, type Handler } from "./fake-fetch.ts";

/** Renders the app already signed in as `user`; `routes` adds or overrides fake API answers. */
export function renderSignedIn(user: User, routes: Record<string, Handler>) {
  sessionStorage.setItem("token", "t");
  const fake = fakeFetch({
    "GET /me": { body: user },
    "GET /users": { body: [] },
    "GET /notifications": { body: [] },
    ...routes,
  });
  render(<App baseUrl="http://api" fetchFn={fake.fetchFn} />);
  return fake;
}
