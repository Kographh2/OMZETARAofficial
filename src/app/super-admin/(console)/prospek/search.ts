"use server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import {
  citySchema,
  osmQuery,
  parseResults,
  type Business,
} from "@/lib/outreach/content";
export async function findBusinesses(
  _: { rows: Business[]; note: string },
  form: FormData,
) {
  const { user } = await requireSuperAdmin();
  const city = citySchema.safeParse(form.get("city")),
    category = z
      .enum(["makanan", "ritel", "jasa"])
      .safeParse(form.get("category"));
  if (!city.success || !category.success)
    return { rows: [], note: "Masukkan nama kota atau kabupaten." };
  if (!rateLimit("osm:" + user.id, 5, 60000).ok)
    return { rows: [], note: "Tunggu satu menit sebelum mencari lagi." };
  try {
    const url = new URL("https://overpass-api.de/api/interpreter");
    url.searchParams.set("data", osmQuery(city.data, category.data));
    const response = await fetch(url, {
      headers: {
        "User-Agent": "OMZETARA/1.0 (https://omzetara.biz.id)",
        Accept: "application/json",
      },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(19000),
    });
    if (!response.ok) throw Error();
    const raw = await response.json();
    if (raw.remark) throw Error();
    const rows = parseResults(raw, city.data);
    return {
      rows,
      note: rows.length
        ? rows.length +
          " usaha ditemukan di " +
          city.data +
          ". Periksa kembali kontak di situs usaha."
        : "Tidak ada kontak publik yang cocok. Coba kota terdekat atau kategori lain.",
    };
  } catch {
    return {
      rows: [],
      note: "OpenStreetMap belum merespons. Coba lagi nanti atau gunakan tautan Google Maps.",
    };
  }
}
