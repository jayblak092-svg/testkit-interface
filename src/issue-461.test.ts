import { describe, expect, it } from "vitest";
import { previewLimitsProfiles, profileArtifactPath, type CommandOptions } from "./testkit";

const base: CommandOptions = { command: "limits", path: "", format: "html", open: false, fn: "batch_payout", ramp: "recipients", strict: false };

describe("issue #461 build profile preview", () => {
  it("derives both artifact paths from one name", () => {
    expect(profileArtifactPath("payout", "debug")).toBe("target/wasm32v1-none/debug/payout.wasm");
    expect(profileArtifactPath("payout.wasm", "release")).toBe("target/wasm32v1-none/release/payout.wasm");
  });
  it("previews two commands for batch_payout", () => {
    const [d, r] = previewLimitsProfiles(base, "payout");
    expect(d.command).toContain("target/wasm32v1-none/debug/payout.wasm");
    expect(r.command).toContain("target/wasm32v1-none/release/payout.wasm");
    expect(d.command).toContain("--fn batch_payout");
  });
  it("swaps the profile segment of a custom path", () => {
    const [d, r] = previewLimitsProfiles(base, "x", "out/release/payout.wasm");
    expect(d.artifactPath).toBe("out/debug/payout.wasm");
    expect(r.artifactPath).toBe("out/release/payout.wasm");
  });
});
