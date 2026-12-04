# Bad ending right after loading a manual save: recovery must restore *that* playthrough.
from common import *
SEEN = "Object.fromEntries((PNW.D.pools._story.auto||[]).map(s=>[s.id,1]))"
async def main():
    fails = []
    def ok(c, m):
        if not c: fails.append(m)
    async with async_playwright() as p:
        b, pg = await page(p)
        await pg.evaluate('localStorage.clear()')
        await seed_save(pg, 'auto', 'Other', 30)
        await seed_save(pg, '1', 'Roxfan', 20, "{flags:{'rox.ultimatum':true}, vars:{'rox.heat':95,'rox.debt':80,'rox.deadline':60}, chars:{rox:{met:true}}, seen:" + SEEN + "}")
        pid1 = await pg.evaluate("JSON.parse(localStorage.getItem('pnwh.save.1')).meta.pid")
        await to_title(pg)
        await pg.click('[data-t=load]'); await pg.click('text=Slot 1: Roxfan')
        await pg.click('.sheet >> text=Continue without keeping it')
        ok(await advance_dialogue(pg, '.ending'), 'the bust plays')
        ok(await pg.locator('.ending >> text=BAD ENDING').count() == 1, 'it is a bad ending')
        await pg.click('.ending >> text=Load last autosave')
        await pg.wait_for_selector('.hud', timeout=5000)
        st = await pg.evaluate("({name: PNW.G.s.name, pid: PNW.G.s.pid, heat: PNW.G.s.vars['rox.heat'], grace: PNW.G.s.vars['_grace.rox_ev_bust'], day: PNW.G.s.day})")
        ok(st['name'] == 'Roxfan' and st['pid'] == pid1, f'restored the same playthrough: {st}')
        ok(st['heat'] == 70 and st['grace'] == st['day'] + 2, f'second chance applied: {st}')
        await pg.wait_for_timeout(400)
        ok(await pg.locator('.dlg').count() == 0, 'no scene replays after recovery: ' + str(await pg.locator('.dlg-text').all_inner_texts()))
        await pg.click('.tabbar >> text=Phone'); await pg.click('[data-id=journal]')
        ok(await pg.locator('.card.recover >> text=Second chance').count() == 1, 'journal shows the hint')
        ok(await pg.evaluate("!!JSON.parse(localStorage.getItem('pnwh.endings')).rox_doing_time"), 'ending recorded in the gallery')

        # R2 item 10: the Log must not show the abandoned timeline (the bust) after recovery
        bust = await pg.evaluate("PNW.D.scenes.rox_ev_bust.script.find(s => s.say).say.slice(0, 40)")
        await pg.evaluate("() => { PNW.playScene({ id: 'after_recovery', script: [{ say: 'A fresh start.', who: 'narr' }] }, {}); }")
        await pg.wait_for_selector('.dlg .dlg-log-btn'); await pg.click('.dlg-log-btn'); await pg.wait_for_selector('.dlg-log:not(.hidden)')
        log = await pg.locator('.dlg-log-inner').inner_text()
        ok(bust not in log and 'A fresh start.' in log, f'recovery clears the abandoned timeline from the Log: {log[:200]!r}')
        await pg.click('.dlg-log-close'); await pg.click('.dlg:not(.out) .dlg-next'); await pg.wait_for_timeout(400)

        # ...and so does loading an earlier save of the same playthrough in game
        await pg.evaluate("localStorage.setItem('pnwh.save.2', localStorage.getItem('pnwh.save.auto'))")  # an earlier point, same pid
        await pg.evaluate("() => { PNW.playScene({ id: 'reveal', script: [{ say: 'REVELATION: the secret is out.', who: 'narr' }] }, {}); }")
        await pg.wait_for_selector('.dlg .dlg-next'); await pg.click('.dlg:not(.out) .dlg-next'); await pg.wait_for_timeout(400)
        await pg.evaluate("document.querySelector('[data-tab=phone]').click()"); await pg.wait_for_timeout(150)
        await pg.evaluate("document.querySelector('[data-act=ptab][data-id=saves]').click()"); await pg.wait_for_timeout(200)
        await pg.click('[data-act=load][data-id="2"]'); await pg.wait_for_timeout(500)
        if await pg.locator('.sheet >> text=Continue without keeping it').count(): await pg.click('.sheet >> text=Continue without keeping it'); await pg.wait_for_timeout(500)
        await pg.evaluate("() => { PNW.playScene({ id: 'after_load', script: [{ say: 'Back again.', who: 'narr' }] }, {}); }")
        await pg.wait_for_selector('.dlg .dlg-log-btn'); await pg.click('.dlg-log-btn'); await pg.wait_for_selector('.dlg-log:not(.hidden)')
        log = await pg.locator('.dlg-log-inner').inner_text()
        ok('REVELATION' not in log and 'Back again.' in log, f'loading an earlier same-playthrough save clears the Log: {log[:200]!r}')
        ok(await pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('pnwh.endings'))).length") >= 1, 'device-wide endings kept')
        ok(not pg.errors, 'no page errors: ' + '; '.join(pg.errors))
        await b.close()
    return fails
run(main)
