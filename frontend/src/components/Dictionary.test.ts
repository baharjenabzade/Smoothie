import { expect, it } from "vitest";
import { pushRecent, recentLookups } from "./Dictionary";

it("keeps recent lookups separate for each account", () => {
  localStorage.setItem("smoothie:recent-lookups", '["shared"]');
  pushRecent(1, "apple");
  pushRecent(1, "pear");
  pushRecent(1, "apple");
  expect(recentLookups(1)).toEqual(["apple", "pear"]);
  expect(recentLookups(2)).toEqual([]);
  expect(localStorage.getItem("smoothie:recent-lookups")).toBeNull();
});
