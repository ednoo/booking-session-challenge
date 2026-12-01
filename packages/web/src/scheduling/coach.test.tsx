import type { Block } from "@challenge/shared";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { dana, uuid } from "../testing/fixtures.ts";
import { renderSignedIn } from "../testing/signed-in.tsx";

function block(n: number, startsAt: string, booked = false): Block {
  return { id: uuid(n), coachId: dana.id, startsAt, endsAt: startsAt, booked };
}

async function fillAndPublish() {
  fireEvent.change(await screen.findByLabelText("Starts (your time)"), {
    target: { value: "2099-07-21T09:00" },
  });
  await userEvent.selectOptions(screen.getByLabelText("Length"), "60");
  await userEvent.click(screen.getByRole("button", { name: "Publish" }));
}

test("publishing adds a block, in the coach's zone", async () => {
  let blocks: Block[] = [];
  let sent: unknown;
  renderSignedIn(dana, {
    "GET /blocks": () => ({ body: blocks }),
    "POST /blocks": ({ body }) => {
      sent = body;
      blocks = [block(1, "2099-07-21T16:00:00.000Z")];
      return { status: 201, body: blocks[0] };
    },
  });

  await fillAndPublish();

  expect(await screen.findByText(/Tue 21 Jul, 09:00/)).toBeTruthy();
  expect(sent).toEqual({ localStart: "2099-07-21T09:00", minutes: 60 });
});

test("an overlapping block shows a message", async () => {
  renderSignedIn(dana, {
    "GET /blocks": { body: [] },
    "POST /blocks": { status: 409, body: { statusCode: 409, error: "BlockOverlaps" } },
  });

  await fillAndPublish();

  expect((await screen.findByRole("alert")).textContent).toMatch(/overlaps/);
});

test("a block with a session cannot be removed", async () => {
  renderSignedIn(dana, {
    "GET /blocks": { body: [block(1, "2099-07-21T16:00:00.000Z")] },
    [`DELETE /blocks/${uuid(1)}`]: {
      status: 409,
      body: { statusCode: 409, error: "BlockHasSession" },
    },
  });

  await userEvent.click(await screen.findByRole("button", { name: "Remove" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/booked/);
});
