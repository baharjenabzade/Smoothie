import { expect, it } from "vitest";
import { ownKey } from "./ownKey";

it("keeps drafts per account and hands an old shared draft to the first one only", () => {
  localStorage.setItem("draft:7", "unsent essay");
  expect(localStorage.getItem(ownKey(0, "draft:7"))).toBeNull(); // nobody signed in: leave it alone
  expect(localStorage.getItem(ownKey(1, "draft:7"))).toBe("unsent essay");
  expect(localStorage.getItem(ownKey(2, "draft:7"))).toBeNull();
  localStorage.setItem(ownKey(2, "draft:7"), "mine");
  expect(localStorage.getItem(ownKey(1, "draft:7"))).toBe("unsent essay");
});
