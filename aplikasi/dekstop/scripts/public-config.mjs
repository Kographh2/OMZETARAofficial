const env = process.env;
function origin(value, suffix) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash || !url.hostname.endsWith(suffix))
    throw new Error("Origin HTTPS tidak valid");
  return url.hostname;
}
const api = origin(env.API_BASE_URL, "");
const auth = origin(env.NEXT_PUBLIC_SUPABASE_URL, ".supabase.co");
const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) {
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) throw new Error("Kunci publik tidak valid");
  const claims = JSON.parse(Buffer.from(key.split(".")[1],"base64url"));
  if (claims.role !== "anon" || claims.ref !== auth.split(".")[0])
    throw new Error("Periksa kunci publik dan proyek Supabase");
}
process.stdout.write(JSON.stringify({api,auth,key}));
