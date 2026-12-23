# -*- coding: utf-8 -*-
"""Regenera los PDF del Documento profundo (ES/EN/FR).

Reconstruye las páginas que cambian (portada, introducción, índice, capítulo 23,
introducción de anexos, anexo A4, anexo A5 y, en ES, las preguntas al revisor),
conserva las demás páginas originales, borra los anexos A1–A3 en ES, añade los
anexos a EN y FR, renumera los pies de página y regenera marcadores y metadatos.

Uso:
  python tools/deep_doc/build.py            # genera los 3 PDF en guides/
  python tools/deep_doc/build.py --preview  # solo vuelca las páginas nuevas en $TEMP/herald_deep_prev
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import pymupdf

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import texts as T  # noqa: E402

GUIDES = ROOT / 'guides'
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
PAGE_W, PAGE_H = 594.96, 841.92
FOOTER_COLOR = (0x6b / 255, 0x75 / 255, 0x85 / 255)
RULE_COLOR = (0.82, 0.80, 0.74)


def load_study():
    code = "global.window={};require('./data/herald_study.js');process.stdout.write(JSON.stringify(window.__HERALD_STUDY));"
    r = subprocess.run(['node', '-e', code], cwd=str(ROOT), capture_output=True, check=True)
    return json.loads(r.stdout.decode('utf-8'))


def html_doc(body, cover=False):
    if cover:
        inner = body
    else:
        inner = '<div class="page">%s</div>' % body
    return ('<!doctype html><html><head><meta charset="utf-8"><style>%s</style></head>'
            '<body>%s</body></html>' % (T.DOC_CSS, inner))


def print_pdf(html, out_pdf, workdir, name):
    src = workdir / (name + '.html')
    src.write_text(html, encoding='utf-8')
    if out_pdf.exists():
        out_pdf.unlink()
    args = [CHROME, '--headless=new', '--disable-gpu', '--no-first-run',
            '--no-pdf-header-footer', '--user-data-dir=' + str(workdir / 'prof'),
            '--print-to-pdf=' + str(out_pdf), src.as_uri()]
    subprocess.run(args, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                   timeout=120)
    for _ in range(50):
        if out_pdf.exists() and out_pdf.stat().st_size > 1000:
            break
        time.sleep(0.2)
    if not out_pdf.exists():
        raise RuntimeError('Chrome no generó ' + str(out_pdf))
    return out_pdf


def index_items(pdf, lang):
    """Lista de entradas del índice original (página 5) + la entrada nueva."""
    doc = pymupdf.open(pdf)
    page = doc[4]
    items = []
    for b in page.get_text('dict')['blocks']:
        for ln in b.get('lines', []):
            for sp in ln['spans']:
                t = sp['text'].strip()
                if not t or sp['bbox'][0] < 55 or sp['bbox'][0] > 75:
                    continue
                items.append(t)
    if not items:
        raise RuntimeError('no encontré el índice de ' + str(pdf))
    items.append(T.INDEX[lang]['new'])
    return items


def groups_for(lang, study, orig_pdf, workdir):
    """Genera las páginas nuevas y devuelve {grupo: ruta_pdf}."""
    g = {}
    specs = [
        ('cover', T.cover_html(lang), True),
        ('intro', T.intro_html(lang), False),
        ('index', T.index_html(lang, index_items(orig_pdf, lang)), False),
        ('ch23', T.ch23_html(lang), False),
        ('annex_intro', T.annex_intro_html(lang), False),
        ('a4', T.a4_html(lang, study), False),
        ('a5', T.a5_html(lang), False),
    ]
    if lang == 'es':
        specs.append(('questions', T.questions_es_html(), False))
    for name, body, cover in specs:
        out = workdir / ('%s_%s.pdf' % (lang, name))
        print_pdf(html_doc(body, cover), out, workdir, '%s_%s' % (lang, name))
        g[name] = out
    return g


def sub_heading_pages(pdf, subs):
    """Página (1-based, dentro del PDF) donde aparece cada subtítulo."""
    doc = pymupdf.open(pdf)
    pages = []
    texts = [re.sub(r'\s+', ' ', doc[i].get_text()) for i in range(len(doc))]
    for s in subs:
        key = re.sub(r'\s+', ' ', s)[:34]
        found = None
        for i, t in enumerate(texts):
            if key in t:
                found = i + 1
                break
        pages.append(found or 1)
    return pages


def add_footer(page, text):
    """Borra el pie antiguo (si lo hay) y pinta regla + pie centrado."""
    r = pymupdf.Rect(40, 808.5, 556, 823)
    page.add_redact_annot(r, fill=False)
    page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE,
                          graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
    page.draw_line((48, 806.9), (547, 806.9), color=RULE_COLOR, width=0.5)
    w = pymupdf.get_text_length(text, fontname='helv', fontsize=7.3)
    x = (page.rect.width - w) / 2
    page.insert_text((x, 817.92), text, fontname='helv', fontsize=7.3, color=FOOTER_COLOR)


def build_lang(lang, study, workdir):
    src_pdf = GUIDES / ('Herald-Documento-Profundo-%s.pdf' % lang.upper())
    orig = pymupdf.open(src_pdf)
    g = groups_for(lang, study, src_pdf, workdir)
    new = {k: pymupdf.open(v) for k, v in g.items()}

    # plan: lista de (doc, desde, hasta, etiqueta_grupo)
    if lang == 'es':
        plan = [
            (new['cover'], 0, 0, 'cover'),
            (new['intro'], 0, 0, 'intro'),
            (orig, 2, 46, 'orig'),
            (new['ch23'], 0, len(new['ch23']) - 1, 'ch23'),
            (new['annex_intro'], 0, 0, 'annex_intro'),
            (orig, 53, 56, 'orig'),      # A4 (54–56) + A5 (57) originales
            (new['questions'], 0, 0, 'questions'),
        ]
        keep_toc_max = 47
    else:
        last = 46 if lang == 'en' else 49   # índice 0-based de la última página original
        plan = [
            (new['cover'], 0, 0, 'cover'),
            (new['intro'], 0, 0, 'intro'),
            (orig, 2, last - 1, 'orig'),
            (new['ch23'], 0, len(new['ch23']) - 1, 'ch23'),
            (new['annex_intro'], 0, 0, 'annex_intro'),
            (new['a4'], 0, len(new['a4']) - 1, 'a4'),
            (new['a5'], 0, 0, 'a5'),
            (orig, last, last, 'orig_last'),
        ]
        keep_toc_max = last  # 1-based: páginas 1..last se conservan

    out = pymupdf.open()
    starts = {}
    for doc, a, b, label in plan:
        start = len(out) + 1
        out.insert_pdf(doc, from_page=a, to_page=b)
        if label not in starts:
            starts[label] = start
        if label == 'orig' or label == 'orig_last':
            starts.setdefault('orig_ranges', []).append((start, start + (b - a)))
    total = len(out)

    # pies de página (la portada no lleva)
    for i in range(1, total):
        add_footer(out[i], T.FOOTER[lang] % (i + 1, total))

    # marcadores
    orig_toc = orig.get_toc()
    toc = []
    for lvl, title, page in orig_toc:
        if page <= keep_toc_max:
            toc.append([lvl, title, page])
    subs = T.CH23_SUBS[lang]
    sub_pages = sub_heading_pages(g['ch23'], subs)
    toc.append([1, T.CH23_TITLE[lang], starts['ch23']])
    for s, p in zip(subs, sub_pages):
        toc.append([2, s, starts['ch23'] + p - 1])
    toc.append([1, T.BOOKMARKS['annex'][lang], starts['annex_intro']])

    if lang == 'es':
        a4_page = starts['orig_ranges'][-1][0]
        a5_page = a4_page + 3
    else:
        a4_page = starts['a4']
        a5_page = starts['a5']
    toc.append([1, T.BOOKMARKS['a4'][lang], a4_page])
    toc.append([1, T.BOOKMARKS['a5'][lang], a5_page])
    if lang == 'es':
        toc.append([1, T.BOOKMARKS['questions'][lang], starts['questions']])
    out.set_toc(toc)

    md = orig.metadata or {}
    now = time.strftime("D:%Y%m%d%H%M%S+00'00'")
    out.set_metadata({
        'title': md.get('title', ''),
        'author': md.get('author', ''),
        'subject': md.get('subject', ''),
        'keywords': md.get('keywords', ''),
        'creator': md.get('creator', ''),
        'producer': 'Chrome headless + PyMuPDF',
        'creationDate': now,
        'modDate': now,
    })
    orig.close()
    for d in new.values():
        d.close()
    return out, total, starts


def main():
    preview = '--preview' in sys.argv
    study = load_study()
    workdir = Path(tempfile.mkdtemp(prefix='herald_deep_'))
    try:
        if preview:
            outdir = Path(tempfile.gettempdir()) / 'herald_deep_prev'
            if outdir.exists():
                shutil.rmtree(outdir)
            outdir.mkdir()
            for lang in ('es', 'en', 'fr'):
                src = GUIDES / ('Herald-Documento-Profundo-%s.pdf' % lang.upper())
                g = groups_for(lang, study, src, workdir)
                for k, v in g.items():
                    d = pymupdf.open(v)
                    for i, page in enumerate(d):
                        add_footer(page, T.FOOTER[lang] % (i + 1, 99))
                    d.save(outdir / ('%s_%s.pdf' % (lang, k)))
                    print('preview', lang, k, len(d), 'pages ->', outdir)
            return
        for lang in ('es', 'en', 'fr'):
            dst = GUIDES / ('Herald-Documento-Profundo-%s.pdf' % lang.upper())
            out, total, starts = build_lang(lang, study, workdir)
            tmp = dst.with_suffix('.tmp.pdf')
            out.save(tmp, garbage=3, deflate=True)
            out.close()
            for attempt in range(10):
                try:
                    os.replace(tmp, dst)
                    break
                except PermissionError:
                    time.sleep(0.6)
            else:
                shutil.copyfile(tmp, dst)
                tmp.unlink()
            print('%s: %d páginas | %s' % (dst.name, total, starts))
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


if __name__ == '__main__':
    main()
