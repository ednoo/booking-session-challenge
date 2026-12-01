import type { Notification, Session, Slot } from "@challenge/shared";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { alex, chloe, dana, uuid } from "../testing/fixtures.ts";
import { renderSignedIn } from "../testing/signed-in.tsx";

const active = {
  "GET /enrollment/students/me": { body: { studentId: alex.id, status: "active" } },
};

function slot(n: number, startsAt: string, held = false): Slot {
  return { blockId: uuid(n), coachId: dana.id, startsAt, endsAt: startsAt, held };
}

function session(n: number, startsAt: string, status: Session["status"] = "booked"): Session {
  return {
    id: uuid(100 + n),
    blockId: uuid(n),
    coachId: dana.id,
    studentId: alex.id,
    startsAt,
    endsAt: startsAt,
    status,
  };
}

const holdOk = { "POST /holds": { status: 201 }, "DELETE /holds": { status: 204 } };

async function bookFirstSlot() {
  await userEvent.click(await screen.findByRole("button", { name: "Book" }));
  await userEvent.click(await screen.findByRole("button", { name: "Confirm booking" }));
}

const slotsPath = `GET /coaches/${dana.id}/slots`;

test("slots show in the viewer's zone", async () => {
  renderSignedIn(chloe, {
    "GET /users": { body: [chloe, dana] },
    "GET /enrollment/students/me": { body: { studentId: chloe.id, status: "active" } },
    [slotsPath]: { body: [slot(1, "2026-07-21T14:00:00.000Z")] },
    "GET /sessions": { body: [] },
  });

  expect(await screen.findByText(/Tue 21 Jul, 16:00/)).toBeTruthy();
});

test("booking moves the slot to my sessions", async () => {
  let slots = [slot(1, "2099-07-21T14:00:00.000Z")];
  let sessions: Session[] = [];
  renderSignedIn(alex, {
    ...active,
    ...holdOk,
    "GET /users": { body: [alex, dana] },
    [slotsPath]: () => ({ body: slots }),
    "GET /sessions": () => ({ body: sessions }),
    "POST /sessions": () => {
      const booked = session(1, "2099-07-21T14:00:00.000Z");
      slots = [];
      sessions = [booked];
      return { status: 201, body: booked };
    },
  });

  await bookFirstSlot();

  const upcoming = await screen.findByRole("region", { name: "Upcoming sessions" });
  expect(await within(upcoming).findByText(/Tue 21 Jul, 10:00/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Book" })).toBeNull();
});

test("a taken slot shows a message and refreshes the slots", async () => {
  let slotCalls = 0;
  const { calls } = renderSignedIn(alex, {
    ...active,
    ...holdOk,
    "GET /users": { body: [alex, dana] },
    [slotsPath]: () =>
      slotCalls++ === 0 ? { body: [slot(1, "2099-07-21T14:00:00.000Z")] } : { body: [] },
    "GET /sessions": { body: [] },
    "POST /sessions": { status: 409, body: { statusCode: 409, error: "SlotTaken" } },
  });

  await bookFirstSlot();

  expect((await screen.findByRole("alert")).textContent).toMatch(/just taken/);
  expect(calls.filter((call) => call === slotsPath)).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "Book" })).toBeNull();
});

test("reaching the cap shows a message", async () => {
  renderSignedIn(alex, {
    ...active,
    ...holdOk,
    "GET /users": { body: [alex, dana] },
    [slotsPath]: { body: [slot(1, "2099-07-21T14:00:00.000Z")] },
    "GET /sessions": { body: [] },
    "POST /sessions": { status: 409, body: { statusCode: 409, error: "UpcomingLimitReached" } },
  });

  await bookFirstSlot();

  expect((await screen.findByRole("alert")).textContent).toMatch(/3 upcoming sessions/);
});

test("cancelling updates the list and reopens the slot", async () => {
  let sessions = [session(1, "2099-07-21T14:00:00.000Z")];
  const { calls } = renderSignedIn(alex, {
    ...active,
    "GET /users": { body: [alex, dana] },
    [slotsPath]: { body: [] },
    "GET /sessions": () => ({ body: sessions }),
    [`POST /sessions/${uuid(101)}/cancel`]: () => {
      sessions = [session(1, "2099-07-21T14:00:00.000Z", "cancelled")];
      return { body: sessions[0] };
    },
  });

  await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));

  expect(await screen.findByText("cancelled")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  expect(calls.filter((call) => call === slotsPath).length).toBeGreaterThanOrEqual(2);
});

test("cancelling too late shows a message", async () => {
  renderSignedIn(alex, {
    ...active,
    "GET /users": { body: [alex, dana] },
    [slotsPath]: { body: [] },
    "GET /sessions": { body: [session(1, "2099-07-21T14:00:00.000Z")] },
    [`POST /sessions/${uuid(101)}/cancel`]: {
      status: 409,
      body: { statusCode: 409, error: "CancellationTooLate" },
    },
  });

  await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/24 hours/);
});

