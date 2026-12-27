import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(app, "../..");
const { version, productName } = JSON.parse(
  await readFile(resolve(app, "src-tauri/tauri.conf.json"), "utf8"),
);
const target = resolve(
  process.env.CARGO_TARGET_DIR || resolve(app, "src-tauri/target"),
  "release",
);
const setup = resolve(
  target,
  "bundle/nsis",
  productName + "_" + version + "_x64-setup.exe",
);
const signature = (await readFile(setup + ".sig", "utf8")).trim();
if (!signature) throw Error("Tanda tangan installer belum dibuat");
const installer = await readFile(setup);
if (
  installer.toString("ascii", 0, 2) !== "MZ" ||
  !installer.includes(Buffer.from("NullsoftInst"))
) {
  throw Error("Berkas installer NSIS tidak valid.");
}
const name = "OMZETARA-Kasir-Setup-x64.exe";
const sha256 = createHash("sha256").update(installer).digest("hex");
const out = resolve(repo, "public/downloads");
await mkdir(out, { recursive: true });
await writeFile(resolve(out, name), installer);
await writeFile(
  resolve(repo, "src/lib/windows-release.json"),
  JSON.stringify({ version, name, bytes: installer.length, sha256 }, null, 2) +
    "\n",
);
await writeFile(
  resolve(out, "latest.json"),
  JSON.stringify(
    {
      version,
      platforms: {
        "windows-x86_64": {
          signature,
          url: "https://www.omzetara.biz.id/downloads/" + name + "?v=" + sha256.slice(0, 12),
        },
      },
    },
    null,
    2,
  ) + "\n",
);
console.log(
  "Installer Windows siap:",
  name,
  version,
  installer.length,
  "bytes",
);
