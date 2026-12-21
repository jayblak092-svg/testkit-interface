import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";
import {
  buildAuditPrChecklistMarkdown,
  resolveAuditExportContext,
  type CommandOptions,
} from "./testkit";

const nestedAuditFixture: CommandOptions = {
  command: "audit",
  path: "./contracts/escrow/src",
  format: "html",
  open: false,
  fn: "",
  ramp: "",
  strict: true,
  shell: "bash",
};

const readBlobText = async (blob: Blob): Promise<string> => {
  if (typeof blob.text === "function") {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("issue #469 Audit pull request checklist export", () => {
  it("generates Markdown checkboxes for scope, command, findings, and follow-up in strict mode for a nested directory", () => {
    const markdown = buildAuditPrChecklistMarkdown(nestedAuditFixture);
    const checkboxLines = markdown.split("\n").filter((line) => line.startsWith("- [ ] "));

    expect(checkboxLines).toHaveLength(4);
    expect(checkboxLines[0]).toContain("**Scope:**");
    expect(checkboxLines[0]).toContain("`./contracts/escrow/src`");
    expect(checkboxLines[0]).toContain("(strict mode)");
    expect(checkboxLines[1]).toContain("**Command:**");
    expect(checkboxLines[1]).toContain("`soroban-testkit audit ./contracts/escrow/src --strict`");
    expect(checkboxLines[2]).toContain("**Findings:**");
    expect(checkboxLines[2]).toContain("non-zero exit status");
    expect(checkboxLines[3]).toContain("**Follow-up:**");
  });

  it("generates standard mode output separately without --strict for the same nested directory", () => {
    const standardOptions: CommandOptions = { ...nestedAuditFixture, strict: false };
    const markdown = buildAuditPrChecklistMarkdown(standardOptions);
    const checkboxLines = markdown.split("\n").filter((line) => line.startsWith("- [ ] "));

    expect(checkboxLines).toHaveLength(4);
    expect(checkboxLines[0]).toContain("`./contracts/escrow/src`");
    expect(checkboxLines[0]).toContain("(standard mode)");
    expect(checkboxLines[1]).toContain("`soroban-testkit audit ./contracts/escrow/src`");
    expect(checkboxLines[1]).not.toContain("--strict");
    expect(checkboxLines[2]).toContain("exit with status 0");
  });

  it("normalizes nested absolute paths against repoRoot and falls back to ./src when path is blank", () => {
    const absoluteContext = resolveAuditExportContext(
      { ...nestedAuditFixture, path: "/workspace/demo/contracts/escrow/src" },
      "/workspace/demo",
    );
    expect(absoluteContext).toEqual({
      scopePath: "./contracts/escrow/src",
      mode: "strict",
      command: "soroban-testkit audit ./contracts/escrow/src --strict",
    });

    const blankMarkdown = buildAuditPrChecklistMarkdown({
      ...nestedAuditFixture,
      path: "   ",
      strict: false,
    });
    expect(blankMarkdown).toContain("`./src`");
    expect(blankMarkdown).toContain("`soroban-testkit audit ./src`");
  });

  it("quotes nested directories with spaces and safely fences backticks in Markdown", () => {
    const spaced = buildAuditPrChecklistMarkdown({
      ...nestedAuditFixture,
      path: "./contracts/safe math/src",
      strict: true,
    });
    expect(spaced).toContain('`soroban-testkit audit "./contracts/safe math/src" --strict`');

    const backticked = buildAuditPrChecklistMarkdown({
      ...nestedAuditFixture,
      path: "./contracts/a`b/src",
      strict: false,
    });
    expect(backticked).toContain("``./contracts/a`b/src``");
  });

  it("renders, copies, and downloads strict vs standard PR checklists in the Audit workbench UI", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const capturedBlobs: Blob[] = [];
    const capturedDownloads: string[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      capturedBlobs.push(blob);
      return "blob:audit-checklist";
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      capturedDownloads.push(this.download);
    });

    render(<App />);

    // Not rendered on default coverage tab
    expect(screen.queryByTestId("audit-pr-checklist-preview")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "audit" }));

    const pathInput = screen.getByRole("textbox", { name: /project or contract path/i });
    fireEvent.change(pathInput, { target: { value: "./contracts/escrow/src" } });

    const preview = screen.getByTestId("audit-pr-checklist-preview");
    expect(preview).toHaveTextContent("- [ ] **Scope:** Confirmed audit source directory `./contracts/escrow/src` (strict mode).");
    expect(preview).toHaveTextContent("`soroban-testkit audit ./contracts/escrow/src --strict`");
    expect(preview).toHaveTextContent("- [ ] **Findings:**");
    expect(preview).toHaveTextContent("- [ ] **Follow-up:**");

    fireEvent.click(screen.getByRole("button", { name: "Copy Audit PR checklist" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(buildAuditPrChecklistMarkdown(nestedAuditFixture));
    });

    fireEvent.click(screen.getByRole("button", { name: "Download Audit PR checklist Markdown" }));
    expect(capturedDownloads).toEqual(["soroban-testkit-audit-pr-checklist.md"]);
    expect(await readBlobText(capturedBlobs[0])).toBe(buildAuditPrChecklistMarkdown(nestedAuditFixture));

    // Switch to standard mode (uncheck strict)
    fireEvent.click(screen.getByRole("checkbox", { name: "Fail on warnings (Audit strict mode)" }));
    expect(preview).toHaveTextContent("(standard mode)");
    expect(preview).toHaveTextContent("`soroban-testkit audit ./contracts/escrow/src`");
    expect(preview.textContent).not.toContain("--strict");

    fireEvent.click(screen.getByRole("button", { name: "Download Audit PR checklist Markdown" }));
    expect(await readBlobText(capturedBlobs[1])).toBe(
      buildAuditPrChecklistMarkdown({ ...nestedAuditFixture, strict: false }),
    );
  });
});