test("a suspended student sees a banner, cannot book and still sees sessions", async () => {
  renderSignedIn(alex, {
    "GET /enrollment/students/me": { body: { studentId: alex.id, status: "suspended" } },
    "GET /users": { body: [alex, dana] },
    [slotsPath]: { body: [slot(1, "2099-07-21T14:00:00.000Z")] },
    "GET /sessions": { body: [session(2, "2099-08-04T14:00:00.000Z", "cancelled")] },
  });

  expect((await screen.findByRole("status")).textContent).toMatch(/suspended/);
  expect(await screen.findByText("cancelled")).toBeTruthy();
  expect(await screen.findByText(/Tue 21 Jul, 10:00/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Book" })).toBeNull();
});

function message(n: number, kind: Notification["kind"], read: boolean): Notification {
  return {
    id: uuid(200 + n),
    kind,
    sessionId: uuid(100 + n),
    startsAt: "2099-07-21T14:00:00.000Z",
    reason: kind === "session_cancelled" ? "student_unavailable" : null,
    createdAt: "2099-01-01T00:00:00.000Z",
    read,
  };
}

const noSchedule = {
  ...active,
  "GET /users": { body: [alex, dana] },
  [slotsPath]: { body: [] },
  "GET /sessions": { body: [] },
};

test("the inbox shows messages in the viewer's zone", async () => {
  renderSignedIn(alex, {
    ...noSchedule,
    "GET /notifications": {
      body: [message(2, "session_cancelled", false), message(1, "session_booked", true)],
    },
  });

  const inbox = await screen.findByRole("region", { name: "Messages" });
  expect(await within(inbox).findByText(/booked for Tue 21 Jul, 10:00/)).toBeTruthy();
  expect(
    within(inbox).getByText(/cancelled.*Tue 21 Jul, 10:00|Tue 21 Jul, 10:00.*cancelled/),
  ).toBeTruthy();
});

test("marking a message read", async () => {
  let messages = [message(1, "session_booked", false)];
  renderSignedIn(alex, {
    ...noSchedule,
    "GET /notifications": () => ({ body: messages }),
    [`POST /notifications/${uuid(201)}/read`]: () => {
      messages = [message(1, "session_booked", true)];
      return { body: messages[0] };
    },
  });

  await userEvent.click(await screen.findByRole("button", { name: "Mark read" }));

  expect(await screen.findByText("read")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Mark read" })).toBeNull();
});

test("a held slot is unavailable and the list refreshes every 10 seconds", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    let slots = [slot(1, "2099-07-21T14:00:00.000Z", true)];
    renderSignedIn(alex, {
      ...active,
      "GET /users": { body: [alex, dana] },
      [slotsPath]: () => ({ body: slots }),
      "GET /sessions": { body: [] },
    });

    expect(await screen.findByText("Held")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Book" })).toBeNull();

    slots = [slot(1, "2099-07-21T14:00:00.000Z")];
    await vi.advanceTimersByTimeAsync(10_000);

    expect(await screen.findByRole("button", { name: "Book" })).toBeTruthy();
    expect(screen.queryByText("Held")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

test("booking asks to confirm and Back releases the hold", async () => {
  const { calls } = renderSignedIn(alex, {
    ...active,
    ...holdOk,
    "GET /users": { body: [alex, dana] },
    [slotsPath]: { body: [slot(1, "2099-07-21T14:00:00.000Z")] },
    "GET /sessions": { body: [] },
  });

  await userEvent.click(await screen.findByRole("button", { name: "Book" }));
  const panel = await screen.findByRole("region", { name: "Confirm booking" });
  expect(within(panel).getByText(/Tue 21 Jul, 10:00 is held for you/)).toBeTruthy();
  await userEvent.click(within(panel).getByRole("button", { name: "Back" }));

  expect(screen.queryByRole("region", { name: "Confirm booking" })).toBeNull();
  expect(calls).toContain("DELETE /holds");
  expect(calls).not.toContain("POST /sessions");
});

test("a slot another student holds cannot be confirmed", async () => {
  renderSignedIn(alex, {
    ...active,
    "GET /users": { body: [alex, dana] },
    [slotsPath]: { body: [slot(1, "2099-07-21T14:00:00.000Z")] },
    "GET /sessions": { body: [] },
    "POST /holds": { status: 409, body: { statusCode: 409, error: "SlotHeld" } },
  });

  await userEvent.click(await screen.findByRole("button", { name: "Book" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/holding that slot/);
  expect(screen.queryByRole("region", { name: "Confirm booking" })).toBeNull();
});

test("booking still works when holds are unavailable", async () => {
  let booked = false;
  renderSignedIn(alex, {
    ...active,
    "GET /users": { body: [alex, dana] },
    [slotsPath]: { body: [slot(1, "2099-07-21T14:00:00.000Z")] },
    "GET /sessions": () => ({ body: booked ? [session(1, "2099-07-21T14:00:00.000Z")] : [] }),
    "POST /holds": { status: 503, body: { statusCode: 503, error: "HoldsUnavailable" } },
    "POST /sessions": () => {
      booked = true;
      return { status: 201, body: session(1, "2099-07-21T14:00:00.000Z") };
    },
  });

  await bookFirstSlot();

  const upcoming = await screen.findByRole("region", { name: "Upcoming sessions" });
  expect(await within(upcoming).findByText(/Tue 21 Jul, 10:00/)).toBeTruthy();
});

test("the confirm panel disappears when the hold lapses", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    renderSignedIn(alex, {
      ...active,
      ...holdOk,
      "GET /users": { body: [alex, dana] },
      [slotsPath]: { body: [slot(1, "2099-07-21T14:00:00.000Z")] },
      "GET /sessions": { body: [] },
    });

    await userEvent.click(await screen.findByRole("button", { name: "Book" }));
    expect(await screen.findByRole("region", { name: "Confirm booking" })).toBeTruthy();
    await vi.advanceTimersByTimeAsync(10_000);

    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Confirm booking" })).toBeNull(),
    );
    expect(await screen.findByRole("button", { name: "Book" })).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});
