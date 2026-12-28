from pathlib import Path
import re

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "TechHRM_Chapters_4_5_Draft.md"
OUTPUT = ROOT / "TechHRM_Chapters_4_5_Draft.docx"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell_margins(cell, top=90, start=90, bottom=90, end=90):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for margin, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{margin}"))
        if node is None:
            node = OxmlElement(f"w:{margin}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def add_runs(paragraph, text, bold=False, italic=False):
    # Minimal Markdown support for bold text within body paragraphs.
    pattern = re.compile(r"(\*\*.*?\*\*)")
    parts = pattern.split(text)
    for part in parts:
        if not part:
            continue
        run = paragraph.add_run(part[2:-2] if part.startswith("**") and part.endswith("**") else part)
        run.bold = bold or (part.startswith("**") and part.endswith("**"))
        run.italic = italic


def add_table(doc, raw_rows):
    rows = []
    for raw in raw_rows:
        cells = [c.strip() for c in raw.strip().strip("|").split("|")]
        if all(re.fullmatch(r":?-{3,}:?", c.replace(" ", "")) for c in cells):
            continue
        rows.append(cells)
    if not rows:
        return
    col_count = max(len(r) for r in rows)
    table = doc.add_table(rows=0, cols=col_count)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    for row_index, source_row in enumerate(rows):
        cells = table.add_row().cells
        for col_index, cell in enumerate(cells):
            text = source_row[col_index] if col_index < len(source_row) else ""
            cell.text = ""
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            set_cell_margins(cell)
            para = cell.paragraphs[0]
            para.paragraph_format.space_after = Pt(0)
            para.paragraph_format.space_before = Pt(0)
            para.alignment = WD_ALIGN_PARAGRAPH.CENTER if col_index in {0, len(cells) - 1} else WD_ALIGN_PARAGRAPH.LEFT
            run = para.add_run(text)
            run.font.name = "Times New Roman"
            run.font.size = Pt(8.5)
            if row_index == 0:
                set_cell_shading(cell, "1F4E78")
                run.font.color.rgb = RGBColor(255, 255, 255)
                run.bold = True
            elif row_index % 2 == 0:
                set_cell_shading(cell, "EAF2F8")
    set_repeat_table_header(table.rows[0])
    doc.add_paragraph().paragraph_format.space_after = Pt(3)


def configure(doc):
    section = doc.sections[0]
    section.top_margin = Inches(0.85)
    section.bottom_margin = Inches(0.85)
    section.left_margin = Inches(0.9)
    section.right_margin = Inches(0.9)
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    normal.paragraph_format.line_spacing = 2
    normal.paragraph_format.space_after = Pt(0)
    for name, size in (("Title", 14), ("Heading 1", 14), ("Heading 2", 12), ("Heading 3", 12)):
        style = styles[name]
        style.font.name = "Times New Roman"
        style.font.size = Pt(size)
        style.font.color.rgb = RGBColor(0, 0, 0)
        style.font.bold = True
        style.paragraph_format.space_before = Pt(12)
        style.paragraph_format.space_after = Pt(6)
    styles["Heading 1"].paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER


def build():
    doc = Document()
    configure(doc)
    title = doc.add_paragraph(style="Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.add_run("TECHHRM DRAFT CHAPTERS 4 AND 5").bold = True
    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.add_run("System Implementation Results and Discussion\nSummary Conclusions and Recommendations").italic = True
    doc.add_page_break()

    lines = SOURCE.read_text(encoding="utf-8").splitlines()
    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        if not line:
            i += 1
            continue
        if line.startswith("|"):
            raw_rows = []
            while i < len(lines) and lines[i].startswith("|"):
                raw_rows.append(lines[i])
                i += 1
            add_table(doc, raw_rows)
            continue
        if line.startswith("# "):
            heading = line[2:].strip()
            if heading in {"CHAPTER V", "APPENDIX A"}:
                doc.add_page_break()
            p = doc.add_paragraph(style="Heading 1")
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.add_run(heading).bold = True
        elif line.startswith("## "):
            heading = line[3:].strip()
            p = doc.add_paragraph(style="Heading 2")
            p.add_run(heading).bold = True
        elif line.startswith("### "):
            heading = line[4:].strip()
            p = doc.add_paragraph(style="Heading 3")
            p.add_run(heading).bold = True
        elif line.startswith("- "):
            p = doc.add_paragraph(style="List Bullet")
            p.paragraph_format.line_spacing = 1.5
            add_runs(p, line[2:])
        elif re.match(r"\d+\. ", line):
            p = doc.add_paragraph(style="List Number")
            p.paragraph_format.line_spacing = 1.5
            add_runs(p, re.sub(r"^\d+\. ", "", line))
        elif line.startswith("*[") and line.endswith("]*"):
            p = doc.add_paragraph()
            p.paragraph_format.line_spacing = 1.5
            add_runs(p, line[1:-1], italic=True)
        else:
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.first_line_indent = Inches(0.3)
            add_runs(p, line)
        i += 1

    doc.save(OUTPUT)
    print(OUTPUT)


if __name__ == "__main__":
    build()
