# builds a minimal one-column A4 CV with reportlab (no browser, no HTML)
# note: the built-in Helvetica covers Latin scripts (English, Spanish...). for Cyrillic etc.
# register a TTF font (e.g. DejaVuSans) with pdfmetrics and use it in the styles below
from io import BytesIO
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

INK = colors.HexColor("#1f2326")
MUTED = colors.HexColor("#6b7075")
ACCENT = colors.HexColor("#5d7a91")
RULE = colors.HexColor("#d9dcdf")

S = {
    "name": ParagraphStyle("name", fontName="Helvetica-Bold", fontSize=22, leading=26, textColor=INK),
    "headline": ParagraphStyle("headline", fontName="Helvetica", fontSize=12, leading=16, textColor=ACCENT),
    "contact": ParagraphStyle("contact", fontName="Helvetica", fontSize=9, leading=13, textColor=MUTED),
    "section": ParagraphStyle("section", fontName="Helvetica-Bold", fontSize=10, leading=14, textColor=ACCENT, spaceBefore=12),
    "body": ParagraphStyle("body", fontName="Helvetica", fontSize=10, leading=14.5, textColor=INK),
    "title": ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=10.5, leading=14, textColor=INK),
    "sub": ParagraphStyle("sub", fontName="Helvetica", fontSize=9.5, leading=13, textColor=MUTED),
    "date": ParagraphStyle("date", fontName="Helvetica", fontSize=9, leading=14, textColor=MUTED, alignment=2),
}


def text(value):
    # user input -> safe paragraph markup, keep line breaks
    return escape(value or "").replace("\n", "<br/>")


def section(title):
    return [
        Paragraph(title.upper(), S["section"]),
        HRFlowable(width="100%", thickness=0.6, color=RULE, spaceBefore=2, spaceAfter=6),
    ]


def dates(item):
    return " – ".join(p for p in (item.get("start"), item.get("end")) if p)


def entry(title, sub, when, body=""):
    # title + date on one line, subtitle and text below
    head = Table(
        [[Paragraph(text(title), S["title"]), Paragraph(text(when), S["date"])]],
        colWidths=["75%", "25%"],
    )
    head.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    parts = [head]
    if sub:
        parts.append(Paragraph(text(sub), S["sub"]))
    if body:
        parts += [Spacer(1, 2), Paragraph(text(body), S["body"])]
    parts.append(Spacer(1, 8))
    return KeepTogether(parts)


def build_pdf(resume, labels):
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4, title=f"{resume.name} – CV", author=resume.name,
        leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=18 * mm,
    )

    story = [Paragraph(text(resume.name), S["name"])]
    if resume.headline:
        story.append(Paragraph(text(resume.headline), S["headline"]))
    contact = [c for c in (resume.email, resume.phone, resume.location, resume.website) if c]
    if contact:
        story += [Spacer(1, 4), Paragraph("  ·  ".join(text(c) for c in contact), S["contact"])]

    if resume.summary:
        story += section(labels["summary"]) + [Paragraph(text(resume.summary), S["body"])]

    if resume.experience:
        story += section(labels["experience"])
        story += [entry(e.get("role"), e.get("company"), dates(e), e.get("text")) for e in resume.experience]

    if resume.education:
        story += section(labels["education"])
        story += [entry(e.get("degree") or e.get("school"), e.get("school") if e.get("degree") else "", dates(e)) for e in resume.education]

    if resume.skills:
        story += section(labels["skills"]) + [Paragraph("  ·  ".join(text(s) for s in resume.skills), S["body"])]

    doc.build(story)
    return buf.getvalue()
