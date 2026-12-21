import { describe, it, expect } from "vitest";
import { buildAuditCommandsForRoots } from "./testkit";

describe("#467", () => {
  it("one quoted command per distinct directory, skipping empty lines", () => {
    const input = "./a/src\n\n  \n./my pkg/src/nested\n./a/src/\n";
    expect(buildAuditCommandsForRoots(input)).toEqual([
      "soroban-testkit audit ./a/src",
      "soroban-testkit audit './my pkg/src/nested'",
    ]);
  });
  it("strict and standard differ", () => {
    expect(buildAuditCommandsForRoots(["pkg/src/nested"], true)).toEqual(["soroban-testkit audit pkg/src/nested --strict"]);
    expect(buildAuditCommandsForRoots(["pkg/src/nested"])).toEqual(["soroban-testkit audit pkg/src/nested"]);
  });
});
