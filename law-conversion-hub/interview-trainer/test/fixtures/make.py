"""Builds the sample application fixtures (PDF, Word and HTML) used by test/e2e.js.

Run from this folder:  python3 make.py   (needs reportlab and python-docx)
The application is fictional.
"""
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
import docx

TITLE = 'Application to Bristows LLP: training contract 2029'
ANSWERS = [
    ('Why do you want to train at Bristows?',
     'I am particularly drawn to Bristows because of its focus on intellectual property and technology, which matches the interest I developed while studying chemistry. '
     'At the Bristows IP workshop I spoke to a trainee about patent litigation in the life sciences sector, and it confirmed that I want a specialist firm rather than a full-service one.'),
    ('Tell us about a time you showed leadership.',
     'As president of the university chemistry society I led a committee of eight students and organised a careers fair that attracted 340 students and 12 employers. '
     'I negotiated sponsorship of 1,500 pounds from two local companies, which meant the event was free for students to attend.'),
    ('Describe a challenge you have overcome.',
     'During my summer internship at a biotech start-up I worked on a patent landscaping project when the lead researcher left halfway through. '
     'I set up weekly calls with the patent attorney and completed the report two days early, and the company used it in its funding pitch.'),
    ('What commercial issue interests you?',
     'I have been following how generative AI raises questions about copyright in training data, because it affects both technology clients and the creative industries.'),
]

def make_pdf(path):
    styles = getSampleStyleSheet()
    story = [Paragraph(TITLE, styles['Title'])]
    for q, a in ANSWERS:
        story += [Paragraph(q, styles['Heading3']), Paragraph(a, styles['BodyText']), Spacer(1, 8)]
    SimpleDocTemplate(path, pagesize=A4).build(story)

def make_docx(path):
    d = docx.Document()
    d.add_heading(TITLE, 1)
    for q, a in ANSWERS:
        d.add_heading(q, 3)
        d.add_paragraph(a)
    d.save(path)

def make_html(path):
    body = ''.join('<h3>%s</h3><p>%s</p>' % (q, a) for q, a in ANSWERS)
    html = ('<!doctype html><html><head><title>%s</title><style>p{color:red}</style>'
            '<script>document.title="SCRIPT RAN"; window.__ranScript = true;</script></head>'
            '<body><h1>%s</h1>%s<script>window.__ranScript = true;</script></body></html>') % (TITLE, TITLE, body)
    open(path, 'w').write(html)

def make_scanned(path):
    # A PDF with shapes but no text layer, like a scan.
    from reportlab.pdfgen import canvas
    c = canvas.Canvas(path, pagesize=A4)
    for i in range(12):
        c.rect(60, 760 - i * 40, 470, 18, fill=1)
    c.save()

make_pdf('application.pdf')
make_scanned('scanned.pdf')
make_docx('application.docx')
make_html('application.html')
print('fixtures written')
