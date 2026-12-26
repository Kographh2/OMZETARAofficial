import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import release from "@/lib/windows-release.json";
import config from "../../aplikasi/dekstop/src-tauri/tauri.conf.json";

test("installer Windows sesuai versi dan checksum halaman unduhan", () => {
  const bytes = readFileSync("public/downloads/" + release.name);
  expect(release.version).toBe(config.version);
  expect(bytes.subarray(0, 2).toString()).toBe("MZ");
  expect(bytes.includes("NullsoftInst")).toBe(true);
  expect(bytes.length).toBe(release.bytes);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(release.sha256);
});
