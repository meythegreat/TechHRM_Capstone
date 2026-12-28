from pathlib import Path
import shutil

from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

SOURCE = Path('/Users/miggywitdahoodi/Desktop/TechHRM Files/TechHRM - WoSPIS Sep 2026 Revision.docx')
OUTPUT = Path('/Applications/XAMPP/xamppfiles/htdocs/TechHRM_Capstone/manuscript/WoSPIS_Revision_Comparison_Table_Updated.docx')


def shade(cell, fill):
    props = cell._tc.get_or_add_tcPr()
    node = OxmlElement('w:shd')
    node.set(qn('w:fill'), fill)
    props.append(node)


def set_width(cell, inches):
    props = cell._tc.get_or_add_tcPr()
    node = props.find(qn('w:tcW'))
    if node is None:
        node = OxmlElement('w:tcW')
        props.append(node)
    node.set(qn('w:w'), str(int(inches * 1440)))
    node.set(qn('w:type'), 'dxa')


def format_cell(cell, text, header=False):
    cell.text = ''
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    paragraph = cell.paragraphs[0]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(0)
    run = paragraph.add_run(text)
    run.font.name = 'Times New Roman'
    run.font.size = Pt(8.5)
    run.bold = header
    if header:
        run.font.color.rgb = RGBColor(255, 255, 255)
        shade(cell, '1F4E78')
    elif text == '✓':
        run.font.size = Pt(11)


def insert_after(anchor, element):
    anchor.addnext(element)


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(SOURCE, OUTPUT)
    document = Document(OUTPUT)
    comparison = document.tables[1]

    caption = document.add_paragraph()
    caption.alignment = WD_ALIGN_PARAGRAPH.CENTER
    caption.paragraph_format.space_before = Pt(6)
    caption.paragraph_format.space_after = Pt(3)
    run = caption.add_run('Table 2A. Attendance-Related Feature Comparison of Reviewed Systems')
    run.font.name = 'Times New Roman'
    run.font.size = Pt(10)
    run.bold = True

    table = document.add_table(rows=1, cols=4)
    table.style = 'Table Grid'
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    widths = [0.45, 1.95, 1.95, 1.95]
    headers = [
        'Study',
        'Offline manual attendance request and approval',
        'Janitorial-group attendance and duty verification',
        'QR/passcode attendance with controlled fallback',
    ]
    for cell, text, width in zip(table.rows[0].cells, headers, widths):
        set_width(cell, width)
        format_cell(cell, text, header=True)

    # The three features are implementation-specific to WoSPIS. Project SCAN
    # supports offline monitoring, but its reviewed description does not show
    # this approval-controlled manual request process.
    for study in 'ABCDEFGHIJ':
        cells = table.add_row().cells
        values = [study, '✓' if study == 'J' else '—', '✓' if study == 'J' else '—', '✓' if study == 'J' else '—']
        for cell, text, width in zip(cells, values, widths):
            set_width(cell, width)
            format_cell(cell, text)

    note = document.add_paragraph()
    note.paragraph_format.space_before = Pt(3)
    note.paragraph_format.space_after = Pt(6)
    note.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    run = note.add_run('Note. A check mark indicates that the feature is explicitly described in the reviewed system. Project SCAN supports offline monitoring but does not describe the approval-controlled manual-attendance request process used in WoSPIS.')
    run.font.name = 'Times New Roman'
    run.font.size = Pt(9)
    run.italic = True

    # Place the new material immediately after the existing related-studies table.
    insert_after(comparison._tbl, caption._p)
    insert_after(caption._p, table._tbl)
    insert_after(table._tbl, note._p)
    document.save(OUTPUT)
    print(OUTPUT)


if __name__ == '__main__':
    main()
