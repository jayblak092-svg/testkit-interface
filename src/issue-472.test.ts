import { describe, it, expect } from "vitest";
import { buildAuditPath, buildCommand } from "./testkit";

describe("#472", () => {
  it("joins without duplicate separators", () => {
    expect(buildAuditPath("./contracts/", "/escrow/", "/src/")).toBe("./contracts/escrow/src");
    expect(buildAuditPath(".", "escrow")).toBe("./escrow/src");
  });
  it("nested src dir, strict and standard output", () => {
    const p = buildAuditPath("contracts", "escrow", "src/nested");
    expect(p).toBe("contracts/escrow/src/nested");
    expect(buildCommand({ command: "audit", path: p, format: "html", open: false, fn: "", ramp: "", strict: true })).toContain("--strict");
    expect(buildCommand({ command: "audit", path: p, format: "html", open: false, fn: "", ramp: "", strict: false })).not.toContain("--strict");
  });
});
