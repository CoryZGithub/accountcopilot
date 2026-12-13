import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { AccountOrg, InvoiceItem } from "./types";
import { formatShortDate } from "./format";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usd = (cents: number) => money.format(cents / 100);
const ink = rgb(0.063, 0.157, 0.298);
const muted = rgb(0.314, 0.392, 0.502);
const blue = rgb(0.125, 0.353, 0.843);

// Share only the blank stationery. Each invoice gets its own document and blob.
let stationery: Promise<ArrayBuffer> | undefined;
async function loadTemplate() {
  stationery ??= fetch((process.env.NEXT_PUBLIC_BASE_PATH || "") + "/invoice-template.pdf")
    .then(response => {
      if (!response.ok) throw new Error("Invoice template unavailable");
      return response.arrayBuffer();
    });
  try {
    return await PDFDocument.load(await stationery);
  } catch (error) {
    // A static host may return an HTML error page with a successful HTTP status.
    stationery = undefined;
    throw error;
  }
}

export async function invoicePdf(org: AccountOrg, invoice: InvoiceItem, apiLimit: number): Promise<Blob> {
  const pdf = await loadTemplate();
  pdf.setTitle(`NimbusCloud | ${invoice.invoice_id} | Sample invoice`);
  pdf.setSubject(`${org.name} | ${invoice.period}`);
  const page = pdf.getPage(0);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  function draw(text: string, x: number, y: number, size = 11, font = regular, color = ink, right = false) {
    const left = right ? x - font.widthOfTextAtSize(text, size) : x;
    page.drawText(text, { x: left, y, font, size, color });
  }

  draw(invoice.invoice_id, 46, 663, 15, bold, rgb(1, 1, 1));
  draw(org.name, 44, 571, 16, bold);
  draw(org.billing_email, 44, 552, 11, regular, muted);
  draw(formatShortDate(invoice.issued_at), 568, 596, 11, bold, ink, true);
  const due = formatShortDate(invoice.due_at);
  draw(due, 568, 574, 11, bold, ink, true);
  draw(invoice.period.split(" to ").map(formatShortDate).join(" - "), 568, 552, 11, bold, ink, true);

  const base = Math.round(invoice.base_amount_usd * 100);
  const overage = Math.round(invoice.overage_amount_usd * 100);
  const calls = invoice.overage_requests;
  const total = invoice.amount_cents;
  const paid = invoice.status === "paid";
  const overdue = invoice.status === "past_due";

  draw(org.plan_tier + " subscription", 58, 453, 12, bold);
  draw("Data processing and storage", 58, 436, 10, regular, muted);
  draw("1 month", 310, 453, 11, regular, ink, true);
  draw(usd(base), 432, 453, 11, regular, ink, true);
  draw(usd(base), 554, 453, 12, bold, ink, true);

  draw("Data API overage", 58, 390, 12, bold);
  draw(calls ? "Calls above the plan allowance" : "Within the plan allowance", 58, 373, 10, regular, muted);
  draw(calls.toLocaleString("en-US") + " calls", 310, 390, 11, regular, ink, true);
  draw(calls ? usd(overage * 1000 / calls) + " / 1,000 calls" : "-", 432, 390, 11, regular, ink, true);
  draw(usd(overage), 554, 390, 12, bold, ink, true);

  draw(org.seat_limit.toLocaleString("en-US"), 259, 275, 11, bold, ink, true);
  draw(apiLimit.toLocaleString("en-US"), 259, 241, 11, bold, ink, true);
  draw(usd(base + overage), 554, 315, 11, regular, ink, true);
  draw(usd(total - base - overage), 554, 291, 11, regular, ink, true);
  draw(usd(total), 554, 258, 12, bold, ink, true);
  draw(usd(paid ? total : 0), 554, 236, 11, regular, ink, true);

  const accent = paid ? rgb(0, .42, .34) : overdue ? rgb(.73, .18, .11) : blue;
  page.drawCircle({ x: 69, y: 160, size: 5, color: accent });
  draw(paid ? "Paid" : overdue ? "Past due" : "Open", 82, 155, 15, bold, accent);
  draw(paid ? "Paid in full" : (overdue ? "Payment was due " : "Payment due ") + due, 64, 135, 11, regular, muted);
  draw(usd(paid ? 0 : total), 548, 132, 25, bold, ink, true);
  return new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" });
}
