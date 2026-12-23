import { describe, expect, it } from "vitest";
import { createScannerBuffer } from "./scanner";

describe("barcode scanner buffer", () => {
  it("emits a complete code on Enter", () => {
    const scanner = createScannerBuffer(4);
    expect(scanner.feed("1")).toBeNull();
    expect(scanner.feed("2")).toBeNull();
    expect(scanner.feed("3")).toBeNull();
    expect(scanner.feed("4")).toBeNull();
    expect(scanner.enter()).toBe("1234");
    scanner.dispose();
  });

  it("ignores short buffers", () => {
    const scanner = createScannerBuffer(4);
    expect(scanner.feed("1")).toBeNull();
    expect(scanner.enter()).toBeNull();
    scanner.dispose();
  });

  it("resets between scans", () => {
    const scanner = createScannerBuffer(4);
    scanner.feed("1234");
    expect(scanner.enter()).toBe("1234");
    scanner.feed("5678");
    expect(scanner.enter()).toBe("5678");
    scanner.dispose();
  });
});