import { describe, expect, it } from "vitest";
import {
  buildCommand,
  buildLimitsWorksheetCsv,
  buildLimitsWorksheetRows,
  classifyLimitsFailure,
  compareLimitsCommands,
  explainLimitsFailureStages,
  highlightRustSignatureParameter,
  parseRustFunctionParameters,
  suggestRampNamesFromRustSignature,
  type CommandOptions,
} from "./testkit";

const fixture: CommandOptions = {
  command: "limits",
  path: "custom/out/payout.wasm",
  format: "html",
  open: false,
  fn: "batch_payout",
  ramp: "recipients",
  strict: false,
};

describe("issue #462 Limits measurement worksheet", () => {
  it("downloads a CSV with function, ramp, input size, and blank measurement columns", () => {
    const csv = buildLimitsWorksheetCsv(fixture, "10, 100");
    const lines = csv.trim().split("\n");

    expect(lines[0]).toBe("function,ramp,input_size,cpu_instructions,memory_bytes");
    expect(lines[1]).toBe("batch_payout,recipients,10,,");
    expect(lines[2]).toBe("batch_payout,recipients,100,,");
  });

  it("keeps the generated Limits command on the custom WASM fixture without executing it", () => {
    const rows = buildLimitsWorksheetRows(fixture, [25]);

    expect(rows).toHaveLength(1);
    expect(rows[0].artifactPath).toBe("custom/out/payout.wasm");
    expect(rows[0].command).toBe(
      "soroban-testkit limits --contract custom/out/payout.wasm --fn batch_payout --ramp recipients",
    );
    expect(rows[1]).toBeUndefined();
  });

  it("deduplicates input sizes and ignores invalid values", () => {
    const csv = buildLimitsWorksheetCsv(fixture, "10, nope, 10, -5, 0, 25");

    expect(csv.trim().split("\n").slice(1)).toEqual([
      "batch_payout,recipients,10,,",
      "batch_payout,recipients,25,,",
    ]);
  });
});

describe("issue #463 ramp suggestions from pasted Rust signatures", () => {
  it("lists named parameters and excludes the environment argument", () => {
    const pasted = `
      #[contractimpl]
      impl Payout {
          pub fn batch_payout(
              env: Env,
              recipients: Vec<Address>,
              amount: i128,
          ) -> Vec<Address> {
              // ...
          }
      }
    `;

    expect(parseRustFunctionParameters(pasted)).toEqual([
      { name: "recipients", type: "Vec<Address>" },
      { name: "amount", type: "i128" },
    ]);
    expect(suggestRampNamesFromRustSignature(pasted)).toEqual(["recipients", "amount"]);
  });

  it("handles references to Env, nested generics, and multiple signatures", () => {
    const pasted = `
      fn batch_payout(env: &Env, recipients: Vec<(Address, i128)>, fee: Option<u32>) {}
      fn transfer(env: &soroban_sdk::Env, from: Address, to: Address, amount: i128) {}
    `;

    expect(suggestRampNamesFromRustSignature(pasted)).toEqual(["recipients", "fee", "from", "to", "amount"]);
  });
});

describe("issue #465 compare Limits commands across WASM versions", () => {
  it("accepts two artifact paths while sharing function and ramp inputs", () => {
    const comparisons = compareLimitsCommands(
      fixture,
      "custom/out/payout-v1.wasm",
      "custom/out/payout-v2.wasm",
    );

    expect(comparisons).toHaveLength(2);
    expect(comparisons.map((entry) => entry.version)).toEqual(["A", "B"]);
    expect(comparisons[0].command).toBe(
      "soroban-testkit limits --contract custom/out/payout-v1.wasm --fn batch_payout --ramp recipients",
    );
    expect(comparisons[1].command).toBe(
      "soroban-testkit limits --contract custom/out/payout-v2.wasm --fn batch_payout --ramp recipients",
    );
    expect(comparisons.every((entry) => entry.command.includes("--fn batch_payout"))).toBe(true);
    expect(comparisons.every((entry) => entry.command.includes("--ramp recipients"))).toBe(true);
  });

  it("uses the current custom path when a comparison path is blank", () => {
    const comparisons = compareLimitsCommands(fixture, "", "custom/out/payout-next.wasm");

    expect(comparisons[0].artifactPath).toBe("custom/out/payout.wasm");
    expect(comparisons[0].command).toContain("custom/out/payout.wasm");
    expect(comparisons[1].command).toContain("custom/out/payout-next.wasm");
  });
});

describe("issue #466 Limits failure stages", () => {
  it("distinguishes artifact loading, function lookup, and argument selection with examples", () => {
    const stages = explainLimitsFailureStages(fixture);

    expect(stages.map((entry) => entry.stage)).toEqual([
      "Artifact loading",
      "Function lookup",
      "Argument selection",
    ]);
    expect(stages[0].exampleError).toContain("custom/out/payout.wasm");
    expect(stages[1].exampleError).toContain("batch_payout");
    expect(stages[2].exampleError).toContain("recipients");
    expect(stages.every((entry) => entry.exampleCommand.includes("custom/out/payout.wasm"))).toBe(true);
    expect(stages.every((entry) => entry.exampleCommand.includes("--fn batch_payout"))).toBe(true);
  });

  it("classifies reported failures into the corresponding stage", () => {
    expect(classifyLimitsFailure("failed to load WASM artifact: No such file")).toBe("artifact-loading");
    expect(classifyLimitsFailure('function "batch_payout" was not found')).toBe("function-lookup");
    expect(classifyLimitsFailure('ramp parameter "recipients" is not in signature')).toBe("argument-selection");
  });

  it("keeps the shared command fixture available to the command builder", () => {
    expect(buildCommand(fixture)).toContain("--contract custom/out/payout.wasm");
  });
});

describe("issue #459 Limits signature preview", () => {
  it("highlights the selected batch_payout argument without changing the signature", () => {
    const signature = "pub fn batch_payout(env: Env, recipients: Vec<Address>, amount: i128)";
    const parts = highlightRustSignatureParameter(signature, "recipients");

    expect(parts.filter((part) => part.highlighted).map((part) => part.text)).toEqual(["recipients"]);
    expect(parts.map((part) => part.text).join("")).toBe(signature);
  });

  it("keeps the custom WASM fixture and batch_payout command offline", () => {
    const command = buildCommand({
      ...fixture,
      path: "custom/out/payout.wasm",
      fn: "batch_payout",
      ramp: "recipients",
    });

    expect(command).toBe(
      "soroban-testkit limits --contract custom/out/payout.wasm --fn batch_payout --ramp recipients",
    );
  });
});
