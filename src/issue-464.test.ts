import { describe, expect, it } from "vitest";
import { buildLimitsChecklist, type CommandOptions } from "./testkit";

const base: CommandOptions = { command: "limits", path: "custom/out/payout.wasm", format: "html", open: false, fn: "batch_payout", ramp: "recipients", strict: false };

describe("issue #464 limits build checklist", () => {
  it("lists target dir, build, verify and run steps", () => {
    const steps = buildLimitsChecklist(base, "my project");
    expect(steps.map((s) => s.id)).toEqual(["enter-target", "build", "verify-artifact", "run-limits"]);
    expect(steps[0].command).toContain("my project");
    expect(steps[2].command).toContain("custom/out/payout.wasm");
    expect(steps[3].command).toContain("--fn batch_payout");
  });
  it("defaults the target directory", () => {
    expect(buildLimitsChecklist(base, " ")[0].command).toBe("cd .");
  });
});
