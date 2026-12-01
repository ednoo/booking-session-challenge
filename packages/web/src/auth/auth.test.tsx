import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { App } from "../App.tsx";
import { alex, chloe } from "../testing/fixtures.ts";
import { fakeFetch } from "../testing/fake-fetch.ts";

const login = { status: 200, body: { token: "t", user: alex } };

test("picking a user signs in", async () => {
  const { fetchFn } = fakeFetch({
    "GET /users": { body: [alex, chloe] },
    "POST /login": login,
    "GET /me": { body: alex },
  });
  render(<App baseUrl="http://api" fetchFn={fetchFn} />);

  await userEvent.click(await screen.findByRole("button", { name: /Alex Student/ }));

  expect(await screen.findByText(/Alex Student \(student, America\/Toronto\)/)).toBeTruthy();
  expect(screen.queryByText("Pick who you are.")).toBeNull();
});

test("an expired session returns to the picker", async () => {
  sessionStorage.setItem("token", "stale");
  const { fetchFn } = fakeFetch({
    "GET /me": { status: 401, body: { statusCode: 401, message: "Unauthorized" } },
    "GET /users": { body: [alex] },
  });
  render(<App baseUrl="http://api" fetchFn={fetchFn} />);

  expect(await screen.findByText("Pick who you are.")).toBeTruthy();
  await waitFor(() => expect(sessionStorage.getItem("token")).toBeNull());
});
