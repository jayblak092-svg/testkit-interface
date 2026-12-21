import { describe, expect, it } from "vitest";
import { buildCommand, buildLimitsCommandsForFunctions, parseFunctionNames, type CommandOptions } from "./testkit";

const base: CommandOptions = { command: "limits", path: "custom/out/payout.wasm", format: "html", open: false, fn: "batch_payout", ramp: "recipients", strict: false };

describe("issue #457 multi-function limits", () => {
  it("dedupes names", () => {
    expect(parseFunctionNames("batch_payout, transfer batch_payout\n")).toEqual(["batch_payout", "transfer"]);
  });
  it("generates one command per function using the custom wasm path", () => {
    const cmds = buildLimitsCommandsForFunctions(base, ["batch_payout", "transfer", "batch_payout"]);
    expect(cmds).toHaveLength(2);
    expect(cmds[0]).toBe(buildCommand(base));
    expect(cmds[0]).toContain("custom/out/payout.wasm");
    expect(cmds[1]).toContain("--fn transfer");
  });
  it("returns nothing for empty input", () => {
    expect(buildLimitsCommandsForFunctions(base, " , ")).toEqual([]);
  });
});
