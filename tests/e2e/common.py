# Shared Playwright helpers for the end-to-end checks (python3 -m playwright). Serves the repo on :8765.
import asyncio, subprocess, sys, os, socket, contextlib
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = 8765

def ensure_server():
    with contextlib.closing(socket.socket()) as s:
        if s.connect_ex(('127.0.0.1', PORT)) == 0: return None
    p = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    import time; time.sleep(0.8); return p

async def page(p, w=390, h=844, scale=1):
    b = await p.chromium.launch()
    pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=scale)
    pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e)))
    await pg.goto(f'http://localhost:{PORT}/index.html'); await pg.wait_for_function('window.PNW && PNW.D.endings.length > 0')
    return b, pg

async def seed_save(pg, slot, name, day, extra='{}'):
    await pg.evaluate(f"""(()=>{{ const s = PNW.migrate(Object.assign({{name:{name!r}, day:{day}}}, {extra})); PNW.saveGame({slot!r}, s); }})()""")

async def to_title(pg):
    await pg.reload(); await pg.wait_for_function('window.PNW && PNW.D.endings.length > 0'); await pg.wait_for_selector('.title-menu')

def run(main):
    srv = ensure_server()
    try:
        failures = asyncio.run(main())
    finally:
        if srv: srv.terminate()
    print('FAILURES:' if failures else 'ALL PASSED', *failures, sep='\n  ')
    sys.exit(1 if failures else 0)

async def advance_dialogue(pg, until_selector, max_steps=300, pick=0):
    """Click through dialogue (choosing option `pick`) until `until_selector` appears."""
    for _ in range(max_steps):
        if await pg.locator(until_selector).count(): return True
        ch = pg.locator('.dlg:not(.out) .choice:not([disabled])')
        if await ch.count():
            try: await ch.nth(min(pick, await ch.count() - 1)).click(timeout=1500)
            except Exception: pass
        else:
            nx = pg.locator('.dlg:not(.out) .dlg-next')
            if await nx.count():
                try: await nx.click(timeout=1500)
                except Exception: pass
            else: await pg.wait_for_timeout(150)
        await pg.wait_for_timeout(40)
    return await pg.locator(until_selector).count() > 0
