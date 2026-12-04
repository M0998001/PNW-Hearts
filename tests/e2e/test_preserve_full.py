# Round 3, item 1: with every manual slot occupied, keeping a copy of the autosave must never overwrite the save
# the player is loading. Covers each occupied target slot, cancellation, a failed write and a successful keep.
from common import *

SEEN = "seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}"
def st(money, rev=5, pid='same'):
    return "{pid:'%s', rev:%d, money:%d, %s}" % (pid, rev, money, SEEN)

async def setup(pg):
    await pg.evaluate('localStorage.clear(); localStorage.setItem("pnwh.prefs", JSON.stringify({warningsSeen:true}))')
    for slot, day, money in (('1', 10, 101), ('2', 11, 202), ('3', 12, 303)):
        await seed_save(pg, slot, 'Pat', day, st(money))
    await seed_save(pg, 'auto', 'Pat', 25, st(999, rev=9))
    return await pg.evaluate("Object.fromEntries(['1','2','3','auto'].map(s => [s, localStorage.getItem('pnwh.save.' + s)]))")

async def raw(pg, s):
    return await pg.evaluate(f"localStorage.getItem('pnwh.save.{s}')")

async def open_keep_picker(pg, target):
    await to_title(pg)
    await pg.click('[data-t=load]'); await pg.locator(f'text=Slot {target}').first.click()
    await pg.wait_for_selector('.sheet [data-g=pick]', timeout=3000)
    await pg.click('[data-g=pick]'); await pg.wait_for_selector('.sheet [data-s]', timeout=3000)

async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        for target in ('1', '2', '3'):
            before = await setup(pg)
            await open_keep_picker(pg, target)
            offered = await pg.evaluate("[...document.querySelectorAll('.sheet [data-s]:not([disabled])')].map(b => b.dataset.s).filter(s => s !== 'cancel')")
            ok(target not in offered, f'loading slot {target}: it is not offered as a place to keep the autosave (offered {offered})')
            others = [s for s in ('1', '2', '3') if s != target]
            ok(sorted(offered) == others, f'the other two slots are offered: {offered}')
            # keep the copy in another slot (confirm replacing it), then the chosen save loads unchanged
            dest = others[0]
            await pg.click(f'.sheet [data-s="{dest}"]'); await pg.wait_for_selector('.sheet button:text-is("Replace")')
            await pg.click('.sheet button:text-is("Replace")')
            await pg.wait_for_selector('.hud', timeout=5000)
            ok(await raw(pg, target) == before[target], f'slot {target} unchanged after keeping the autosave')
            ok(await raw(pg, dest) == before['auto'], f'autosave kept in slot {dest}')
            ok(await pg.evaluate('PNW.G.s.money') == {'1': 101, '2': 202, '3': 303}[target], f'slot {target} is what loaded')

        # cancelling the slot picker returns to the choice; Cancel there changes nothing
        before = await setup(pg)
        await open_keep_picker(pg, '2')
        await pg.click('.sheet [data-s=cancel]'); await pg.wait_for_selector('.sheet [data-g=no]')
        await pg.click('[data-g=no]'); await pg.wait_for_timeout(300)
        now = await pg.evaluate("Object.fromEntries(['1','2','3','auto'].map(s => [s, localStorage.getItem('pnwh.save.' + s)]))")
        ok(now == before and not await pg.locator('.hud').count(), 'cancel: every save unchanged, nothing loaded')

        # a failed write: reported, target and autosave unchanged, nothing loaded
        before = await setup(pg)
        await open_keep_picker(pg, '1')
        await pg.evaluate("""(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'pnwh.save.3') throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; })()""")
        await pg.click('.sheet [data-s="3"]'); await pg.wait_for_selector('.sheet button:text-is("Replace")'); await pg.click('.sheet button:text-is("Replace")')
        await pg.wait_for_timeout(400)
        t = await pg.locator('.sheet').inner_text() if await pg.locator('.sheet').count() else ''
        ok("Couldn't copy the save" in t, f'failed write reported: {t[:120]!r}')
        now = await pg.evaluate("Object.fromEntries(['1','2','3','auto'].map(s => [s, localStorage.getItem('pnwh.save.' + s)]))")
        ok(now == before and not await pg.locator('.hud').count(), 'failed write: every save unchanged, nothing loaded')

        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
