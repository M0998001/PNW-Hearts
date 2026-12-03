# Opening sequence in the real UI: the lighthouse scene plays when you go to bed, then the day ends normally.
from common import *
async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        await pg.evaluate('localStorage.clear()')
        await seed_save(pg, 'auto', 'Sleepy', 2, "{slot:3, location:'home', seen:{prologue:1, intro_evening:1, danny_jobs:1}}")
        await to_title(pg); await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud')
        await pg.click('[data-act=activity][data-id=sleep]')
        await pg.wait_for_selector('.dlg')
        txt = ''
        for _ in range(60):
            if not await pg.locator('.dlg:not(.out)').count(): break
            txt += ' ' + ' '.join(await pg.locator('.dlg-text').all_inner_texts())
            ch = pg.locator('.dlg:not(.out) .choice')
            if await ch.count(): await ch.first.click()
            else: await pg.locator('.dlg:not(.out) .dlg-next').click()
            await pg.wait_for_timeout(60)
        ok('11:14' in txt, 'lighthouse scene played at bedtime')
        await pg.wait_for_timeout(300)
        st = await pg.evaluate("({day: PNW.G.s.day, slot: PNW.G.s.slot, loc: PNW.G.s.location, flag: !!PNW.G.s.flags['intro.saw_light']})")
        ok(st == {'day': 3, 'slot': 0, 'loc': 'home', 'flag': True}, f'woke up the next morning at home: {st}')
        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
