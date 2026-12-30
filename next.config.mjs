/** @type {import('next').NextConfig} */
const supabaseHost = (() => {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
})();

const connectSources = ["'self'", "https://*.supabase.co", "wss://*.supabase.co"];
if (supabaseHost) {
  connectSources.push(`https://${supabaseHost}`, `wss://${supabaseHost}`);
}

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com https://*.supabase.co",
  "img-src 'self' data: blob: https://*.supabase.co https://tile.openstreetmap.org",
  "media-src 'self' blob: https://*.supabase.co",
  "worker-src 'self' blob:",
  `connect-src ${connectSources.join(" ")}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(self)",
  },
];

if (process.env.NODE_ENV === "production") {
  securityHeaders.push({
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  });
}

const nextConfig = {
  outputFileTracingIncludes: { "/api/receiver/download": ["./private/receiver.apk"] },
  reactStrictMode: true,
  poweredByHeader: false,
  ...(process.env.OMZETARA_LOW_DISK === "1" ? {
    webpack(config) { config.cache = false; return config; },
  } : {}),
  experimental: {
    ...(process.env.OMZETARA_LOW_MEMORY === "1"
      ? { cpus: 1, webpackMemoryOptimizations: true }
      : {}),
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**.supabase.co" }],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/kurir",
        headers: [{key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=(self), payment=(), usb=()"}],
      },
      {
        source: "/omzeshop/kurir",
        headers: [{key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=(self), payment=(), usb=()"}],
      },
      {
        source: "/downloads/OMZETARA-Kasir-Setup-x64.exe",
        headers: [
          { key: "Content-Type", value: "application/octet-stream" },
          { key: "Content-Disposition", value: 'attachment; filename="OMZETARA-Kasir-Setup-x64.exe"' },
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
