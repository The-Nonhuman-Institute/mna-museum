import { describe, expect, it } from "vitest";
import { captureProblem } from "../../system/src/capture-guard";

describe("captureProblem", () => {
  it("refuses Vercel's pause page, which once became four thumbnails", () => {
    expect(captureProblem(402, "This deployment is temporarily paused", false)).toMatch(/402/);
    expect(captureProblem(200, "This deployment is temporarily paused", false)).toMatch(/paused/);
  });
  it("refuses a page without the capture target", () => {
    expect(captureProblem(200, "", false)).toMatch(/did not render/);
  });
  it("accepts the work", () => {
    expect(captureProblem(200, "", true)).toBeNull();
    expect(captureProblem(null, "a poem about pauses", true)).toBeNull();
  });
});
