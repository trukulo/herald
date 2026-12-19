# -*- coding: utf-8 -*-
"""Borra un video del canal en YouTube Studio (contenido) usando el perfil de Chrome con sesion.

Uso:
  python tools/youtube_delete.py --match "War of the Worlds — Match 1"
  python tools/youtube_delete.py --match "..." --dry-run
"""
import argparse
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import youtube_browser as yb
from playwright.sync_api import sync_playwright


def rows(page):
    return page.evaluate("""() => {
        const out = [];
        document.querySelectorAll('ytcp-video-row').forEach((r, i) => {
            const t = (r.innerText || '').replace(/\\s+/g, ' ').trim();
            out.push({i, text: t.slice(0, 300)});
        });
        return out;
    }""")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--match", required=True, help="Texto que debe contener el titulo del video")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    with sync_playwright() as pw:
        ctx = yb.open_context(pw, headless=False)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(30000)
        page.goto(yb.STUDIO, wait_until="domcontentloaded", timeout=120000)
        yb.ensure_studio(page)
        time.sleep(3)
        if not yb.is_logged_in(page):
            print("NO LOGIN")
            ctx.close()
            return 1
        # Ir a Contenido.
        for label in ("Contenido", "Content"):
            try:
                loc = page.get_by_text(label, exact=True).first
                if loc.count() and loc.is_visible(timeout=1500):
                    loc.click()
                    break
            except Exception:
                pass
        time.sleep(7)
        # Buscar la fila.
        hit = None
        for _ in range(6):
            rs = rows(page)
            for r in rs:
                if args.match.lower() in r["text"].lower():
                    hit = r
                    break
            if hit:
                break
            time.sleep(3)
        if not hit:
            print("NO ENCONTRADO:", args.match)
            for r in rows(page)[:20]:
                print("ROW:", r["text"])
            page.screenshot(path=os.path.join(os.environ.get("TEMP", "."), "yt_delete_nohit.png"))
            ctx.close()
            return 2
        print("ENCONTRADO:", hit["text"], flush=True)
        if args.dry_run:
            ctx.close()
            return 0
        row = page.locator("ytcp-video-row").nth(hit["i"])
        row.scroll_into_view_if_needed(timeout=5000)
        time.sleep(1)
        row.hover()
        time.sleep(1.5)
        # Abrir menu de acciones de la fila.
        opened = False
        for sel in ("ytcp-icon-button.open-menu-button",
                    "ytcp-icon-button[aria-label='Opciones']",
                    "ytcp-icon-button[aria-label='Options']",
                    "ytcp-icon-button[aria-label='Acciones']",
                    "ytcp-icon-button[aria-label='Actions']",
                    "#menu-button button", "ytcp-icon-button#menu-button", "#menu-button"):
            try:
                loc = row.locator(sel).first
                if loc.count() and loc.is_visible(timeout=1200):
                    loc.click(timeout=4000)
                    opened = True
                    break
            except Exception:
                pass
        if not opened:
            try:
                row.locator("ytcp-icon-button.open-menu-button").first.evaluate(
                    "e => e.click()")
                opened = True
            except Exception as e:
                print("No se pudo abrir el menu:", str(e)[:140])
        time.sleep(2)
        # Elegir "Eliminar para siempre" / "Delete forever".
        deleted_menu = False
        items = page.locator("tp-yt-paper-item")
        for i in range(items.count()):
            try:
                el = items.nth(i)
                if not el.is_visible():
                    continue
                t = el.inner_text().strip().lower()
                if "eliminar para siempre" in t or "delete forever" in t:
                    el.click(timeout=5000)
                    deleted_menu = True
                    print("Menu:", t, flush=True)
                    break
            except Exception:
                pass
        if not deleted_menu:
            # Quizas "Eliminar" a secas y luego confirmar.
            for i in range(items.count()):
                try:
                    el = items.nth(i)
                    if el.is_visible():
                        t = el.inner_text().strip().lower()
                        if t in ("eliminar", "delete"):
                            el.click(timeout=5000)
                            deleted_menu = True
                            print("Menu:", t, flush=True)
                            break
                except Exception:
                    pass
        if not deleted_menu:
            print("No se encontro la opcion de eliminar")
            page.screenshot(path=os.path.join(os.environ.get("TEMP", "."), "yt_delete_menu.png"))
            ctx.close()
            return 3
        time.sleep(2.5)
        # Confirmar en el dialogo.
        try:
            cb = page.locator("ytcp-checkbox-lit#checkbox, tp-yt-paper-checkbox#checkbox, #confirm-checkbox").first
            if cb.count() and cb.is_visible(timeout=1500):
                cb.click(timeout=4000)
                time.sleep(1)
        except Exception:
            pass
        confirmed = False
        for sel in ("ytcp-button#delete-button", "#delete-button",
                    "ytcp-button:has-text('ELIMINAR PARA SIEMPRE')",
                    "ytcp-button:has-text('DELETE FOREVER')",
                    "button:has-text('Eliminar para siempre')",
                    "button:has-text('Delete forever')"):
            try:
                loc = page.locator(sel).first
                if loc.count() and loc.is_visible(timeout=1500):
                    loc.click(timeout=6000)
                    confirmed = True
                    break
            except Exception:
                pass
        if not confirmed:
            try:
                page.get_by_role("button", name="Eliminar para siempre").first.click(timeout=5000)
                confirmed = True
            except Exception:
                try:
                    page.get_by_role("button", name="Delete forever").first.click(timeout=5000)
                    confirmed = True
                except Exception:
                    pass
        if not confirmed:
            print("No se pudo confirmar la eliminacion")
            page.screenshot(path=os.path.join(os.environ.get("TEMP", "."), "yt_delete_confirm.png"))
            ctx.close()
            return 4
        time.sleep(6)
        left = [r for r in rows(page) if args.match.lower() in r["text"].lower()]
        print("Eliminado. Quedan con ese titulo:", len(left))
        page.screenshot(path=os.path.join(os.environ.get("TEMP", "."), "yt_delete_done.png"))
        ctx.close()
        return 0 if not left else 5


if __name__ == "__main__":
    sys.exit(main())
