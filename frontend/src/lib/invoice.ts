import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { AccountOrg, InvoiceItem } from "./types";
import { formatShortDate } from "./format";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const ink = rgb(0.063, 0.157, 0.298);
const muted = rgb(0.325, 0.412, 0.529);
const blue = rgb(0.133, 0.369, 0.937);

// Only the empty stationery is fetched. The invoice comes from the selected account.
export async function invoicePdf(org: AccountOrg, invoice: InvoiceItem): Promise<Blob> {
  const template = await fetch((process.env.NEXT_PUBLIC_BASE_PATH || "") + "/invoice-template.pdf");
  if (!template.ok) throw new Error("Invoice template unavailable");
  const pdf = await PDFDocument.load(await template.arrayBuffer());
  pdf.setTitle(`NimbusCloud | ${invoice.invoice_id} | Sample invoice`);
  const page = pdf.getPage(0);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  function draw(text: string, x: number, y: number, size = 11, font = regular, color = ink, right = false) {
    const left = right ? x - font.widthOfTextAtSize(text, size) : x;
    page.drawText(text, { x: left, y, font, size, color });
  }
  const total = invoice.amount_cents / 100;
  const paid = invoice.status === "paid";
  const status = paid ? "Paid" : invoice.status === "past_due" ? "Past due" : "Open";
  draw(invoice.invoice_id, 564, 653, 16, bold, blue, true);
  draw(org.name, 48, 554, 16, bold);
  draw(org.billing_email, 48, 532, 11, regular, muted);
  draw(formatShortDate(invoice.issued_at), 564, 580, 11, bold, ink, true);
  draw(formatShortDate(invoice.due_at), 564, 554, 11, bold, ink, true);
  draw(status, 564, 528, 11, bold, paid ? rgb(0, .43, .35) : blue, true);
  draw(invoice.period.split(" to ").map(formatShortDate).join(" - "), 48, 457, 13, bold);
  draw(org.plan_tier + " subscription", 62, 366, 12, bold);
  draw("Monthly platform access", 62, 348, 10, regular, muted);
  draw(money.format(invoice.base_amount_usd), 550, 366, 12, regular, ink, true);
  draw("API usage above quota", 62, 305, 12, bold);
  const requests = invoice.overage_requests;
  draw(requests ? `${requests.toLocaleString("en-US")} calls at ${money.format(invoice.overage_amount_usd * 1000 / requests)} per 1,000`
    : "Within the included allowance", 62, 287, 10, regular, muted);
  draw(money.format(invoice.overage_amount_usd), 550, 305, 12, regular, ink, true);
  const subtotal = invoice.base_amount_usd + invoice.overage_amount_usd;
  draw(money.format(subtotal), 550, 241, 11, regular, ink, true);
  draw(money.format(total - subtotal), 550, 218, 11, regular, ink, true);
  draw(money.format(total), 550, 195, 11, bold, ink, true);
  draw(money.format(paid ? 0 : total), 548, 131, 21, bold, blue, true);
  return new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" });
}
