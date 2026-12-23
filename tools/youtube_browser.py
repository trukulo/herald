#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Sube un video a YouTube Studio con Chrome ya iniciado sesion (gratis).

No usa Google Cloud ni tarjeta. Usa un perfil propio de Chrome:
  %LOCALAPPDATA%\\HeraldYouTubeProfile

Uso:
  python tools/youtube_browser.py login
  python tools/youtube_browser.py upload <video.mp4> --privacy unlisted

Lee titulo, descripcion y etiquetas de youtube.txt si esta junto al video.
"""
import argparse
import json
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
PROFILE = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "HeraldYouTubeProfile",
)
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
STUDIO = "https://studio.youtube.com/"


def read_youtube_txt(video_path):
    p = os.path.join(os.path.dirname(os.path.abspath(video_path)), "youtube.txt")
    if not os.path.exists(p):
        return {}, []
    lines = open(p, encoding="utf-8").read().replace("\r\n", "\n").split("\n")
    sections = {}
    cur = None
    for ln in lines:
        s = ln.strip()
        if s in ("TITLE (main)", "TITLE (alternatives)", "DESCRIPTION", "TAGS"):
            cur = s
            sections[cur] = []
        elif cur is not None:
            sections[cur].append(ln)
    title = ""
    body = [x for x in sections.get("TITLE (main)", []) if x.strip()]
    if body:
        title = body[0].strip()
    description = "\n".join(sections.get("DESCRIPTION", [])).strip()
    tags_raw = " ".join(sections.get("TAGS", [])).strip()
    tags = [t.strip() for t in tags_raw.split(",") if t.strip()]
    return {"title": title, "description": description}, tags


def read_meta_file(path):
    """Lee TITLE (main), DESCRIPTION y TAGS de un archivo youtube.txt dado."""
    lines = open(path, encoding="utf-8").read().replace("\r\n", "\n").split("\n")
    sections = {}
    cur = None
    for ln in lines:
        s = ln.strip()
        if s in ("TITLE (main)", "TITLE (alternatives)", "DESCRIPTION", "TAGS"):
            cur = s
            sections[cur] = []
        elif cur is not None:
            sections[cur].append(ln)
    body = [x for x in sections.get("TITLE (main)", []) if x.strip()]
    title = body[0].strip() if body else ""
    desc = "\n".join(sections.get("DESCRIPTION", [])).strip()
    tags_raw = " ".join(sections.get("TAGS", [])).strip()
    tags = [t.strip() for t in tags_raw.split(",") if t.strip()]
    return {"title": title, "description": desc}, tags


def open_context(pw, headless=False):
    os.makedirs(PROFILE, exist_ok=True)
    args = ["--start-maximized", "--disable-blink-features=AutomationControlled"]
    return pw.chromium.launch_persistent_context(
        PROFILE,
        channel="chrome",
        headless=headless,
        args=args,
        no_viewport=True,
        accept_downloads=False,
    )


def is_logged_in(page):
    try:
        if "accounts.google.com" in page.url:
            return False
        if "studio.youtube.com" not in page.url:
            return False
        # Study UI shows the create button when the session is active.
        loc = page.locator(
            '#create-icon, button[aria-label="Create"], button[aria-label="Crear"]'
        )
        return loc.first.is_visible(timeout=1000)
    except Exception:
        return False


def ensure_studio(page):
    """Pasa de la aviso de navegador no compatible a la nueva version de Studio."""
    time.sleep(2)
    for text in ("CAMBIAR A LA NUEVA VERSIÓN DE STUDIO", "SWITCH TO NEW STUDIO"):
        try:
            loc = page.get_by_text(text, exact=False).first
            if loc.count() and loc.is_visible(timeout=1500):
                loc.click()
                time.sleep(4)
                break
        except Exception:
            pass


def login(timeout=900):
    with sync_playwright() as pw:
        ctx = open_context(pw)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.goto(STUDIO, wait_until="domcontentloaded", timeout=120000)
        ensure_studio(page)
        print("Inicia sesion en la ventana de Chrome. Esperando...", flush=True)
        end = time.time() + timeout
        while time.time() < end:
            if is_logged_in(page):
                print("Sesion iniciada y guardada en el perfil de Herald.", flush=True)
                time.sleep(2)
                ctx.close()
                return 0
            time.sleep(2)
        ctx.close()
        print("No se detecto la sesion a tiempo.", flush=True)
        return 1


def click_first(page, selectors, timeout=20000, desc="elemento"):
    last = None
    end = time.time() + timeout / 1000.0
    while time.time() < end:
        for sel in selectors:
            try:
                loc = page.locator(sel).first
                if loc.is_visible(timeout=500):
                    loc.click(timeout=3000)
                    return True
            except Exception as e:
                last = e
        time.sleep(0.3)
    raise RuntimeError("No encontrado: %s (%s)" % (desc, last))


def find_video_url(page):
    """Busca el enlace del video nuevo en el dialogo de subida."""
    try:
        txt = page.locator('ytcp-uploads-dialog').first.inner_text(timeout=3000)
        m = re.search(r'https?://(?:www\.)?youtu\.be/[\w-]+', txt)
        if m:
            return m.group(0)
        m = re.search(r'https?://(?:www\.)?youtube\.com/watch\?v=[\w-]+', txt)
        if m:
            return m.group(0)
    except Exception:
        pass
    return None


def _fill_input(page, selectors, value, desc):
    last = None
    for sel in selectors:
        try:
            loc = page.locator(sel).first
            if loc.count() == 0 or not loc.is_visible(timeout=800):
                continue
            loc.click(timeout=3000)
            try:
                loc.fill(value, timeout=3000)
            except Exception:
                page.keyboard.press("Control+A")
                page.keyboard.type(value, delay=40)
            page.keyboard.press("Tab")
            time.sleep(0.6)
            return sel
        except Exception as e:
            last = e
    raise RuntimeError("No se pudo rellenar %s (%s)" % (desc, last))


def set_schedule(page, schedule):
    """schedule: 'YYYY-MM-DD HH:MM' en la zona horaria local del canal.

    Sirve para el dialogo de subida y para la pestana de edicion de un video.
    El calendario solo pinta unos pocos meses; si el mes objetivo no esta,
    se pulsa 'mes siguiente' hasta que aparezca.
    """
    import datetime
    dt = datetime.datetime.strptime(schedule, "%Y-%m-%d %H:%M")
    months = ["ene", "feb", "mar", "abr", "may", "jun",
              "jul", "ago", "sep", "oct", "nov", "dic"]
    mon = months[dt.month - 1]
    needle = ("%s %d" % (mon, dt.year)).lower()
    # Expandir la seccion Programar (solo en el dialogo de subida).
    try:
        exp = page.locator('#second-container-expand-button').first
        if exp.count() and exp.is_visible(timeout=1500):
            exp.click(timeout=8000)
            time.sleep(2)
    except Exception:
        pass
    # Abrir el calendario y avanzar hasta el mes correcto.
    page.locator('#datepicker-trigger:visible').first.click(timeout=8000)
    time.sleep(1.5)
    clicked = {"ok": False}
    for _ in range(24):
        clicked = page.evaluate(
            """([needle, day]) => {
                const labels = Array.from(document.querySelectorAll('.calendar-month-label'))
                    .filter(l => l.getBoundingClientRect().width > 0);
                const lab = labels.find(l => l.innerText.trim().toLowerCase() === needle);
                if (!lab) return {ok:false, why:'month not found'};
                const box = lab.parentElement;
                const days = Array.from(box.querySelectorAll('.calendar-day'));
                const d = days.find(x => x.innerText.trim() === String(day) && !x.classList.contains('disabled') && !x.classList.contains('invisible'));
                if (!d) return {ok:false, why:'day not found', day: day};
                d.click();
                return {ok:true};
            }""",
            [needle, dt.day],
        )
        if clicked.get("ok") or clicked.get("why") != "month not found":
            break
        nxt = page.locator('#next-month:visible')
        if nxt.count() == 0:
            break
        nxt.first.click()
        time.sleep(1.0)
    if not clicked.get("ok"):
        raise RuntimeError("No se pudo elegir la fecha %s en el calendario: %s" % (schedule, clicked))
    time.sleep(1.2)
    # Hora: escribir y elegir la opcion exacta de la lista.
    time_label = "%d:%02d" % (dt.hour, dt.minute)
    ti = page.locator('#time-of-day-container input:visible').first
    ti.click(timeout=5000)
    ti.fill(time_label)
    time.sleep(1)
    picked = False
    items = page.locator('tp-yt-paper-item:visible')
    for i in range(items.count()):
        try:
            el = items.nth(i)
            if el.is_visible() and el.inner_text().strip() == time_label:
                el.click()
                picked = True
                break
        except Exception:
            pass
    if not picked:
        raise RuntimeError("No se encontro la hora %s en la lista" % time_label)
    time.sleep(1.2)
    sched = page.locator('ytcp-visibility-scheduler:visible').first
    model = sched.evaluate("e => e.model")
    ok_date = (model.get("date", {}).get("year") == dt.year and
               model.get("date", {}).get("month") == dt.month - 1 and
               model.get("date", {}).get("day") == dt.day)
    ok_time = model.get("selectedTimeOfDayValue") == dt.hour * 3600 + dt.minute * 60
    if not (ok_date and ok_time):
        raise RuntimeError("La fecha/hora programada no coincide: %s" % model)
    print("Programado para %s (modelo %s)" % (schedule, model), flush=True)


def wait_upload_complete(page, timeout=1200):
    """Espera a que la subida termine. Devuelve (ok, url).
    ok es True si aparece el texto de subida hecha, si el dialogo ya se cerro
    o si YouTube confirma que el video queda programado. La url se lee
    durante la espera, porque el dialogo puede desaparecer al terminar."""
    end = time.time() + timeout
    url = None
    last_note = 0
    while time.time() < end:
        try:
            if url is None:
                url = find_video_url(page)
            text = page.locator("body").inner_text(timeout=2000)
        except Exception:
            text = ""
        if re.search(r"Subida completada|Upload complete|Empezar[aá] a procesarse|"
                     r"V[ií]deo subido|Video uploaded|Procesando|Processing|"
                     r"Comprobaciones completadas|Checks complete|"
                     r"Se ha programado|Se est[aá] procesando|se configurar[aá] como",
                     text, re.I):
            return True, url
        try:
            if page.locator("ytcp-uploads-dialog").count() == 0:
                return True, url
        except Exception:
            pass
        if time.time() - last_note >= 20:
            last_note = time.time()
            tail = " ".join(text.split())[-200:]
            print("  ... esperando: %s" % tail, flush=True)
        time.sleep(3)
    return False, url


def upload(args):
    video = os.path.abspath(args.video)
    if not os.path.isfile(video):
        sys.exit("No existe el video: " + video)
    meta, file_tags = read_youtube_txt(video)
    if getattr(args, "meta", None):
        p = os.path.join(os.path.dirname(os.path.abspath(args.meta)),
                         os.path.basename(args.meta))
        # Read a youtube.txt-style file given explicitly.
        lines = open(p, encoding="utf-8").read().replace("\r\n", "\n").split("\n")
        sections = {}
        cur = None
        for ln in lines:
            s = ln.strip()
            if s in ("TITLE (main)", "TITLE (alternatives)", "DESCRIPTION", "TAGS"):
                cur = s
                sections[cur] = []
            elif cur is not None:
                sections[cur].append(ln)
        body = [x for x in sections.get("TITLE (main)", []) if x.strip()]
        mt = body[0].strip() if body else ""
        md = "\n".join(sections.get("DESCRIPTION", [])).strip()
        tags_raw = " ".join(sections.get("TAGS", [])).strip()
        meta = {"title": mt, "description": md}
        file_tags = [t.strip() for t in tags_raw.split(",") if t.strip()]
    title = args.title or meta.get("title") or os.path.splitext(os.path.basename(video))[0]
    if args.description_file:
        description = open(args.description_file, encoding="utf-8").read()
    elif args.description is not None:
        description = args.description
    else:
        description = meta.get("description", "")
    tags = [t.strip() for t in args.tags.split(",") if t.strip()] if args.tags else file_tags
    privacy = args.privacy

    with sync_playwright() as pw:
        ctx = open_context(pw, headless=args.headless)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(30000)
        page.goto(STUDIO, wait_until="domcontentloaded", timeout=120000)
        ensure_studio(page)
        time.sleep(2)
        if not is_logged_in(page):
            ctx.close()
            sys.exit("No hay sesion de YouTube. Ejecuta primero: python tools/youtube_browser.py login")
        print("Sesion correcta. Abriendo el dialogo de subida...", flush=True)

        # 1. Create -> Upload videos
        click_first(
            page,
            ['#create-icon', 'button[aria-label="Create"]', 'button[aria-label="Crear"]',
             'ytcp-button:has-text("Create")', 'ytcp-button:has-text("Crear")'],
            desc="boton Create",
        )
        click_first(
            page,
            ['tp-yt-paper-item:has-text("Subir vídeos")', 'tp-yt-paper-item:has-text("Subir videos")',
             'tp-yt-paper-item:has-text("Upload videos")',
             'text=/Upload videos|Subir v[ií]deos/i'],
            desc="opcion Upload videos",
        )

        # 2. File chooser
        time.sleep(2.5)
        print("Seleccionando archivo...", flush=True)
        page.locator('input[type="file"]').first.set_input_files(video)
        page.locator('#title-textarea').first.wait_for(state="visible", timeout=120000)
        print("Editor de detalles abierto.", flush=True)

        # Limite diario de subidas: aviso en el dialogo. No se puede seguir.
        time.sleep(1.5)
        try:
            notice = page.locator("ytcp-uploads-dialog").first.inner_text(timeout=4000)
        except Exception:
            try:
                notice = page.locator("body").inner_text(timeout=4000)
            except Exception:
                notice = ""
        if re.search(r"L[ií]mite diario de subida|daily upload limit|"
                     r"upload limit reached|l[ií]mite de subida diario", notice, re.I):
            print("LIMITE_DIARIO: YouTube ha alcanzado el limite diario de subidas.", flush=True)
            try:
                ctx.close()
            except Exception:
                pass
            return 75

        # 3. Details
        page.locator('#title-textarea #textbox').first.fill(title[:100])
        if description:
            page.locator('#description-textarea #textbox').first.fill(description[:5000])
        # Tags: abrir "Mostrar mas" y rellenar el campo de etiquetas.
        if tags:
            try:
                more = page.locator('#toggle-button').first
                more.wait_for(state="visible", timeout=10000)
                more.click(timeout=6000)
                time.sleep(1.5)
                ti = page.locator('#tags-container #text-input, #tags-container input[aria-label="Tags"], input[aria-label="Tags"]').first
                ti.wait_for(state="visible", timeout=10000)
                ti.scroll_into_view_if_needed(timeout=5000)
                ti.click(timeout=5000)
                time.sleep(0.4)
                page.keyboard.type(", ".join(tags)[:495] + ",", delay=20)
                time.sleep(0.8)
                page.keyboard.press("Enter")
                time.sleep(1.2)
                page.keyboard.press("Tab")
                time.sleep(0.8)
                chips = page.locator('#tags-container ytcp-chip').count()
                print("Etiquetas puestas: %d (%d visibles)" % (len(tags), chips), flush=True)
                if chips == 0:
                    print("Aviso: el campo de etiquetas no muestra chips", flush=True)
            except Exception as e:
                print("Aviso: no se pudieron poner las etiquetas:", str(e)[:140], flush=True)
        # Made for kids -> No
        try:
            kid = page.locator('tp-yt-paper-radio-button[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"]').first
            kid.wait_for(state="visible", timeout=12000)
            kid.click(timeout=5000)
            time.sleep(0.8)
        except Exception as e:
            print("Aviso: no se pudo marcar 'No hecho para ninos':", str(e)[:100], flush=True)

        # 4. Next through Video elements / Checks until Visibility
        for step in range(6):
            try:
                if page.locator('#privacy-radios').first.is_visible(timeout=1000):
                    break
            except Exception:
                pass
            try:
                nxt = page.locator('#next-button').first
                nxt.wait_for(state="visible", timeout=15000)
                for _ in range(60):
                    if nxt.is_enabled():
                        break
                    time.sleep(1)
                print("Paso", step + 1, "-> Siguiente", flush=True)
                nxt.click(timeout=15000)
                time.sleep(2)
            except Exception as e:
                print("Aviso en paso", step + 1, ":", str(e)[:100], flush=True)
                time.sleep(2)
        try:
            page.locator('#privacy-radios').first.wait_for(state="visible", timeout=10000)
        except Exception:
            raise RuntimeError("No se llego a la pantalla de Visibilidad")

        # 5. Visibility
        if args.schedule:
            set_schedule(page, args.schedule)
        else:
            name = {"private": "PRIVATE", "unlisted": "UNLISTED", "public": "PUBLIC"}[privacy]
            try:
                page.locator('tp-yt-paper-radio-button[name="%s"]' % name).first.click(timeout=8000)
            except Exception:
                label = {
                    "private": r"^Private$|^Privado$",
                    "unlisted": r"^Unlisted$|^Oculto$",
                    "public": r"^Public$|^P[úu]blico$",
                }[privacy]
                page.get_by_text(re.compile(label, re.I)).first.click(timeout=8000)

        # 6. Wait for the upload, capture the link and save/publish/schedule.
        print("Subiendo... esperando a que termine la subida.", flush=True)
        done, url = wait_upload_complete(page, timeout=min(args.timeout, 1200))
        print("Subida terminada: %s" % done, flush=True)
        if not done:
            print("AVISO: la subida no se confirmo a tiempo; no se guarda en el historial.", flush=True)
            try:
                ctx.close()
            except Exception:
                pass
            return 3
        if url is None:
            url = find_video_url(page)
        # Si el dialogo ya se cerro (la programacion quedo guardada), no hay
        # boton que pulsar. Solo se pulsa si sigue visible.
        btn = page.locator('#done-button').first
        try:
            visible = btn.count() > 0 and btn.is_visible(timeout=3000) and btn.is_enabled(timeout=1000)
        except Exception:
            visible = False
        if visible:
            btn.click(timeout=15000)
            print("Boton de confirmar pulsado.", flush=True)
        else:
            print("El dialogo ya estaba cerrado; no hace falta pulsar el boton.", flush=True)
        time.sleep(5)
        try:
            tail = page.locator("body").inner_text()[-900:].replace(chr(10), " | ")
            print("estado final:", tail, flush=True)
        except Exception:
            pass

        print("URL:", url or "(no se pudo leer el enlace)")
        print("Privacidad:", privacy)
        print("Titulo:", title)
        if url:
            entry = {"video": video, "title": title, "url": url,
                     "privacy": privacy, "at": time.strftime("%Y-%m-%d %H:%M:%S")}
            if args.schedule:
                entry["scheduled"] = args.schedule + " Europe/Madrid"
            with open(os.path.join(HERE, "youtube_uploads.jsonl"), "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        time.sleep(2)
        ctx.close()
        return 0 if url else 2


def edit(args):
    """Cambia titulo/descripcion y programa (o no) un video ya subido."""
    m = re.search(r"(?:youtu\.be/|[?&]v=)([\w-]{11})", args.video)
    vid = m.group(1) if m else args.video.strip()
    meta, file_tags = ({}, [])
    if args.meta:
        meta, file_tags = read_meta_file(args.meta)
    title = args.title or meta.get("title")
    if args.description_file:
        description = open(args.description_file, encoding="utf-8").read()
    elif args.description is not None:
        description = args.description
    else:
        description = meta.get("description", "")
    if not title and not description and not args.schedule and not getattr(args, "thumbnail", None):
        sys.exit("Nada que cambiar: da --meta, --title, --description, --thumbnail o --schedule")

    with sync_playwright() as pw:
        ctx = open_context(pw, headless=args.headless)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(30000)
        page.goto("https://studio.youtube.com/video/%s/edit" % vid,
                  wait_until="domcontentloaded", timeout=120000)
        ensure_studio(page)
        time.sleep(5)
        if "accounts.google.com" in page.url:
            ctx.close()
            sys.exit("No hay sesion de YouTube. Ejecuta primero: python tools/youtube_browser.py login")
        print("Abriendo editor de", vid, flush=True)
        if title:
            el = page.locator('#title-textarea #textbox').first
            el.wait_for(state="visible", timeout=30000)
            el.click()
            page.keyboard.press("Control+A")
            el.fill(title[:100])
            page.keyboard.press("Tab")
            time.sleep(0.8)
            print("Titulo puesto:", title, flush=True)
        if description:
            el = page.locator('#description-textarea #textbox').first
            el.wait_for(state="visible", timeout=30000)
            el.click()
            page.keyboard.press("Control+A")
            el.fill(description[:5000])
            page.keyboard.press("Tab")
            time.sleep(0.8)
            print("Descripcion puesta (%d caracteres)" % len(description[:5000]), flush=True)
        if getattr(args, "thumbnail", None):
            tp = os.path.abspath(args.thumbnail)
            if not os.path.isfile(tp):
                ctx.close()
                sys.exit("No existe la miniatura: " + tp)
            fi = page.locator('input#file-loader').first
            fi.set_input_files(tp)
            time.sleep(4)
            print("Miniatura puesta:", os.path.basename(tp), flush=True)
        if args.schedule:
            page.locator("text=Visibilidad").first.click(timeout=10000)
            time.sleep(2)
            page.get_by_text("Programar", exact=True).first.click(timeout=8000)
            time.sleep(2)
            set_schedule(page, args.schedule)
            done = page.locator('ytcp-button:visible:has-text("Hecho")').first
            if done.count():
                done.click(timeout=8000)
                time.sleep(2)
        print("Guardando...", flush=True)
        page.locator('#save').first.click(timeout=15000)
        ok = False
        for _ in range(30):
            time.sleep(1.5)
            try:
                body = page.locator("body").inner_text()
            except Exception:
                body = ""
            if re.search(r"Cambios guardados|Se han guardado|V[ií]deo (?:actualizado|guardado)|"
                         r"Changes saved|Video updated|Saved", body, re.I):
                ok = True
                break
        print("Guardado:", ok, flush=True)
        time.sleep(2)
        url = "https://youtu.be/%s" % vid
        if args.schedule:
            entry = {"video": args.video_file or url, "title": title or "", "url": url,
                     "privacy": "public", "at": time.strftime("%Y-%m-%d %H:%M:%S"),
                     "scheduled": args.schedule + " Europe/Madrid"}
            with open(os.path.join(HERE, "youtube_uploads.jsonl"), "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        ctx.close()
        return 0 if ok else 2


def resume_draft(args):
    """Completa un borrador ya subido: elige Programar y guarda la fecha."""
    raw = args.video_id.split("udvid=")[-1] if "udvid=" in args.video_id else args.video_id
    m = re.search(r"([\w-]{11})", raw)
    vid = m.group(1) if m else raw.strip()
    with sync_playwright() as pw:
        ctx = open_context(pw, headless=args.headless)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(30000)
        page.goto(STUDIO, wait_until="domcontentloaded", timeout=120000)
        ensure_studio(page)
        time.sleep(4)
        if not is_logged_in(page):
            ctx.close()
            sys.exit("No hay sesion de YouTube. Ejecuta primero: python tools/youtube_browser.py login")
        page.locator('a[href$="/videos/upload"]').first.click(timeout=15000)
        time.sleep(4)
        ch = re.search(r"/channel/([\w-]+)/", page.url)
        if not ch:
            ctx.close()
            sys.exit("No se pudo leer el canal: " + page.url)
        url = ("https://studio.youtube.com/channel/%s/videos/upload?d=ud&udvid=%s"
               % (ch.group(1), vid))
        page.goto(url, wait_until="domcontentloaded", timeout=120000)
        ensure_studio(page)
        page.locator('#title-textarea #textbox').first.wait_for(state="visible", timeout=120000)
        print("Borrador abierto:", vid, flush=True)
        for step in range(8):
            try:
                if page.locator('#privacy-radios').first.is_visible(timeout=1000):
                    break
            except Exception:
                pass
            nxt = page.locator('#next-button').first
            nxt.wait_for(state="visible", timeout=15000)
            for _ in range(90):
                if nxt.is_enabled():
                    break
                time.sleep(1)
            print("Paso", step + 1, "-> Siguiente", flush=True)
            nxt.click(timeout=15000)
            time.sleep(2)
        page.locator('#privacy-radios').first.wait_for(state="visible", timeout=10000)
        set_schedule(page, args.schedule)
        done, _url = wait_upload_complete(page, timeout=120)
        time.sleep(2)
        btn = page.locator('#done-button').first
        clicked = False
        try:
            if btn.count() > 0 and btn.is_visible(timeout=3000) and btn.is_enabled(timeout=1000):
                btn.click(timeout=15000)
                clicked = True
        except Exception:
            pass
        print("Boton Programar pulsado:", clicked, flush=True)
        ok = False
        for _ in range(20):
            time.sleep(1.5)
            try:
                body = page.locator("body").inner_text()
            except Exception:
                body = ""
            if re.search(r"Se ha programado|se configurar[aá] como|programado para", body, re.I):
                ok = True
                break
        print("Programado:", ok, flush=True)
        print("URL: https://youtu.be/%s" % vid)
        entry = {"video": args.video_file or ("https://youtu.be/%s" % vid),
                 "title": "", "url": "https://youtu.be/%s" % vid,
                 "privacy": "public", "at": time.strftime("%Y-%m-%d %H:%M:%S"),
                 "scheduled": args.schedule + " Europe/Madrid"}
        with open(os.path.join(HERE, "youtube_uploads.jsonl"), "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        time.sleep(2)
        ctx.close()
        return 0 if ok else 2


def main():
    ap = argparse.ArgumentParser(description="Sube videos a YouTube Studio con Chrome.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    lg = sub.add_parser("login", help="Abrir Chrome para iniciar sesion una vez")
    lg.add_argument("--timeout", type=int, default=900)
    up = sub.add_parser("upload", help="Subir un video")
    up.add_argument("video")
    up.add_argument("--title")
    up.add_argument("--description")
    up.add_argument("--description-file")
    up.add_argument("--tags", help="Separadas por coma")
    up.add_argument("--privacy", choices=["private", "unlisted", "public"], default="private")
    up.add_argument("--schedule", help="Fecha y hora local del canal: YYYY-MM-DD HH:MM. Ej: 2026-12-20 08:00")
    up.add_argument("--meta", help="Archivo youtube.txt con TITLE, DESCRIPTION y TAGS")
    up.add_argument("--timeout", type=int, default=3600)
    up.add_argument("--headless", action="store_true", help="Sin ventana de Chrome")
    ed = sub.add_parser("edit", help="Cambiar titulo/descripcion o programar un video ya subido")
    ed.add_argument("video", help="ID del video o URL")
    ed.add_argument("--video-file", help="Ruta local del video (para el registro)")
    ed.add_argument("--meta", help="Archivo youtube.txt con TITLE, DESCRIPTION y TAGS")
    ed.add_argument("--title")
    ed.add_argument("--description")
    ed.add_argument("--description-file")
    ed.add_argument("--thumbnail", help="Imagen JPG/PNG para la miniatura del video")
    ed.add_argument("--schedule", help="Fecha y hora local del canal: YYYY-MM-DD HH:MM")
    ed.add_argument("--headless", action="store_true", help="Sin ventana de Chrome")
    rd = sub.add_parser("resume", help="Completar y programar un borrador ya subido")
    rd.add_argument("video_id", help="ID del borrador (udvid=...) o enlace")
    rd.add_argument("--video-file", help="Ruta local del video (para el registro)")
    rd.add_argument("--schedule", required=True, help="Fecha y hora local del canal: YYYY-MM-DD HH:MM")
    rd.add_argument("--headless", action="store_true", help="Sin ventana de Chrome")
    args = ap.parse_args()
    if args.cmd == "login":
        rc = login(args.timeout)
    elif args.cmd == "edit":
        rc = edit(args)
    elif args.cmd == "resume":
        rc = resume_draft(args)
    else:
        rc = upload(args)
    sys.exit(rc)


if __name__ == "__main__":
    main()
