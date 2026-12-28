import { expect, test } from "vitest";
import { journeyStep } from "./mockJourney";

test("a mock test booking moves from payment to link, test and evaluation", () => {
  const s = { status: "held" as const, link: "", starts_at: "2027-01-10T10:00:00Z", minutes: 15 };
  const before = Date.parse("2027-01-09T10:00:00Z");
  expect(journeyStep(s, before)).toBe(1);
  expect(journeyStep({ ...s, status: "booked" }, before)).toBe(2);
  const linked = { ...s, status: "booked" as const, link: "https://meet.example" };
  expect(journeyStep(linked, before)).toBe(3);
  expect(journeyStep(linked, Date.parse("2027-01-10T10:14:00Z"))).toBe(3);
  expect(journeyStep(linked, Date.parse("2027-01-10T10:15:00Z"))).toBe(4);
  expect(journeyStep({ ...linked, status: "done" }, before)).toBe(5);
});
