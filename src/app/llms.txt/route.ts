import { origin, publicPages } from "@/lib/public-search";

export const dynamic = "force-static";
export function GET() {
  const links = Object.entries(publicPages).map(
    ([path, [title, description]]) =>
      `- [${title}](${origin}${path}) — ${description}`,
  );
  return new Response(
    [
      "# OMZETARA",
      "",
      "> Aplikasi kasir (POS) dan pemesanan mandiri untuk UMKM Indonesia.",
      "",
      "Kasir mencatat pesanan dan pembayaran. Pemilik toko mengelola produk, staf, cabang dan laporan melalui web. Pelanggan dapat memesan melalui menu QR jika diaktifkan oleh toko.",
      "",
      "## Informasi resmi",
      "",
      ...links,
      "",
    ].join("\n"),
    {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
