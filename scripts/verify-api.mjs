#!/usr/bin/env node
/**
 * Verify that the API hostname returns JSON (not an HTML fallback page).
 *
 * Usage:
 *   node scripts/verify-api.mjs
 *   API_BASE_URL=https://api.omzetara.biz.id npm run verify:api
 */

const base = (process.env.API_BASE_URL ?? "https://api.omzetara.biz.id").replace(/\/+$/, "");
const endpoints = ["/health", "/health/live", "/v1/admin/api/overview"];

let failed = 0;

for (const path of endpoints) {
  const url = `${base}${path}`;
  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
    const contentType = response.headers.get("content-type") ?? "";
    const text = await response.text();
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }

    const isJson = contentType.includes("application/json") && payload !== null;
    const ok = isJson && response.status < 500;

    if (path === "/v1/admin/api/overview") {
      // Unauthenticated admin probe: any JSON HTTP error response is healthy
      // (the important part is that it is not an HTML error page).
      console.log(
        `${ok ? "OK  " : "FAIL"} ${path} -> ${response.status} (${contentType || "no content-type"})`,
      );
      if (!ok) failed += 1;
      continue;
    }

    const status = payload?.status ?? payload?.data?.status;
    const healthy = ok && (response.status === 200 || status === "ok" || status === "live");

    console.log(
      `${healthy ? "OK  " : "FAIL"} ${path} -> ${response.status} (${contentType || "no content-type"})`,
    );

    if (!healthy) {
      if (text.length > 0) console.log(`     body: ${text.slice(0, 240).replace(/\n/g, " ")}`);
      failed += 1;
    }
  } catch (error) {
    console.log(`FAIL ${path} -> ${error instanceof Error ? error.message : error}`);
    failed += 1;
  }
}

if (failed > 0) {
  console.error(`\nAPI check gagal (${failed} endpoint). Pastikan apps/api berjalan dan API_BASE_URL benar.`);
  process.exit(1);
}

console.log(`\nSemua endpoint merespons JSON di ${base}`);