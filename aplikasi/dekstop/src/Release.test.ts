import { describe, expect, it } from "vitest";
import config from "../src-tauri/tauri.conf.json";
import release from "../../../src/lib/windows-release.json";
import manifest from "../../../public/downloads/latest.json";
import source from "./Release.tsx?raw";

describe("Koneksi rilis Windows", () => {
  it("mengizinkan host kanonis web di WebView tanpa pengalihan domain", () => {
    const host = "https://www.omzetara.biz.id";
    const policy = config.app.security.csp.split(";").find(s => s.trim().startsWith("connect-src "));
    expect(policy?.trim().split(/\s+/)).toContain(host);
    expect(source).toContain(host);
    expect(config.plugins.updater.endpoints).toContain(host + "/downloads/latest.json");
  });
  it("menggunakan versi dan installer yang sama dengan halaman unduhan", () => {
    expect(manifest.version).toBe(release.version);
    const url = new URL(manifest.platforms["windows-x86_64"].url);
    expect(url.origin).toBe("https://www.omzetara.biz.id");
    expect(url.pathname).toBe("/downloads/" + release.name);
    expect(manifest.platforms["windows-x86_64"].signature).toBeTruthy();
  });
});
