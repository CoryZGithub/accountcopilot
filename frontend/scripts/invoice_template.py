"""Regenerate the blank invoice stationery with Python and reportlab.

All customer-specific details are added in the browser by src/lib/invoice.ts.
"""

from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas

target = Path(__file__).resolve().parents[1] / "public" / "invoice-template.pdf"
pdf = Canvas(str(target), pagesize=(612, 792), invariant=True)
pdf.setTitle("NimbusCloud | Sample invoice")
pdf.setAuthor("NimbusCloud")
ink, muted, blue = "#10284c", "#536987", "#225eef"


def label(x, y, value, size=9, color=muted, bold=True, right=False):
    pdf.setFillColor(HexColor(color))
    pdf.setFont("Helvetica-Bold" if bold else "Helvetica", size)
    (pdf.drawRightString if right else pdf.drawString)(x, y, value)


def box(x, y, w, h, fill, radius=0):
    pdf.setFillColor(HexColor(fill))
    pdf.roundRect(x, y, w, h, radius, fill=1, stroke=0)


box(0, 785, 612, 7, blue)
box(48, 717, 39, 14, blue, 7)
pdf.circle(67, 731, 12, stroke=0, fill=1)
pdf.setFillColorRGB(1, 1, 1)
star = pdf.beginPath()
star.moveTo(67, 737)
for point in [(69, 731), (75, 729), (69, 727), (67, 721), (65, 727), (59, 729), (65, 731)]:
    star.lineTo(*point)
star.close()
pdf.drawPath(star, stroke=0, fill=1)
label(97, 721, "NimbusCloud", 20, ink)
box(451, 715, 113, 24, "#e9f1ff", 12)
label(466, 723, "SAMPLE INVOICE", 10, blue)
label(48, 650, "Invoice", 32, ink)
box(48, 611, 516, 1, "#dce5f3")
label(48, 582, "BILL TO")
label(338, 580, "Issued", 10, muted, False)
label(338, 554, "Due", 10, muted, False)
label(338, 528, "Status", 10, muted, False)
label(48, 479, "BILLING PERIOD")
box(48, 391, 516, 34, ink, 6)
label(62, 404, "DESCRIPTION", 9, "#ffffff")
label(550, 404, "AMOUNT  /  USD", 9, "#ffffff", right=True)
for y in (331, 269):
    box(48, y, 516, 1, "#dce5f3")
label(322, 241, "Subtotal", 11, muted, False)
label(322, 218, "Tax", 11, muted, False)
label(322, 195, "Invoice total", 11, ink)
box(48, 111, 516, 57, "#edf4ff", 8)
label(64, 133, "Balance due", 15, ink)
box(48, 86, 516, 1, "#dce5f3")
label(48, 64, "AccountCopilot demo", 10, ink)
label(48, 47, "This sample uses fictional billing data. No payment is required.", 10, muted, False)
label(564, 47, "1 / 1", 10, muted, False, True)
pdf.save()
