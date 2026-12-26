import { expect, test } from "vitest";
import { CITIES } from "./centers";

test("every centre can be shown and called, and every pin is on the picture", () => {
  for (const c of Object.values(CITIES)) {
    expect(c.centers.length).toBeGreaterThan(0);
    for (const v of [c.x, c.y]) { expect(v).toBeGreaterThan(0); expect(v).toBeLessThan(100); }
    for (const x of c.centers) {
      expect(x.phone).toMatch(/^0\d{7,10}$/);
      expect(x.site ?? "https://").toMatch(/^https:\/\//);
      for (const s of [x.name, x.address, x.hours, x.note]) if (s) expect(s.fa && s.en).toBeTruthy();
    }
  }
});
