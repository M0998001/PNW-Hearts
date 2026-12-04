# Round 3, item 4: quitting saves first, and never claims a save that failed. Simulates full and unavailable storage.
from common import *
SEEN = "seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}"
FULL = """(() => { const real = Storage.prototype.setItem; window.__realSet = real;
  Storage.prototype.setItem = function (k, v) { if (k.startsWith('pnwh.save.')) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; })()"""
BLOCKED = """(() => { window.__realSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('denied', 'SecurityError'); }; })()"""
SILENT = """(() => { window.__realSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { /* pretends to work */ }; })()"""
RESTORE = "void (Storage.prototype.setItem = window.__realSet)"

async def start(pg, money):
    await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen:true}))')
    await seed_save(pg, 'auto', 'Quitter', 4, "{" + SEEN + ", money:%d}" % money)
    await to_title(pg); await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud')
    await pg.evaluate("PNW.G.s.money = 4321")  # progress since the last save

async def press_quit(pg):
    await pg.evaluate("document.querySelector('[data-tab=phone]').click()"); await pg.wait_for_timeout(150)
    await pg.evaluate("document.querySelector('[data-act=ptab][data-id=saves]').click()"); await pg.wait_for_timeout(200)
    await pg.click('[data-act=quitgame]'); await pg.wait_for_selector('.sheet')
    t = await pg.locator('.sheet').inner_text()
    await pg.click('.sheet button:text-is("Quit")'); await pg.wait_for_timeout(300)
    return t

async def auto_money(pg):
    return await pg.evaluate("(() => { const r = localStorage.getItem('pnwh.save.auto'); return r ? JSON.parse(r).state.money : null; })()")

async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        # normal storage: the confirm promises a save (not that one happened); quitting saves the latest progress
        await start(pg, 10)
        t = await press_quit(pg)
        ok('will be saved first' in t and 'is autosaved' not in t, f'confirm wording: {t!r}')
        await pg.wait_for_selector('.title-menu', timeout=3000)
        ok(await auto_money(pg) == 4321, 'final save written before the title screen')

        for name, patch in (('full', FULL), ('unavailable', BLOCKED), ('silently failing', SILENT)):
            await start(pg, 10)
            await pg.evaluate(patch)
            await press_quit(pg)
            t = await pg.locator('.sheet').inner_text() if await pg.locator('.sheet').count() else ''
            ok("wasn't saved" in t and 'Try saving again' in t and 'Export a backup file' in t and 'Cancel' in t and 'Quit without saving' in t, f'{name}: warning with all four options: {t[:160]!r}')
            ok(not await pg.locator('.title-menu').count(), f'{name}: still in the game')
            toasts = ' '.join(await pg.locator('.toast').all_inner_texts())
            ok('Saved.' not in toasts, f'{name}: never claims a save')
            # Cancel keeps playing
            await pg.click('[data-q=cancel]'); await pg.wait_for_timeout(200)
            ok(await pg.locator('.hud').count() == 1 and not await pg.locator('.sheet').count(), f'{name}: Cancel returns to the game')
            # Retry while still failing: the warning comes back
            await press_quit(pg); await pg.click('[data-q=retry]'); await pg.wait_for_timeout(300)
            ok("wasn't saved" in (await pg.locator('.sheet').inner_text() if await pg.locator('.sheet').count() else ''), f'{name}: failed retry warns again')
            # Export offers a file
            async with pg.expect_download() as dl:
                await pg.click('[data-q=export]')
            d = await dl.value
            ok(d.suggested_filename.endswith('.json'), f'{name}: backup file offered ({d.suggested_filename})')
            await pg.wait_for_selector('.sheet [data-q=quit]')
            # Quit without saving needs a second, explicit confirmation; backing out keeps the game
            await pg.click('[data-q=quit]'); await pg.wait_for_selector('.sheet button:text-is("Quit without saving")')
            await pg.click('.sheet button:text-is("Cancel")') if await pg.locator('.sheet button:text-is("Cancel")').count() else await pg.keyboard.press('Escape')
            await pg.wait_for_timeout(300)
            ok(not await pg.locator('.title-menu').count(), f'{name}: backing out of quit-without-saving stays in the game')
            # storage recovers: Retry saves and leaves
            await pg.evaluate(RESTORE)
            if not await pg.locator('.sheet [data-q=retry]').count(): await press_quit(pg)
            if await pg.locator('.sheet [data-q=retry]').count(): await pg.click('[data-q=retry]')
            await pg.wait_for_selector('.title-menu', timeout=3000)
            ok(await auto_money(pg) == 4321, f'{name}: retry after recovery saved the progress')

        # explicitly confirmed quit without saving: leaves, and the old autosave is what remains
        await start(pg, 10); await pg.evaluate(FULL)
        await press_quit(pg); await pg.click('[data-q=quit]')
        await pg.click('.sheet button:text-is("Quit without saving")'); await pg.wait_for_selector('.title-menu', timeout=3000)
        ok(await auto_money(pg) == 10, 'quit without saving: the last successful save is untouched')
        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
