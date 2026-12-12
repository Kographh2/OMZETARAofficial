import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getSessionUser } from "@/lib/auth";
import { loadTenantContext } from "@/lib/tenant";
import { rateLimit } from "@/lib/rate-limit";
import { loadReport, normalizeReportRange, type ReportData } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function money(value: number): string {
  return `Rp${value.toLocaleString("id-ID")}`;
}

function ascii(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .slice(0, 120);
}

function csvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? "");
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function buildCsv(report: ReportData): string {
  const lines: string[] = [];
  lines.push("OMZETARA - Laporan Penjualan");
  lines.push(`Periode,${report.from},${report.to}`);
  lines.push("");
  lines.push("Ringkasan,Nilai");
  lines.push(`Pesanan lunas,${report.totals.paidCount}`);
  lines.push(`Pendapatan kotor pelanggan,${report.totals.grossSalesIdr}`);
  lines.push(`Rata-rata pesanan,${report.totals.averageOrderIdr}`);
  lines.push(`Diskon,${report.totals.discountIdr}`);
  lines.push(`Pajak,${report.totals.taxIdr}`);
  lines.push(`Service charge,${report.totals.serviceChargeIdr}`);
  lines.push(`Biaya platform,${report.totals.platformFeeIdr}`);
  lines.push(`Pendapatan bersih toko,${report.totals.netRevenueIdr}`);
  lines.push(`Total dibayar pelanggan,${report.totals.grossSalesIdr}`);
  lines.push(`Belum dibayar,${report.totals.unpaidCount}`);
  lines.push(`Dibatalkan,${report.totals.cancelledCount}`);
  lines.push("");
  lines.push("Nomor,Sumber,Tipe,Status,Pelanggan,Subtotal,Diskon,Pajak,Service,Biaya platform,Total,Dibayar pada,Dibuat pada");
  for (const order of report.orders) {
    lines.push(
      [
        order.order_number,
        order.source,
        order.order_type,
        order.status,
        order.customer_name ?? "",
        order.subtotal_idr,
        order.discount_idr,
        order.tax_idr,
        order.service_charge_idr,
        order.platform_fee_idr,
        order.total_idr,
        order.paid_at ?? "",
        order.created_at,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  lines.push("");
  lines.push("Produk,Jumlah,Total");
  for (const product of report.byProduct) {
    lines.push([product.name, product.quantity, product.totalIdr].map(csvCell).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

async function buildXlsx(report: ReportData): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "OMZETARA";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("Ringkasan");
  summary.columns = [
    { header: "Metrik", key: "metric", width: 28 },
    { header: "Nilai", key: "value", width: 22 },
  ];
  summary.addRows([
    { metric: "Periode", value: `${report.from} s.d. ${report.to}` },
    { metric: "Pesanan lunas", value: report.totals.paidCount },
    { metric: "Pendapatan kotor pelanggan", value: report.totals.grossSalesIdr },
    { metric: "Rata-rata pesanan", value: report.totals.averageOrderIdr },
    { metric: "Diskon", value: report.totals.discountIdr },
    { metric: "Pajak", value: report.totals.taxIdr },
    { metric: "Service charge", value: report.totals.serviceChargeIdr },
    { metric: "Biaya platform", value: report.totals.platformFeeIdr },
    { metric: "Pendapatan bersih toko", value: report.totals.netRevenueIdr },
    { metric: "Total dibayar pelanggan", value: report.totals.grossSalesIdr },
    { metric: "Belum dibayar", value: report.totals.unpaidCount },
    { metric: "Dibatalkan", value: report.totals.cancelledCount },
  ]);

  const orders = workbook.addWorksheet("Pesanan");
  orders.columns = [
    { header: "Nomor", key: "order_number", width: 20 },
    { header: "Sumber", key: "source", width: 16 },
    { header: "Tipe", key: "order_type", width: 14 },
    { header: "Status", key: "status", width: 14 },
    { header: "Pelanggan", key: "customer_name", width: 24 },
    { header: "Subtotal", key: "subtotal_idr", width: 14 },
    { header: "Diskon", key: "discount_idr", width: 12 },
    { header: "Pajak", key: "tax_idr", width: 12 },
    { header: "Service", key: "service_charge_idr", width: 12 },
    { header: "Biaya platform", key: "platform_fee_idr", width: 14 },
    { header: "Total", key: "total_idr", width: 14 },
    { header: "Dibayar", key: "paid_at", width: 22 },
  ];
  orders.addRows(report.orders);
  for (const column of ["subtotal_idr", "discount_idr", "tax_idr", "service_charge_idr", "platform_fee_idr", "total_idr"]) {
    orders.getColumn(column).numFmt = '"Rp"#,##0';
  }

  const products = workbook.addWorksheet("Produk");
  products.columns = [
    { header: "Produk", key: "name", width: 34 },
    { header: "Terjual", key: "quantity", width: 12 },
    { header: "Total", key: "totalIdr", width: 16 },
  ];
  products.addRows(report.byProduct);
  products.getColumn("totalIdr").numFmt = '"Rp"#,##0';

  const daily = workbook.addWorksheet("Harian");
  daily.columns = [
    { header: "Tanggal", key: "date", width: 14 },
    { header: "Pesanan", key: "orderCount", width: 12 },
    { header: "Penjualan", key: "totalIdr", width: 16 },
  ];
  daily.addRows(report.daily);
  daily.getColumn("totalIdr").numFmt = '"Rp"#,##0';

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

async function buildPdf(report: ReportData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.078, 0.141, 0.227);
  const muted = rgb(0.35, 0.39, 0.45);
  const accent = rgb(0.788, 0.333, 0.114);
  let y = 800;

  page.drawRectangle({ x: 0, y: 818, width: 595.28, height: 24, color: ink });
  page.drawText("OMZETARA", { x: 40, y: 790, size: 22, font: bold, color: ink });
  page.drawText("Urusan jualan, beres.", { x: 40, y: 773, size: 9, font, color: muted });
  page.drawText("Laporan Penjualan", { x: 40, y: 745, size: 15, font: bold, color: ink });
  page.drawText(`${report.from} s.d. ${report.to}`, { x: 40, y: 728, size: 10, font, color: muted });
  page.drawLine({ start: { x: 40, y: 715 }, end: { x: 555, y: 715 }, thickness: 1, color: accent });
  y = 690;

  const metrics: [string, string][] = [
    ["Pesanan lunas", String(report.totals.paidCount)],
    ["Penjualan toko", money(report.totals.salesIdr)],
    ["Rata-rata pesanan", money(report.totals.averageOrderIdr)],
    ["Diskon", money(report.totals.discountIdr)],
    ["Pajak", money(report.totals.taxIdr)],
    ["Service charge", money(report.totals.serviceChargeIdr)],
    ["Biaya platform", money(report.totals.platformFeeIdr)],
    ["Total dibayar pelanggan", money(report.totals.salesIdr + report.totals.platformFeeIdr)],
    ["Belum dibayar", String(report.totals.unpaidCount)],
    ["Dibatalkan", String(report.totals.cancelledCount)],
  ];
  for (const [label, value] of metrics) {
    page.drawText(ascii(label), { x: 40, y, size: 10, font, color: muted });
    page.drawText(ascii(value), { x: 400, y, size: 10, font: bold, color: ink });
    y -= 18;
  }

  y -= 12;
  page.drawText("Produk teratas", { x: 40, y, size: 12, font: bold, color: ink });
  y -= 18;
  page.drawText("Produk", { x: 40, y, size: 9, font: bold, color: muted });
  page.drawText("Qty", { x: 400, y, size: 9, font: bold, color: muted });
  page.drawText("Total", { x: 470, y, size: 9, font: bold, color: muted });
  y -= 14;
  for (const product of report.byProduct.slice(0, 12)) {
    page.drawText(ascii(product.name), { x: 40, y, size: 9, font, color: ink });
    page.drawText(String(product.quantity), { x: 400, y, size: 9, font, color: ink });
    page.drawText(money(product.totalIdr), { x: 470, y, size: 9, font, color: ink });
    y -= 16;
  }

  page.drawText("Dihasilkan dari data pesanan berstatus lunas. Bukan bukti rekonsiliasi bank.", {
    x: 40,
    y: 45,
    size: 7.5,
    font,
    color: muted,
  });
  return pdf.save();
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  const context = await loadTenantContext(user.id);
  if (!context) return NextResponse.json({ error: "Tenant tidak ditemukan." }, { status: 403 });
  if (!context.isAdmin) return NextResponse.json({ error: "Hanya admin toko." }, { status: 403 });
  if (["suspended", "blocked", "unavailable"].includes(context.access.state)) {
    return NextResponse.json({ error: context.access.message }, { status: 403 });
  }
  const limited = rateLimit(`report-export:${context.tenant.id}:${user.id}`, 10, 60_000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Terlalu banyak ekspor. Coba lagi sebentar." }, { status: 429 });
  }

  const url = new URL(request.url);
  const range = normalizeReportRange(url.searchParams.get("from"), url.searchParams.get("to"));
  if (range.error) return NextResponse.json({ error: range.error }, { status: 400 });
  const format = (url.searchParams.get("format") || "csv").toLowerCase();
  if (!["csv", "xlsx", "pdf"].includes(format)) {
    return NextResponse.json({ error: "Format tidak didukung." }, { status: 400 });
  }

  try {
    const report = await loadReport(context.tenant.id, range.from, range.to);
    const filename = `omzetara-${context.tenant.slug}-${range.from}-${range.to}.${format}`;
    let body: BodyInit;
    let contentType: string;
    if (format === "csv") {
      body = buildCsv(report);
      contentType = "text/csv; charset=utf-8";
    } else if (format === "xlsx") {
      body = toArrayBuffer(await buildXlsx(report));
      contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    } else {
      body = toArrayBuffer(await buildPdf(report));
      contentType = "application/pdf";
    }
    return new NextResponse(body, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[reports] export gagal:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Laporan gagal dibuat." }, { status: 500 });
  }
}
