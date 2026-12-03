# P2 extras in the real UI: content notes before a first new game, the guide, Skip (stops at new text),
# the Log (whole playthrough, cleared for another playthrough), the CG gallery and the weekly planner.
from common import *
async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        await pg.evaluate('localStorage.clear()'); await to_title(pg)

        print('…', 'content notes: shown before the first ne', flush=True)
        # content notes: shown before the first new game; Back returns to the title, Continue goes on and is remembered
        await pg.click('text=New Game'); await pg.wait_for_selector('.sheet .cw-list')
        ok(await pg.locator('.cw-list li').count() >= 5, 'content notes listed')
        await pg.click('.sheet [data-a=no]'); await pg.wait_for_timeout(200)
        ok(await pg.locator('.title-menu').count() == 1 and not await pg.locator('input').count(), 'Back stays on the title screen')
        await pg.click('text=New Game'); await pg.click('.sheet [data-a=yes]'); await pg.wait_for_selector('input')
        ok(await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.prefs')).warningsSeen === true"), 'acknowledgement remembered')
        await to_title(pg); await pg.click('text=New Game'); await pg.wait_for_timeout(250)
        ok(await pg.locator('input').count() == 1 and not await pg.locator('.cw-list').count(), 'not shown again')

        print('…', 'guide from the title screen', flush=True)
        # guide from the title screen
        await to_title(pg); await pg.click('[data-t=guide]'); await pg.wait_for_selector('.sheet .guide')
        ok(await pg.locator('.sheet .guide').count() >= 5, 'guide sections')
        await pg.wait_for_timeout(100); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(250)
        ok(not await pg.locator('.sheet').count(), 'Escape closes the guide')

        print('… skip and log', flush=True)
        # Skip and Log, on a short scene played twice in a seeded game
        await seed_save(pg, 'auto', 'Skipper', 3, "{seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}}")
        await to_title(pg); await pg.click('[data-t=continue]'); await pg.wait_for_selector('.hud')
        async def finish_scene():
            for _ in range(80):
                if not await pg.locator('.dlg:not(.out)').count(): return
                ch = pg.locator('.dlg:not(.out) .choice:not([disabled])')
                if await ch.count(): await ch.first.click(timeout=1500)
                elif await pg.locator('.dlg:not(.out) .dlg-next').count(): await pg.locator('.dlg:not(.out) .dlg-next').click(timeout=1500)
                await pg.wait_for_timeout(60)
        await pg.evaluate("() => { PNW.playScene(PNW.D.scenes.danny_romance_tips, {}); }"); await pg.wait_for_selector('.dlg .dlg-next')
        await pg.click('.dlg-skip-btn'); await pg.wait_for_timeout(300)
        ok(await pg.locator('.dlg-skip-btn').get_attribute('aria-pressed') == 'false', 'skip paused at unread text')
        for _ in range(3): await pg.click('.dlg:not(.out) .dlg-next'); await pg.wait_for_timeout(60)
        await pg.click('.dlg-log-btn'); await pg.wait_for_selector('.dlg-log:not(.hidden)')
        n_log = await pg.locator('.dlg-log-inner p').count()
        ok(n_log >= 4, f'log shows this playthrough ({n_log} lines)')
        await pg.click('.dlg-log-close'); await finish_scene(); await pg.wait_for_timeout(600)
        await pg.evaluate("() => { PNW.playScene(PNW.D.scenes.danny_romance_tips, {}); }"); await pg.wait_for_selector('.dlg:not(.out) .dlg-next')
        await pg.click('.dlg-skip-btn'); await pg.wait_for_timeout(1500)
        state = await pg.evaluate("({ dlg: !!document.querySelector('.dlg:not(.out)'), choices: document.querySelectorAll('.dlg:not(.out) .choice').length })")
        ok(state['choices'] > 0 or not state['dlg'], f'skip fast-forwarded read lines to a choice or the end: {state}')
        await finish_scene(); await pg.wait_for_timeout(600)

        print('… log per playthrough', flush=True)
        await seed_save(pg, 'auto', 'Other', 3); await to_title(pg)
        await pg.click('[data-t=continue]')
        try: await pg.click('text=Continue without keeping it', timeout=1500)
        except Exception: pass
        await pg.wait_for_selector('.hud')
        # a fresh playthrough opens with the prologue (which also has a CG)
        await pg.wait_for_selector('.dlg:not(.out) .dlg-next')
        await pg.click('.dlg-log-btn'); await pg.wait_for_selector('.dlg-log:not(.hidden)')
        n2 = await pg.locator('.dlg-log-inner p').count()
        ok(n2 <= 2, f'log starts fresh for another playthrough ({n2} lines)')
        await pg.click('.dlg-log-close'); await finish_scene(); await pg.wait_for_timeout(600)

        print('… CG gallery', flush=True)
        # CG gallery: the prologue shows a CG, so after seeing it the gallery unlocks it
        await seed_save(pg, 'auto', 'Viewer', 3, "{seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}}"); await to_title(pg)
        await pg.click('[data-t=continue]')
        try: await pg.click('text=Continue without keeping it', timeout=1500)
        except Exception: pass
        await pg.wait_for_selector('.hud')
        await pg.evaluate("() => { PNW.playScene(PNW.D.scenes.prologue, {}); }"); await pg.wait_for_selector('.dlg:not(.out).has-cg', timeout=10000)
        seen = await pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('pnwh.gallery') || '{}'))")
        ok('intro_last_mile' in seen, f'prologue CG recorded: {seen}')
        await finish_scene(); await pg.wait_for_timeout(600)
        await to_title(pg); await pg.click('[data-t=gallery]'); await pg.wait_for_selector('.cg-grid', state='attached')
        await pg.evaluate("document.querySelectorAll('details.gal').forEach(d => d.open = true)")
        ok(await pg.locator('.cg-thumb:not(.locked)').count() >= 1, 'unlocked thumbnail in the gallery')
        ok(await pg.locator('.cg-thumb.locked').count() >= 10, 'locked thumbnails show no art')
        if await pg.locator('.cg-thumb:not(.locked)').count():
            await pg.locator('.cg-thumb:not(.locked)').first.click(); await pg.wait_for_selector('.cg-view')
            await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100); ok(not await pg.locator('.cg-view').count(), 'viewer closes')

        print('…', 'weekly planner in the Journal', flush=True)
        # weekly planner in the Journal
        await seed_save(pg, 'auto', 'Planner', 3, "{seen:{prologue:1,intro_evening:1,intro_night:1,danny_jobs:1,danny_romance_tips:1}, jobs:{barista:{level:0,perf:0,shifts:0,shiftsAtLevel:0}}, chars:{wren:{met:true}}}")
        await to_title(pg); await pg.click('[data-t=continue]')
        try: await pg.click('text=Continue without keeping it', timeout=1500)
        except Exception: pass
        await pg.wait_for_selector('.hud')
        await pg.evaluate("document.querySelector('[data-act=phone]')?.click()"); await pg.wait_for_timeout(200)
        await pg.evaluate("document.querySelector('[data-act=ptab][data-id=journal]')?.click()"); await pg.wait_for_timeout(200)
        days = await pg.locator('.plan-day').count()
        ok(days == 7, f'seven days planned ({days})')
        txt = await pg.locator('.view').inner_text()
        ok('Rent $' in txt and 'Usual haunts' in txt and 'Wren' in txt, 'planner shows rent, work and routines')
        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
