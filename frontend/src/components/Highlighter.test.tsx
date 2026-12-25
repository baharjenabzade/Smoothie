import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PrefsProvider } from "../lib/prefs";
import { ModelHighlighter } from "./Highlighter";

afterEach(cleanup);

it("saves highlights only when the learner presses Save, and keeps unsaved marks on return", async () => {
  const onSave = vi.fn(async () => undefined);
  const show = () => render(<PrefsProvider><ModelHighlighter answerId={1} text="big house" initial={[{ start: 0, end: 3, kind: "grammar" }]} onSave={onSave} /></PrefsProvider>);
  const button = () => document.querySelector<HTMLButtonElement>(".hl-foot .btn-primary");
  const first = show();
  expect(button()!.disabled).toBe(true);
  fireEvent.click(document.querySelector(".hl-pen-erase")!);
  fireEvent.click(document.querySelector("mark")!);
  first.unmount();
  expect(onSave).not.toHaveBeenCalled();

  show();
  expect(document.querySelector("mark")).toBeNull();
  fireEvent.click(button()!);
  expect(onSave).toHaveBeenCalledWith(1, []);
  await vi.waitFor(() => expect(button()).toBeNull());
  expect(screen.getByRole("toolbar")).toBeTruthy();
});
