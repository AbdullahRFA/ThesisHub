import { describe, expect, it } from "vitest";

describe("project test setup", () => {
  it("runs unit tests in the configured environment", () => {
    expect(document).toBeDefined();
  });
});
