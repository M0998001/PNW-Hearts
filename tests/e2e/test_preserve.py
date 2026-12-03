# Round 2, item 1: an older save of the SAME playthrough must not silently replace a newer autosave.
# Covers title Load, title Continue, New Game and in-game Load; Cancel, Keep a copy, and a reused revision.
from common import *

SEEN = "seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}"
def st(day, money, rev=5, pid='same-pid'):
    return "{pid:'%s', rev:%d, money:%d, %s}" % (pid, rev, money, SEEN)

async def reset(pg):
    await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen:true}))')

async def slot_day(pg, slot):
    return await pg.evaluate(f"(() => {{ const r = localStorage.getItem('pnwh.save.{slot}'); return r ? JSON.parse(r).meta.day : null; }})()")

async def sheet_text(pg):
    try:
        await pg.wait_for_selector('.sheet', timeout=1500)
        return await pg.locator('.sheet').inner_text()
    except Exception:
        return ''

async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        key = await pg.evaluate("Object.keys(localStorage).find(k => k.includes('save')) || ''")

        # --- title Load: Day 12 manual (slot 1) + Day 25 autosave, same pid ---
        await reset(pg)
        await seed_save(pg, '1', 'Pat', 12, st(12, 300))
        await seed_save(pg, 'auto', 'Pat', 25, st(25, 900, rev=6))
        await to_title(pg)
        await pg.click('[data-t=load]'); await pg.click('[data-s="1"]') if await pg.locator('[data-s="1"]').count() else await pg.locator('text=Slot 1').first.click()
        t = await sheet_text(pg)
        ok('Keep your current game?' in t, f'title Load of an older same-pid save offers preservation: {t[:120]!r}')
        ok('Continue without keeping it' in t and 'Export a backup file' in t and 'Cancel' in t, 'all four options shown')
        await pg.click('[data-g=no]'); await pg.wait_for_timeout(200)
        ok(await slot_day(pg, 'auto') == 25 and await slot_day(pg, '1') == 12, 'Cancel leaves both saves intact')
        ok(await pg.locator('.title-menu').count() == 1 or await pg.locator('.hud').count() == 0, 'still on the title/load screen after Cancel')

        # Keep a copy: autosave goes to the empty slot 2, then slot 1 loads
        await to_title(pg)
        await pg.click('[data-t=load]'); await pg.locator('text=Slot 1').first.click()
        await sheet_text(pg); await pg.click('[data-g=copy]'); await pg.wait_for_selector('.hud', timeout=5000)
        ok(await slot_day(pg, '2') == 25, 'copy preserved the Day 25 autosave in slot 2')
        ok(await pg.evaluate('PNW.G.s.day') == 12, 'then Day 12 loaded')

        # --- alternate timeline with a reused revision is not mistaken for an identical snapshot ---
        await reset(pg)
        await seed_save(pg, 'auto', 'Pat', 25, st(25, 900, rev=7))
        await seed_save(pg, '2', 'Pat', 25, st(25, 450, rev=7))   # same pid, day and rev, different money: another branch
        await seed_save(pg, '1', 'Pat', 12, st(12, 300))
        await to_title(pg)
        await pg.click('[data-t=load]'); await pg.locator('text=Slot 1').first.click()
        ok('Keep your current game?' in await sheet_text(pg), 'a same-rev different branch in a slot does not count as a kept copy')
        await pg.click('[data-g=no]')

        # an exact copy DOES bypass the prompt
        await pg.evaluate("localStorage.setItem('pnwh.save.3', localStorage.getItem('pnwh.save.auto'))")
        await to_title(pg)
        await pg.click('[data-t=load]'); await pg.locator('text=Slot 1').first.click()
        await pg.wait_for_selector('.hud', timeout=5000)
        ok(await pg.evaluate('PNW.G.s.day') == 12, 'with an exact copy kept, loading goes straight through')

        # --- title Continue: the newest save is the autosave itself, nothing is replaced ---
        await reset(pg)
        await seed_save(pg, '1', 'Pat', 12, st(12, 300))
        await seed_save(pg, 'auto', 'Pat', 25, st(25, 900, rev=6))
        await to_title(pg); await pg.click('[data-t=continue]')
        await pg.wait_for_selector('.hud', timeout=5000)
        ok(await pg.evaluate('PNW.G.s.day') == 25, 'Continue loads the autosave without a prompt')

        # --- in-game Load of the older slot offers the full options, and protects unsaved progress ---
        await pg.evaluate("PNW.G.s.money = 1234")  # progress made since the last autosave
        await pg.evaluate("document.querySelector('[data-tab=phone]')?.click()"); await pg.wait_for_timeout(150)
        await pg.evaluate("document.querySelector('[data-act=ptab][data-id=saves]')?.click()"); await pg.wait_for_timeout(250)
        await pg.click('[data-act=load][data-id="1"]')
        t = await sheet_text(pg)
        ok('Keep your current game?' in t and 'Continue without keeping it' in t, f'in-game Load offers the full options: {t[:100]!r}')
        await pg.click('[data-g=copy]'); await pg.wait_for_timeout(500)
        kept = await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.save.2')).state.money")
        ok(kept == 1234, f'the kept copy includes progress since the last autosave (money {kept})')
        ok(await pg.evaluate('PNW.G.s.day') == 12, 'in-game: Day 12 loaded after keeping a copy')

        # --- New Game with an unkept autosave prompts; Cancel keeps it ---
        await reset(pg)
        await seed_save(pg, 'auto', 'Pat', 25, st(25, 900, rev=6))
        await to_title(pg); await pg.click('text=New Game'); await pg.fill('input', 'Newbie'); await pg.click('text=Drive to Echo Bay')
        ok('Keep your current game?' in await sheet_text(pg), 'New Game offers preservation')
        await pg.click('[data-g=no]'); await pg.wait_for_timeout(200)
        ok(await slot_day(pg, 'auto') == 25, 'Cancel on New Game keeps the autosave')

        # --- a damaged target is refused before anything is replaced ---
        await reset(pg)
        await seed_save(pg, 'auto', 'Pat', 25, st(25, 900, rev=6))
        await pg.evaluate("localStorage.setItem('pnwh.save.1', JSON.stringify({meta:{name:'Bad',day:3,money:0,pid:'x'}, state:'nope'}))")
        await to_title(pg); await pg.click('[data-t=load]'); await pg.locator('text=Slot 1').first.click()
        await pg.wait_for_timeout(400)
        ok(not await pg.locator('.sheet:has-text("Keep your current game?")').count(), 'no preservation prompt for an unreadable target')
        ok(await slot_day(pg, 'auto') == 25 and not await pg.locator('.hud').count(), 'damaged target: nothing replaced, nothing loaded')

        # --- storage full while copying: no false success, nothing replaced ---
        await reset(pg)
        await seed_save(pg, '1', 'Pat', 12, st(12, 300))
        await seed_save(pg, 'auto', 'Pat', 25, st(25, 900, rev=6))
        await to_title(pg)
        await pg.evaluate("""(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'pnwh.save.2') throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; })()""")
        await pg.click('[data-t=load]'); await pg.locator('text=Slot 1').first.click()
        await sheet_text(pg); await pg.click('[data-g=copy]'); await pg.wait_for_timeout(400)
        t = await sheet_text(pg)
        ok("Couldn't copy the save" in t, f'a failed copy is reported, not claimed: {t[:120]!r}')
        ok(await slot_day(pg, 'auto') == 25 and not await pg.locator('.hud').count(), 'failed copy: autosave intact and nothing loaded')

        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
