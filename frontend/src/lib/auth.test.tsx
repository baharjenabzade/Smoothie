import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./auth";

afterEach(cleanup);

function Probe() {
  const { user, status, retry, logout } = useAuth();
  return <><p>{`${status} ${user?.name ?? "nobody"}`}</p><button onClick={retry}>retry</button><button onClick={() => { logout().catch(() => undefined); }}>out</button></>;
}
const reply = (status: number, body: unknown) => vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body), { status }));
const offline = () => vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));

it("treats only a 401 as signed out, and recovers from a lost connection", async () => {
  offline();
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText("failed nobody");
  reply(200, { name: "Dana" });
  fireEvent.click(screen.getByText("retry"));
  await screen.findByText("ready Dana");

  offline();   // logging out didn't reach the server: still signed in
  fireEvent.click(screen.getByText("out"));
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.getByText("ready Dana")).toBeTruthy();

  cleanup();
  reply(401, { detail: { code: "not_authenticated", message: "" } });
  render(<AuthProvider><Probe /></AuthProvider>);
  await screen.findByText("ready nobody");
});
