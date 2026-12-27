import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueueBoard, type Board } from "@/components/queue-live";

const board: Board = {
  store: "Luujaaa",
  tickets: [],
  slug: null,
  promo: "Gratis es teh",
};
const ticket = (number: string, called: string | null = null) => ({
  id: number,
  number,
  called,
  status: "ready",
  order: number,
});
describe("Layar antrean pelanggan", () => {
  it("menampilkan sapaan tanpa kontrol kasir, header, atau QR platform", () => {
    const html = renderToStaticMarkup(<QueueBoard board={board} />);
    expect(html).toContain("Selamat datang");
    expect(renderToStaticMarkup(<QueueBoard board={{...board,promo:""}}/>)).toContain('aria-label="OMZETARA"');
    expect(html).toContain("Gratis es teh");
    expect(html).not.toMatch(
      /<button|<header|<footer|Putuskan layar|<img/,
    );
  });
  it("memprioritaskan panggilan terakhir dan memisahkan antrean kasir dan online", () => {
    const html = renderToStaticMarkup(
      <QueueBoard
        board={{
          ...board,
          tickets: [
            ticket("O11", "2026-12-27T09:00:00Z"),
            ticket("K21"),
            ticket("K20", "2026-12-27T09:00:02Z"),
            ticket("O12"),
          ],
        }}
      />,
    );
    expect(html).toMatch(/qb-number[^>]*>K20</);
    expect(html).toMatch(/Sebelumnya.*O11/);
    expect(html).toMatch(/Di kasir.*K21.*Online.*O12/);
    expect(html.match(/K20/g)).toHaveLength(1);
  });
});
