// Periksa isi indeks Git tanpa mencetak nilai, baris sumber atau token.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const git = (...args) => execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024 });
const root = git("rev-parse", "--show-toplevel").toString().trim();
process.chdir(root);
const entries = git("ls-files", "-s", "-z").toString().split("\0").filter(Boolean);
const problems = new Set();
const indexed = new Map();
const flag = (path, message) => problems.add(JSON.stringify(path) + " — " + message);
const disallowed = /(^|\/)(\.env(?:\..*)?|\.envrc|\.aws|\.ssh|\.vercel|keys|backups|exports|\.temp|id_rsa|id_ed25519|credentials\.json|service-account[^/]*\.json)(\/|$)|\.(?:pem|key|p12|pfx|jks|keystore|dpapi|kdbx|dump|sql\.gz|sqlite\d*|db|har|dmp|bak|log)$/i;
for (const entry of entries) {
  const tab = entry.indexOf("\t");
  const path = entry.slice(tab + 1);
  const [mode, hash, stage] = entry.slice(0, tab).split(" ");
  if (stage === "0") indexed.set(path, hash);
  if (stage !== "0" || mode === "120000") flag(path, "Periksa konflik atau tautan simbolis");
  if (disallowed.test(path) && path !== ".env.example") flag(path, "Berkas lokal atau sensitif");
  if (path.startsWith("aplikasi/dekstop/SS/") && hash !== "95ab40bf3bda59b71e7b10cf689ff0f563fa0e45")
    flag(path, "Tangkapan layar debugging baru");
}
const patterns = [
  "-----BEGIN (RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----",
  "(gh[pousr]_|github_pat_|sb_secret_|sk_live_)[A-Za-z0-9_-]{20,}",
  "(AKIA|ASIA)[A-Z0-9]{16}",
  "eyJ[A-Za-z0-9_-]{15,}\\.[A-Za-z0-9_-]{20,}\\.[A-Za-z0-9_-]{24,}",
  "(postgres(ql)?|mysql|mongodb(\\+srv)?)://[^[:space:]/]+:[^[:space:]/]+@",
  "^[[:space:]]*(export[[:space:]]+)?(SUPABASE_SERVICE_ROLE_KEY|BINDERPAY_PRIVATE_KEY|SUPABASE_JWT_SECRET|WEBHOOK_SIGNATURE_SECRET|BOOTSTRAP_SUPER_ADMIN_PASSWORD|DEMO_USER_PASSWORD|[^[:space:]]*:_authToken)[[:space:]]*=[[:space:]]*[^[:space:]#]{4,}",
];
try {
  const found = git("grep", "--cached", "-IlzE", "-e", patterns.join("|"), "--");
  for (const path of found.toString().split("\0").filter(Boolean)) flag(path, "Pola kredensial ditemukan");
} catch (error) {
  if (error.status !== 1) throw error;
}
const read = (name) => git("show", ":" + name);
const commercial = "LISENSI-KOMERSIAL.txt";
for (const name of ["LICENSE", commercial]) {
  if (!indexed.has(name)) flag(name, "Berkas lisensi wajib belum ada di indeks Git");
}
if (indexed.has("LICENSE") && indexed.has(commercial) &&
    indexed.get("LICENSE") !== indexed.get(commercial))
  flag("LICENSE", "Samakan dengan " + commercial);
const release = JSON.parse(read("src/lib/windows-release.json"));
const installer = "public/downloads/OMZETARA-Kasir-Setup-x64.exe";
const binary = read(installer);
if (installer !== "public/downloads/" + release.name || release.bytes !== binary.length ||
    createHash("sha256").update(binary).digest("hex") !== release.sha256)
  flag(installer, "Berkas rilis tidak cocok dengan metadata");
for (const warning of problems) console.error(warning);
console.log(entries.length, "entri Git diperiksa.", problems.size, "temuan.");
if (problems.size) process.exitCode = 1;
