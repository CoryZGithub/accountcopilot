"""Build the blank invoice. Customer data is added in the browser by src/lib/invoice.ts."""

from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas

target = Path(__file__).resolve().parents[1] / "public" / "invoice-template.pdf"
pdf = Canvas(str(target), pagesize=(612, 792), invariant=True)
pdf.setTitle("NimbusCloud | Sample invoice")
pdf.setAuthor("NimbusCloud")
ink, muted, blue, white = "#10284c", "#506480", "#205ad7", "#ffffff"
line = "#dce5f3"


def label(x, y, value, size=9, color=muted, bold=True, right=False):
    pdf.setFillColor(HexColor(color))
    pdf.setFont("Helvetica-Bold" if bold else "Helvetica", size)
    (pdf.drawRightString if right else pdf.drawString)(x, y, value)


def box(x, y, w, h, fill, radius=0):
    pdf.setFillColor(HexColor(fill))
    pdf.roundRect(x, y, w, h, radius, fill=1, stroke=0)


def polygon(points, color):
    path = pdf.beginPath()
    path.moveTo(*points[0])
    for point in points[1:]:
        path.lineTo(*point)
    path.close()
    pdf.setFillColor(HexColor(color))
    pdf.drawPath(path, stroke=0, fill=1)


def sparkle(x, y, r, color=white):
    a = r / 4
    polygon([(x, y+r), (x+a, y+a), (x+r, y), (x+a, y-a),
             (x, y-r), (x-a, y-a), (x-r, y), (x-a, y+a)], color)


# A paper plane over three layers of clouds. Keep all artwork vector for printing.
pdf.saveState()
clip = pdf.beginPath()
clip.rect(0, 630, 612, 162)
pdf.clipPath(clip, stroke=0)
pdf.linearGradient(0, 660, 612, 792, [HexColor("#1234a1"), HexColor("#2165ef"), HexColor("#43baff")])
for color, clouds in [
    ("#73bdff", [(364, 623, 43), (427, 619, 72), (498, 630, 56), (593, 628, 100)]),
    ("#c0e6ff", [(320, 618, 28), (377, 609, 62), (457, 608, 78), (531, 624, 51), (611, 618, 90)]),
    (white, [(285, 600, 36), (327, 589, 55), (389, 599, 64), (457, 603, 47),
             (505, 595, 68), (591, 600, 86)]),
]:
    pdf.setFillColor(HexColor(color))
    for x, y, r in clouds:
        pdf.circle(x, y, r, stroke=0, fill=1)
for star in [(246, 738, 4), (414, 756, 6), (325, 685, 4), (560, 745, 5), (379, 721, 2)]:
    sparkle(*star)
trail = pdf.beginPath()
trail.moveTo(199, 657)
trail.curveTo(283, 658, 372, 763, 328, 755)
trail.curveTo(289, 747, 354, 666, 463, 720)
pdf.setDash(3, 5)
pdf.setLineCap(1)
pdf.setStrokeColor(HexColor("#c3ecff"))
pdf.setLineWidth(1.5)
pdf.drawPath(trail)
polygon([(445, 737), (535, 766), (484, 704), (475, 725)], white)
polygon([(475, 725), (535, 766), (479, 717), (474, 703)], "#86c1ff")
polygon([(474, 703), (479, 717), (484, 704)], "#1647b4")
pdf.restoreState()

box(44, 742, 34, 14, white, 7)
pdf.circle(61, 756, 10.5, stroke=0, fill=1)
sparkle(61, 753, 8, blue)
label(87, 745, "NimbusCloud", 17, white)
label(44, 693, "Invoice", 36, white)

label(44, 596, "BILL TO", color=blue)
for y, title in [(596, "Issue date"), (574, "Due date"), (552, "Billing period")]:
    label(296, y, title, 10.5, muted, False)

box(44, 481, 524, 36, ink, 7)
label(58, 495, "SERVICE", color=white)
for x, text in [(310, "QUANTITY"), (432, "RATE"), (554, "AMOUNT (USD)")]:
    label(x, 495, text, color=white, right=True)
for y in [418, 355]:
    box(44, y, 524, 1, line)

box(44, 223, 231, 104, "#f2f7ff", 10)
label(60, 304, "PLAN ALLOWANCE", color=blue)
label(60, 275, "Seats", 11, muted, False)
box(60, 263, 199, 1, line)
label(60, 241, "API calls / month", 11, muted, False)
for y, title in [(315, "Subtotal"), (291, "Tax"), (236, "Amount paid")]:
    label(310, y, title, 11, muted, False)
box(310, 277, 244, 1, line)
label(310, 258, "Invoice total", 12, ink)

box(44, 112, 524, 80, "#edf4ff", 12)
label(548, 163, "BALANCE DUE (USD)", right=True)
box(44, 83, 524, 1, line)
label(44, 59, "AccountCopilot  /  Sample invoice", 10, ink)
label(44, 41, "Fictional billing data for demonstration only. No payment is required.", 10, muted, False)
label(568, 41, "1 / 1", 10, muted, False, True)
pdf.save()
