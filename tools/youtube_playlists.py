#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Organiza los videos de Herald en listas de reproducción de YouTube.

Usa el perfil de Chrome ya iniciado que usa youtube_browser.py.
Crea (si no existen) las listas públicas «Herald Guides» y «Herald War» y
añade sus videos sin duplicarlos. Se puede volver a ejecutar: comprueba el
estado de cada vídeo antes de tocarlo.

Uso:
  python tools/youtube_playlists.py
  python tools/youtube_playlists.py --headless
"""
import argparse
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from youtube_browser import open_context
from playwright.sync_api import sync_playwright

CHANNEL_ID = "UCyXurrb0XRAlGnESJZGVxkw"
CHANNEL_PLAYLISTS = f"https://www.youtube.com/channel/{CHANNEL_ID}/playlists"

GROUPS = [
    ("Herald Guides", [
        ("gAbTy1mWe5g", "Core Set 2020"),
        ("r7AyzQQVZzU", "Core Set 2021"),
        ("APr5TpCDaEc", "Kamigawa: Neon Dynasty"),
        ("U6grLvK4pag", "Lorwyn Eclipsed"),
        ("dzgmXD6S8zI", "Ravnica Allegiance"),
        ("TEJIC1in3nM", "Guilds of Ravnica"),
        ("vaSFnoP6gwo", "Foundations"),
        ("5IYohBcdWjg", "Bloomburrow"),
        ("4N7lMXRXZ5w", "Throne of Eldraine"),
        ("FFCGiaYAaTg", "Dominaria"),
        ("I8FgsjUNt_k", "Core Set 2019"),
        ("SyCdmvqSUkw", "Magic Origins"),
    ]),
    ("Herald War", [
        ("110UGC8WwZw", "Intro"),
        ("dJ5J_0BRM44", "Match 01"),
        ("jMrilhczyfw", "Match 02"),
        ("IjNAgBmR6E4", "Match 03"),
        ("TyllmVveBXU", "Match 04"),
        ("59UUCbmpPdM", "Match 05"),
        ("kZ8IEv16KIc", "Match 06"),
        ("P7h3jDUFgpY", "Match 07"),
        ("-ay1HdNvvsY", "Match 08"),
        ("EN88TAOMV-4", "Match 09"),
        ("xujFuUF6WzQ", "Match 10"),
        ("boDLkEyMWZc", "Match 11"),
    ]),
]


def playlist_map(page):
    page.goto(CHANNEL_PLAYLISTS, wait_until="domcontentloaded", timeout=60000)
    time.sleep(4)
    data = page.evaluate(
        """() => [...document.querySelectorAll('a[href*="list="]')]
            .map(a => ({href: a.href, text: (a.innerText || '').trim()}))"""
    )
    out = {}
    for d in data:
        m = re.search(r"[?&]list=([A-Za-z0-9_-]+)", d["href"] or "")
        if not m:
            continue
        lid = m.group(1)
        for name, _ in GROUPS:
            if d["text"] == name:
                out[name] = lid
    return out


def playlist_ids(page, list_id):
    page.goto(f"https://www.youtube.com/playlist?list={list_id}",
              wait_until="domcontentloaded", timeout=60000)
    time.sleep(4)
    ids = set()
    for _ in range(6):
        got = page.evaluate(
            """() => [...document.querySelectorAll('a[href*="/watch?v="]')]
                .map(a => (a.href.match(/[?&]v=([^&]+)/) || [])[1]).filter(Boolean)"""
        )
        ids.update(got)
        page.mouse.wheel(0, 1800)
        time.sleep(1.5)
    return ids


def open_save_dialog(page, vid):
    page.goto(f"https://www.youtube.com/watch?v={vid}",
              wait_until="domcontentloaded", timeout=60000)
    time.sleep(4.5)
    btns = page.locator("button[aria-label*='lista de reproducción'], button[aria-label*='playlist']")
    if not btns.count():
        raise RuntimeError(f"no hay botón de guardar en el vídeo {vid}")
    clicked = False
    for i in range(btns.count()):
        b = btns.nth(i)
        try:
            if b.is_visible():
                b.scroll_into_view_if_needed(timeout=5000)
                b.click(timeout=5000)
                clicked = True
                break
        except Exception:
            continue
    if not clicked:
        btns.first.click()
    time.sleep(2.5)
    pop = page.locator("ytd-popup-container").first
    for _ in range(10):
        try:
            t = pop.inner_text()
            if "Nueva lista" in t or "New playlist" in t or "Guardar" in t or "Save" in t:
                return pop
        except Exception:
            pass
        time.sleep(0.6)
    raise RuntimeError(f"no se abrió el panel de guardar en el vídeo {vid}")


def row_selected(pop, name):
    """True/False si la lista aparece en el panel; None si no aparece."""
    rows = pop.locator("toggleable-list-item-view-model").filter(has_text=name)
    if not rows.count():
        return None
    btn = rows.first.locator("button[role=menuitem]").first
    aria = btn.get_attribute("aria-label") or ""
    pressed = btn.get_attribute("aria-pressed")
    if pressed == "true" or ", Seleccionado" in aria or ", Selected" in aria:
        return True
    return False


def create_in_dialog(page, pop, name):
    pop.get_by_text("Nueva lista", exact=True).click()
    time.sleep(1.5)
    pop.locator("textarea").first.fill(name)
    time.sleep(0.4)
    pop.locator("[role=combobox]").first.click()
    time.sleep(1.0)
    page.get_by_text("Pública", exact=True).last.click()
    time.sleep(0.8)
    pop.locator("button, tp-yt-paper-button").filter(has_text="Crear").last.click()
    time.sleep(3.0)


def add_video(page, vid, label, name):
    pop = open_save_dialog(page, vid)
    state = row_selected(pop, name)
    if state is None:
        create_in_dialog(page, pop, name)
        time.sleep(1.5)
        print(f"[crear+nuevo] {label} ({vid}) -> «{name}»", flush=True)
        return "created"
    if state:
        try:
            page.keyboard.press("Escape")
        except Exception:
            pass
        time.sleep(0.5)
        print(f"[ok] {label} ({vid}) ya estaba en «{name}»", flush=True)
        return "already"
    pop.locator("toggleable-list-item-view-model").filter(has_text=name).first.click()
    time.sleep(2.5)
    tail = ""
    try:
        tail = page.locator("body").inner_text()[-400:]
    except Exception:
        pass
    ok = ("Contenido guardado en " + name in tail) or ("Saved to " + name in tail)
    print(f"[añadir] {label} ({vid}) -> «{name}»" + ("" if ok else "  (sin aviso visible)"), flush=True)
    return "added"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--headless", action="store_true")
    args = ap.parse_args()

    with sync_playwright() as pw:
        ctx = open_context(pw, headless=args.headless)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(20000)
        pmap = playlist_map(page)
        print("Listas visibles en el canal:", pmap, flush=True)

        for name, videos in GROUPS:
            have = playlist_ids(page, pmap[name]) if name in pmap else set()
            if have:
                print(f"«{name}» ya tiene {len(have)} vídeo(s): {sorted(have)}", flush=True)
            else:
                print(f"«{name}»: sin lista visible en el canal; se comprueba vídeo a vídeo", flush=True)
            results = {}
            for vid, label in videos:
                if vid in have:
                    print(f"[ok] {label} ({vid}) ya está en «{name}»", flush=True)
                    results[vid] = "already"
                    continue
                results[vid] = add_video(page, vid, label, name)
                time.sleep(1.2)
            added = sum(1 for v in results.values() if v in ("added", "created", "already"))
            print(f"[final] «{name}»: {added}/{len(videos)} vídeos confirmados", flush=True)
        ctx.close()


if __name__ == "__main__":
    main()
