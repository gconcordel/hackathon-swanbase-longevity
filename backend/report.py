"""Doctor-facing PDF report of the follow-up, drawn with reportlab."""
from io import BytesIO

from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

pdfmetrics.registerFont(TTFont("Arial", "/System/Library/Fonts/Supplemental/Arial.ttf"))
pdfmetrics.registerFont(TTFont("Arial-Bold", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"))

INK, MUTED, LINE = HexColor("#1f1b16"), HexColor("#7a7166"), HexColor("#e6ddd0")
GREEN, CORAL, AMBER = HexColor("#4a8a73"), HexColor("#d9623b"), HexColor("#d39a2e")
STATUS = {"signal": CORAL, "watch": AMBER, "stable": GREEN}
TEXT = {
    "fr": dict(
        status={"signal": "Signal", "watch": "À surveiller", "stable": "Stable"},
        title="Compte rendu aiön - {name} Martin", kind="Compte rendu de suivi vocal", date="12 décembre · appel n°24",
        to="À L'ATTENTION DU DR LEFÈVRE, MÉDECIN TRAITANT", person="{name} Martin, 78 ans",
        context="Veuf, vit seul à Lyon · Hypertension traitée, diabète de type 2 · Amlodipine 5 mg, metformine 1 g · MMSE 28/30 (mars 2025)",
        summary="SYNTHÈSE", indicators="Indicateurs vocaux",
        indicators_hint="23 appels, 2 par semaine · zone verte = sa référence des 12 premières semaines",
        heads=["Indicateur", "Référence", "Aujourd'hui", "12 semaines", "Statut"], since=" · sem. {w}",
        suggestion="Suggestion",
        suggestion_text="Proposer une évaluation cognitive (consultation mémoire). Ce document n'est pas un diagnostic : il signale une évolution par rapport aux habitudes de la personne, mesurée sur sa voix au fil des appels.",
        footer="aiön · suivi vocal bihebdomadaire · données de démonstration",
    ),
    "en": dict(
        status={"signal": "Signal", "watch": "Watch", "stable": "Stable"},
        title="aiön report - {name} Martin", kind="Voice follow-up report", date="12 December · call no. 24",
        to="FOR THE ATTENTION OF DR LEFÈVRE, GP", person="{name} Martin, 78",
        context="Widowed, lives alone in Lyon · Treated hypertension, type 2 diabetes · Amlodipine 5 mg, metformin 1 g · MMSE 28/30 (March 2025)",
        summary="SUMMARY", indicators="Voice indicators",
        indicators_hint="23 calls, 2 a week · green zone = his baseline over the first 12 weeks",
        heads=["Indicator", "Baseline", "Today", "12 weeks", "Status"], since=" · wk {w}",
        suggestion="Suggestion",
        suggestion_text="Consider a cognitive assessment (memory clinic). This document is not a diagnosis: it flags a change compared with the person's own habits, measured on their voice across calls.",
        footer="aiön · twice-weekly voice follow-up · demo data",
    ),
}
W, H = A4
M = 20 * mm


def wrap(text: str, font: str, size: float, width: float) -> list[str]:
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if pdfmetrics.stringWidth(trial, font, size) > width:
            lines.append(line)
            line = word
        else:
            line = trial
    return lines + [line] if line else lines


def paragraph(c: Canvas, text: str, y: float, size=10.5, color=INK, font="Arial") -> float:
    c.setFont(font, size)
    c.setFillColor(color)
    for line in wrap(text, font, size, W - 2 * M):
        c.drawString(M, y, line)
        y -= size * 1.5
    return y


def sparkline(c: Canvas, values: list[float], x: float, y: float, w: float, h: float, color):
    base = values[:12]
    lo, hi = min(values), max(values)
    span = (hi - lo) or 1
    px = lambda i: x + i / (len(values) - 1) * w
    py = lambda v: y + (v - lo) / span * h
    c.setFillColor(HexColor("#e4eee9"))
    c.rect(x, py(min(base)), w, py(max(base)) - py(min(base)), stroke=0, fill=1)
    c.setStrokeColor(color)
    c.setLineWidth(1.1)
    path = c.beginPath()
    path.moveTo(px(0), py(values[0]))
    for i, v in enumerate(values[1:], 1):
        path.lineTo(px(i), py(v))
    c.drawPath(path, stroke=1, fill=0)
    c.setFillColor(color)
    c.circle(px(len(values) - 1), py(values[-1]), 1.6, stroke=0, fill=1)


def build(name: str, summary: str, metrics: list[dict], lang: str = "fr") -> bytes:
    t = TEXT[lang]
    buf = BytesIO()
    c = Canvas(buf, pagesize=A4)
    c.setTitle(t["title"].format(name=name))

    c.setFillColor(GREEN)
    c.rect(0, H - 9 * mm, W, 9 * mm, stroke=0, fill=1)
    y = H - 24 * mm
    c.setFont("Arial", 22)
    c.setFillColor(INK)
    c.drawString(M, y, "aiön")
    c.setFont("Arial", 10)
    c.setFillColor(MUTED)
    c.drawRightString(W - M, y + 6, t["kind"])
    c.drawRightString(W - M, y - 6, t["date"])

    y -= 18 * mm
    c.setFillColor(MUTED)
    c.setFont("Arial", 9.5)
    c.drawString(M, y, t["to"])
    y -= 9 * mm
    c.setFont("Arial", 18)
    c.setFillColor(INK)
    c.drawString(M, y, t["person"].format(name=name))
    y -= 6 * mm
    y = paragraph(c, t["context"], y, 9.5, MUTED)

    y -= 6 * mm
    box_lines = wrap(summary, "Arial", 10.5, W - 2 * M - 12 * mm)
    box_h = len(box_lines) * 15.75 + 14 * mm
    c.setFillColor(HexColor("#fdf4ef"))
    c.setStrokeColor(HexColor("#f1cdbf"))
    c.roundRect(M, y - box_h, W - 2 * M, box_h, 8, stroke=1, fill=1)
    c.setFillColor(CORAL)
    c.setFont("Arial-Bold", 9)
    c.drawString(M + 6 * mm, y - 7 * mm, t["summary"])
    c.setFont("Arial", 10.5)
    c.setFillColor(INK)
    ty = y - 13 * mm
    for line in box_lines:
        c.drawString(M + 6 * mm, ty, line)
        ty -= 15.75
    y -= box_h + 10 * mm

    c.setFont("Arial-Bold", 11)
    c.setFillColor(INK)
    c.drawString(M, y, t["indicators"])
    c.setFont("Arial", 9)
    c.setFillColor(MUTED)
    c.drawString(M + 38 * mm, y, t["indicators_hint"])
    y -= 8 * mm
    cols = [M, M + 52 * mm, M + 78 * mm, M + 100 * mm, M + 136 * mm]
    for x, head in zip(cols, t["heads"]):
        c.drawString(x, y, head)
    y -= 3 * mm
    c.setStrokeColor(LINE)
    c.line(M, y, W - M, y)
    for m in metrics:
        y -= 9 * mm
        color, label = STATUS[m["status"]], t["status"][m["status"]]
        c.setFont("Arial", 10)
        c.setFillColor(INK)
        c.drawString(cols[0], y, m["label"])
        c.setFillColor(MUTED)
        c.drawString(cols[1], y, m["ref"])
        c.setFillColor(color if m["status"] != "stable" else INK)
        c.setFont("Arial-Bold", 10)
        c.drawString(cols[2], y, m["display"].replace("−", "-"))
        sparkline(c, m["history"], cols[3], y - 1.5 * mm, 28 * mm, 6 * mm, color)
        c.setFillColor(color)
        c.roundRect(cols[4], y - 2 * mm, 34 * mm, 6 * mm, 3 * mm, stroke=0, fill=1)
        c.setFillColor(white)
        c.setFont("Arial", 8)
        c.drawCentredString(cols[4] + 17 * mm, y - 0.2 * mm, label + (t["since"].format(w=m["since"]) if m.get("since") else ""))
        c.setStrokeColor(LINE)
        c.line(M, y - 4 * mm, W - M, y - 4 * mm)

    y -= 16 * mm
    c.setFont("Arial-Bold", 11)
    c.setFillColor(INK)
    c.drawString(M, y, t["suggestion"])
    y = paragraph(c, t["suggestion_text"], y - 6 * mm)

    c.setFont("Arial", 8)
    c.setFillColor(MUTED)
    c.drawString(M, 12 * mm, t["footer"])
    c.showPage()
    c.save()
    return buf.getvalue()
