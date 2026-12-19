# -*- coding: utf-8 -*-
"""Lista los videos del canal en YouTube Studio (contenido) para comprobar subidas."""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import youtube_browser as yb
from playwright.sync_api import sync_playwright


def main():
    with sync_playwright() as pw:
        ctx = yb.open_context(pw, headless=False)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.goto(yb.STUDIO, wait_until="domcontentloaded", timeout=120000)
        yb.ensure_studio(page)
        time.sleep(3)
        if not yb.is_logged_in(page):
            print("NO LOGIN")
            ctx.close()
            return 1
        # Ir a Contenido.
        page.get_by_text("Contenido", exact=True).first.click()
        time.sleep(8)
        print("URL:", page.url)
        rows = page.evaluate("""() => {
            const out = [];
            const els = document.querySelectorAll('ytcp-video-row, .video-row, tr');
            els.forEach(r => {
                const t = (r.innerText || '').replace(/\\s+/g, ' ').trim();
                if (t) out.push(t.slice(0, 400));
            });
            return out;
        }""")
        print("TOTAL ROWS", len(rows))
        for r in rows[:12]:
            print("ROW:", r)
        txt = page.locator("body").inner_text(timeout=5000)
        lines = [l.strip() for l in txt.split("\n") if l.strip()]
        for l in lines[:80]:
            print(l)
        page.screenshot(path=os.path.join(os.environ.get("TEMP", "."), "studio_recent.png"))
        ctx.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
