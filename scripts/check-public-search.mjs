// Run from the repository root after next build. No request is sent to a search engine.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";

const port = 34781;
const local = "http://127.0.0.1:" + port;
const site = "https://www.omzetara.biz.id";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  { stdio: "ignore", windowsHide: true },
);
const stopped = once(server, "exit");
async function read(path) {
  const response = await fetch(local + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(30000),
    headers: { "User-Agent": "Googlebot" },
  });
  assert.equal(response.status, 200, path + " returned " + response.status);
  return response.text();
}
try {
  for (let i = 0; i < 60; i++) {
    assert.equal(server.exitCode, null, "Local Next.js server stopped");
    try {
      await read("/robots.txt");
      break;
    } catch {
      await sleep(250);
    }
  }
  const robots = await read("/robots.txt");
  assert(robots.includes("Sitemap: " + site + "/sitemap.xml"));
  assert(!/^Disallow: \/\s*$/m.test(robots));
  const sitemap = await read("/sitemap.xml");
  const urls = Array.from(
    sitemap.matchAll(/<loc>([^<]+)<\/loc>/g),
    (m) => m[1],
  );
  assert.equal(new Set(urls).size, urls.length);
  assert(urls.includes(site + "/") && urls.includes(site + "/panduan/kasir"));
  const titles = new Set();
  for (const url of urls) {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, site);
    assert(
      !/^\/(order|receipt|api|pairing|super-admin|dashboard|login|auth|scanner|display|qris)(\/|$)/.test(
        pathname,
      ),
    );
    const html = await read(pathname);
    assert(!html.includes('name="robots" content="noindex'), pathname);
    const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
    const social = html.match(/property="og:url" content="([^"]+)"/)?.[1];
    assert(canonical && social, pathname+" missing metadata");
    assert.equal(new URL(canonical).href,url,pathname+" canonical");
    assert.equal(new URL(social).href,url,pathname+" og:url");
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    assert(title && !titles.has(title), pathname + " unique title");
    titles.add(title);
    const schema = Array.from(
      html.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/gs),
      (m) => JSON.parse(m[1]),
    );
    if (pathname === "/")
      assert(
        schema.some((s) =>
          s["@graph"]?.some((x) => x["@type"] === "SoftwareApplication"),
        ),
      );
    if (pathname === "/faq")
      assert(
        schema.some((s) => s["@type"] === "FAQPage" && s.mainEntity.length > 0),
      );
  }
  assert((await read("/llms.txt")).includes(site + "/features"));
  for (const path of [
    "/login",
    "/daftar",
    "/offline",
    "/pairing/logincredential",
  ]) {
    assert(
      (await read(path)).includes('name="robots" content="noindex'),
      path + " noindex",
    );
  }
  console.log(
    "PASS",
    urls.length,
    "public URLs, robots, sitemap, structured data, llms.txt and private page exclusions",
  );
} finally {
  server.kill();
  await stopped;
}
