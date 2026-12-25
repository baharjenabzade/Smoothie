import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GoogleButton } from "./GoogleButton";

const id = { initialize: vi.fn(), renderButton: vi.fn(), prompt: vi.fn(), cancel: vi.fn() };

vi.mock("../lib/i18n", () => ({ useI18n: () => ({ t: (k: string) => k }) }));
vi.mock("../lib/prefs", () => ({ usePrefs: () => ({ lang: "fa" }) }));

beforeEach(() => {
  window.google = { accounts: { id } };
  // stands in for Google's script: "loads" as soon as it is added to the page
  vi.spyOn(document.head, "appendChild").mockImplementation((n) => { (n as HTMLScriptElement).onload?.(new Event("load")); return n; });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("offers the visitor's Google account, and takes the offer away when they leave the page", async () => {
  render(<GoogleButton clientId="x" onCredential={() => undefined} />);
  await waitFor(() => expect(id.prompt).toHaveBeenCalled());
  cleanup();
  expect(id.cancel).toHaveBeenCalled();
});
