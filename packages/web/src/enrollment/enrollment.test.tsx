import type { StudentEnrollment } from "@challenge/shared";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { alex, eli } from "../testing/fixtures.ts";
import { renderSignedIn } from "../testing/signed-in.tsx";

function server(initial: StudentEnrollment["status"]) {
  let status = initial;
  const row = (): StudentEnrollment => ({ studentId: alex.id, status });
  return {
    "GET /users": { body: [alex, eli] },
    "GET /enrollment/students": () => ({ body: [row()] }),
    [`POST /enrollment/students/${alex.id}/suspend`]: () => {
      status = "suspended";
      return { body: row() };
    },
    [`POST /enrollment/students/${alex.id}/reactivate`]: () => {
      status = "active";
      return { body: row() };
    },
  };
}

test("suspending a student", async () => {
  renderSignedIn(eli, server("active"));

  await userEvent.click(await screen.findByRole("button", { name: "Suspend" }));

  const row = (await screen.findByText("suspended")).closest("li");
  expect(row?.textContent).toContain("Alex Student");
  expect(within(row as HTMLElement).getByRole("button", { name: "Reactivate" })).toBeTruthy();
});

test("reactivating a student", async () => {
  renderSignedIn(eli, server("suspended"));

  await userEvent.click(await screen.findByRole("button", { name: "Reactivate" }));

  expect(await screen.findByText("active")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Suspend" })).toBeTruthy();
});
