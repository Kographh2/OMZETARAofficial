// Copyright 2026 OMZETARA. Local release signing and public verification.
import { execFileSync } from "node:child_process";
import {
  createHash,
  generateKeyPairSync,
  sign,
  verify,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const out = ".omzetara",
  local = ".omz-local-keys/release.json";
const hash = (x) => createHash("sha256").update(x).digest("hex");
const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(
    (f) =>
      f &&
      !f.startsWith(out + "/") &&
      !f.startsWith(".omz-local-keys/") &&
      existsSync(f) &&
      /\.(tsx?|jsx?|cjs|mjs|sql|css|rs|html|toml|svg|exe)$|^(LICENSE|LISENSI-KOMERSIAL.txt|README.md)$|\/(tauri\.conf|package)\.json$|^package\.json$/i.test(
        f,
      ),
  )
  .sort();
const inventory = Object.fromEntries(
  files.map((file) => [
    file,
    hash(
      file.endsWith(".exe")
        ? readFileSync(file)
        : readFileSync(file, "utf8").replace(/\r\n/g, "\n"),
    ),
  ]),
);
const manifest = out + "/release.json";
if (process.argv.includes("--sign")) {
  if (!existsSync(local)) {
    assert(
      !existsSync(manifest),
      "Restore the original private signing material.",
    );
    execFileSync("git", ["check-ignore", local]);
    mkdirSync(".omz-local-keys", { recursive: true, mode: 0o700 });
    const pair = generateKeyPairSync("ed25519", {
      publicKeyEncoding: { format: "pem", type: "spki" },
      privateKeyEncoding: { format: "pem", type: "pkcs8" },
    });
    writeFileSync(
      local,
      JSON.stringify({ ...pair, key: randomBytes(32).toString("hex") }),
      { mode: 0o600, flag: "wx" },
    );
  }
  const { publicKey, privateKey, key } = JSON.parse(readFileSync(local));
  mkdirSync(out, { recursive: true });
  const data = {
    publisher: "OMZETARA",
    author: "OMZETARRA",
    contact: "https://omzetara.biz.id/contact",
    license: "Proprietary",
    version: JSON.parse(readFileSync("src/lib/windows-release.json")).version,
    files: inventory,
  };
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(data)),
    cipher.final(),
  ]);
  const sealed = Buffer.concat([iv, cipher.getAuthTag(), body]);
  writeFileSync(out + "/archive.enc", sealed);
  const payload = { ...data, archiveSha256: hash(sealed) };
  const signature = sign(
    null,
    Buffer.from(JSON.stringify(payload)),
    privateKey,
  ).toString("base64");
  writeFileSync(
    manifest,
    JSON.stringify({ payload, publicKey, signature }, null, 2) + "\n",
  );
}
const { payload, publicKey, signature } = JSON.parse(readFileSync(manifest));
assert(
  verify(
    null,
    Buffer.from(JSON.stringify(payload)),
    publicKey,
    Buffer.from(signature, "base64"),
  ),
);
assert.deepEqual(payload.files, inventory);
const sealed = readFileSync(out + "/archive.enc");
assert.equal(hash(sealed), payload.archiveSha256);
if (existsSync(local)) {
  const keys = JSON.parse(readFileSync(local));
  assert.equal(keys.publicKey, publicKey);
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(keys.key, "hex"),
    sealed.subarray(0, 12),
  );
  decipher.setAuthTag(sealed.subarray(12, 28));
  assert.deepEqual(
    JSON.parse(
      Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]),
    ).files,
    inventory,
  );
}
console.log(
  "OMZETARA",
  payload.version,
  files.length,
  "files verified. Public key SHA-256",
  hash(publicKey),
);
