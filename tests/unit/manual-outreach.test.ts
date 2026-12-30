import { expect, it } from "vitest";
import { composeUrl, manualLetter } from "@/lib/outreach/manual";
it("menyiapkan satu penerima dan mempertahankan tautan berhenti", () => {
  const draft = manualLetter(
    {
      business: "Kopi & Roti",
      email: "demo+1@example.test",
      optout: "3d263bc5-56ff-4a9d-9a12-86fbc830a9e0",
    },
    { months: 3, phone: "6281111111111", root: "example.test" },
    "https://pos.example.test",
  )!;
  const url = new URL(
    composeUrl({ ...draft, subject: "Kopi & Roti\nBcc: test" }),
  );
  expect(decodeURIComponent(url.pathname)).toBe("demo+1@example.test");
  expect(url.searchParams.get("subject")).not.toMatch(/[\n\r]/);
  expect(url.searchParams.get("body")).toContain("gratis selama 3 bulan");
  expect(url.searchParams.get("body")).toContain(
    "https://pos.example.test/api/outreach/stop/",
  );
  expect(url.searchParams.has("bcc")).toBe(false);
});
