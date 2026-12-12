export const dynamic = "force-static";

export function GET() {
  const manifest = {
    name: "OMZETARA Scanner",
    short_name: "OMZETARA Scan",
    description: "Scanner kode pesanan OMZETARA. Kamera memerlukan HTTPS.",
    start_url: "/scanner",
    scope: "/scanner",
    display: "standalone",
    background_color: "#0B1F44",
    theme_color: "#0B1F44",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/brand/omzetara-mark.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
