import { expect, test } from "vitest";
import { strength } from "./password";

test("a password's strength counts the rules it meets, and a common pattern is always weak", () => {
  expect(strength("").score).toBe(0);
  expect(strength("kbzt").score).toBe(1);
  expect(strength("Kbzt7mwo").score).toBe(2);
  expect(strength("Kbzt7mwo!xLp").score).toBe(4);
  expect(strength("Password12345!")).toMatchObject({ score: 1, guessable: true });
  expect(strength("Kbzt7mwo!aaaa").guessable).toBe(true);
});
