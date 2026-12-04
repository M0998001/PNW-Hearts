# New-game / load overwrite protection, end to end.
from common import *

async def main():
    fails = []
    def ok(cond, msg):
        if not cond: fails.append(msg)
    async with async_playwright() as p:
        b, pg = await page(p)
        await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen: true}))')
        await seed_save(pg, 'auto', 'Old', 12)
        await to_title(pg)
        # New Game -> guard appears -> keep a copy in slot 1
        await pg.click('text=New Game'); await pg.fill('input', 'Fresh'); await pg.click('text=Drive to Echo Bay')
        await pg.wait_for_selector('.sheet >> text=Keep your current game?')
        ok(await pg.locator('.sheet >> text=Old · Day 12').count() == 1, 'guard names the save it would replace')
        await pg.click('.sheet >> text=Keep a copy in Slot 1')
        await pg.wait_for_selector('.dlg', timeout=5000)
        m1 = await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.save.1')).meta.name")
        ok(m1 == 'Old', f'old game copied to slot 1 (got {m1})')
        # Cancel path: the new game must not start and the autosave must survive
        await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen: true}))'); await seed_save(pg, 'auto', 'Keep', 4); await to_title(pg)
        await pg.click('text=New Game'); await pg.fill('input', 'Other'); await pg.click('text=Drive to Echo Bay')
        await pg.click('.sheet >> text=Cancel')
        await pg.wait_for_timeout(300)
        ok(await pg.locator('.dlg').count() == 0, 'cancel does not start a game')
        ok(await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.save.auto')).meta.name") == 'Keep', 'cancel keeps the autosave')
        # All slots full: copying needs an explicit slot pick + replace confirmation
        for sl in '123': await seed_save(pg, sl, 'Slot' + sl, 2)
        await to_title(pg)
        await pg.click('text=New Game'); await pg.fill('input', 'Other'); await pg.click('text=Drive to Echo Bay')
        await pg.click('.sheet >> text=Keep a copy in a save slot')
        await pg.click('.sheet .action >> nth=1')
        await pg.wait_for_selector('.sheet >> text=Replace Slot 2')
        await pg.click('.sheet >> text=Cancel')  # declines the overwrite -> back to the guard
        await pg.wait_for_selector('.sheet >> text=Keep your current game?')
        ok(await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.save.2')).meta.name") == 'Slot2', 'occupied slot untouched without confirmation')
        await pg.click('.sheet >> text=Cancel')
        # Loading a different playthrough from the title also asks
        await to_title(pg)
        await pg.click('[data-t=load]'); await pg.click('text=Slot 3: Slot3')
        await pg.wait_for_selector('.sheet >> text=Keep your current game?')
        await pg.click('.sheet >> text=Continue without keeping it')
        await pg.wait_for_selector('.hud')
        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
