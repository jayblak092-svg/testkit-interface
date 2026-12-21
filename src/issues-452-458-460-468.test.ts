import { describe, expect, it } from "vitest";
import {
  buildCommand,
  buildCoverageHandoffNote,
  compareAuditModes,
  deriveLimitsWasmPath,
  parseContractSpecFunctions,
  type CommandOptions,
} from "./testkit";

const base: CommandOptions = {
  command: "audit",
  path: "./contracts/payments/src",
  format: "html",
  open: false,
  fn: "batch_payout",
  ramp: "recipients",
  strict: false,
};

describe("#468 compare strict and standard Audit commands", () => {
  it("shows only the --strict flag difference for a nested source directory", () => {
    const result = compareAuditModes(base);
    expect(result.path).toBe("./contracts/payments/src");
    expect(result.standardCommand).toBe("soroban-testkit audit ./contracts/payments/src");
    expect(result.strictCommand).toBe("soroban-testkit audit ./contracts/payments/src --strict");
    expect(result.flagDifference).toEqual(["--strict"]);
  });

  it("keeps the same quoted path in both modes", () => {
    const result = compareAuditModes({ ...base, path: "./my contracts/src", strict: true });
    expect(result.standardCommand).toBe('soroban-testkit audit "./my contracts/src"');
    expect(result.strictCommand).toBe('soroban-testkit audit "./my contracts/src" --strict');
  });
});

describe("#452 Coverage report handoff note", () => {
  const coverage: CommandOptions = { ...base, command: "coverage", path: "./my project/contracts", open: false };

  it.each(["html", "lcov", "text"] as const)("matches the selected %s format for a path with spaces", (format) => {
    const note = buildCoverageHandoffNote({ ...coverage, format });
    expect(note).toContain("- **Project path:** `./my project/contracts`");
    expect(note).toContain(`- **Report format:** \`${format}\``);
    expect(note).toContain(`soroban-testkit coverage "./my project/contracts" --format ${format}`);
    expect(note).toContain("## Instructions for the recipient");
  });

  it("gives format-specific recipient steps", () => {
    expect(buildCoverageHandoffNote({ ...coverage, format: "lcov" })).toContain("lcov trace");
    expect(buildCoverageHandoffNote({ ...coverage, format: "html" })).toContain("browser");
  });
});

describe("#458 derive Limits WASM path from a crate name", () => {
  it("normalizes hyphens to underscores in the release artifact path", () => {
    const preview = deriveLimitsWasmPath("batch-payout");
    expect(preview.path).toBe("target/wasm32v1-none/release/batch_payout.wasm");
    expect(preview.normalized).toBe(true);
    expect(preview.error).toBeNull();
  });

  it("generates a Limits command from the derived or a custom path without executing", () => {
    const derived = deriveLimitsWasmPath("batch_payout").path;
    expect(buildCommand({ ...base, command: "limits", path: derived })).toBe(
      "soroban-testkit limits --contract target/wasm32v1-none/release/batch_payout.wasm --fn batch_payout --ramp recipients",
    );
    expect(buildCommand({ ...base, command: "limits", path: "custom/out/payout.wasm" })).toBe(
      "soroban-testkit limits --contract custom/out/payout.wasm --fn batch_payout --ramp recipients",
    );
  });

  it("rejects invalid crate names", () => {
    expect(deriveLimitsWasmPath("").error).not.toBeNull();
    expect(deriveLimitsWasmPath("bad name").path).toBe("");
  });
});

describe("#460 import Limits function names from contract spec JSON", () => {
  const fixture = JSON.stringify([
    { type: "function", name: "__constructor", inputs: [], outputs: [] },
    { type: "function", name: "batch_payout", inputs: [{ name: "recipients" }], outputs: [] },
    { type: "struct", name: "Payout" },
    { function_v0: { name: "balance" } },
  ]);

  it("lists callable names from a local fixture", () => {
    expect(parseContractSpecFunctions(fixture)).toEqual({ functions: ["batch_payout", "balance"], errors: [] });
  });

  it("reports malformed specs", () => {
    expect(parseContractSpecFunctions("{not json").errors[0]).toMatch(/^Malformed spec/);
    expect(parseContractSpecFunctions('{"foo": 1}').errors[0]).toMatch(/^Malformed spec/);
    expect(parseContractSpecFunctions('[{"type":"function"}]').errors[0]).toMatch(/without a string "name"/);
  });

  it("generates commands for imported names with a custom WASM path", () => {
    const [name] = parseContractSpecFunctions(fixture).functions;
    expect(buildCommand({ ...base, command: "limits", path: "custom/out/payout.wasm", fn: name })).toBe(
      "soroban-testkit limits --contract custom/out/payout.wasm --fn batch_payout --ramp recipients",
    );
  });
});
