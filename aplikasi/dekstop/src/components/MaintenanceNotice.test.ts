import { afterEach, expect, it, vi } from "vitest";
import { fetchNotice, parseNotice } from "./MaintenanceNotice";

const active = { web: false, app: true, exempt: false, revision: "r1", status: "working", message: "Pembaruan" };

afterEach(() => { vi.unstubAllGlobals(); });

it.each(["scheduled", "working", "checking"])("menampilkan status %s", status => {
  expect(parseNotice({ ...active, status })).toEqual({ status, revision: "r1", message: "Pembaruan" });
});

it.each([{ app: false, web: true }, { exempt: true }, { exempt: undefined }, { status: "other" }, { revision: "" }])(
  "mengabaikan pemberitahuan %o", change => {
    expect(parseNotice({ ...active, ...change })).toBeNull();
  },
);

it.each([undefined, "test-token"])("meminta status tanpa kuki (%s)", async token => {
  const request = vi.fn().mockResolvedValue(Response.json(active));
  vi.stubGlobal("fetch", request);
  await fetchNotice(token, new AbortController().signal);
  expect(request).toHaveBeenCalledWith("https://www.omzetara.biz.id/api/maintenance",
    expect.objectContaining({ credentials: "omit", headers: token ? { Authorization: "Bearer test-token" } : undefined }));
});
